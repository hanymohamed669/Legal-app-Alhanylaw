import React, { createContext, useState, useContext, ReactNode, useEffect, useRef, useCallback } from 'react';
import { User, UserRole } from '../types';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  isOwnerEmail,
  OWNER_EMAIL,
} from '../services/firebase';
import {
  AuthUserDto,
  getAuthStatus,
  InviteServiceError,
  loginWithInviteCode,
  registerWithInviteCode,
  setSessionToken,
  setupOwnerPasscode,
} from '../services/inviteCodes';

interface AuthContextType {
  user: User | null;
  isOwner: boolean;
  loading: boolean;
  error: string | null;
  errorCode: string | null;
  ownerSetupRequired: boolean;
  ownerEmail: string;
  clearError: () => void;
  refreshAuthStatus: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  setupOwner: (params: { email: string; passcode: string }) => Promise<boolean>;
  registerWithCode: (params: {
    firstName: string;
    lastName: string;
    email: string;
    accessCode: string;
  }) => Promise<boolean>;
  loginWithCode: (params: { email: string; accessCode: string }) => Promise<boolean>;
  applyUpdatedSession: (token: string, dto: AuthUserDto) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const buildAvatarUrl = (seed: string) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(seed)}&background=003366&color=ffffff&bold=true`;

const mapDtoToUser = (dto: AuthUserDto): User => ({
  id: dto.id,
  name: dto.name,
  firstName: dto.firstName,
  lastName: dto.lastName,
  email: dto.email,
  role: dto.role,
  isOwner: dto.isOwner,
  avatarUrl: buildAvatarUrl(dto.isOwner ? 'ALHANYLAW' : dto.name),
});

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [ownerSetupRequired, setOwnerSetupRequired] = useState<boolean>(false);
  const [ownerEmail, setOwnerEmail] = useState<string>(OWNER_EMAIL);
  const authSourceRef = useRef<'firebase' | 'server' | null>(null);

  const clearError = useCallback(() => {
    setError(null);
    setErrorCode(null);
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      setOwnerEmail(status.ownerEmail || OWNER_EMAIL);
      setOwnerSetupRequired(Boolean(status.ownerSetupRequired));
    } catch {
      // Keep defaults when status probe fails
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const email = (firebaseUser.email || '').trim().toLowerCase();
        if (isOwnerEmail(email)) {
          authSourceRef.current = 'firebase';
          setUser({
            id: firebaseUser.uid,
            name: firebaseUser.displayName || 'المستشار',
            firstName: firebaseUser.displayName?.split(' ')[0] || 'المستشار',
            lastName: firebaseUser.displayName?.split(' ').slice(1).join(' ') || '',
            email,
            role: UserRole.ADMIN,
            isOwner: true,
            avatarUrl: firebaseUser.photoURL || buildAvatarUrl('ALHANYLAW'),
          });
          setError(null);
          setErrorCode(null);
        } else {
          authSourceRef.current = null;
          setUser(null);
          setError('تسجيل الدخول عبر جوجل مخصص لمالك التطبيق فقط. يرجى استخدام البريد الإلكتروني وكود الدعوة الخاص بك.');
          setErrorCode('auth/unauthorized-user');
          signOut(auth).catch(() => {});
        }
      } else if (authSourceRef.current !== 'server') {
        authSourceRef.current = null;
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async () => {
    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      setErrorCode(code || null);

      if (code === 'auth/unauthorized-domain') {
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        console.warn(`Firebase Auth: unauthorized domain (${hostname}). Add it in Firebase Console > Authentication > Settings > Authorized domains.`);
        setError('هذا النطاق غير مصرح به في إعدادات Firebase Authentication. يمكنك تسجيل الدخول مباشرة كبريد المالك + كود الدخول بالأعلى، أو إضافة النطاق في Firebase.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError(null);
      } else if (code === 'auth/popup-blocked') {
        setError('تم حظر نافذة تسجيل الدخول المنبثقة. يرجى السماح بالنوافذ المنبثقة في المتصفح والمحاولة مرة أخرى.');
      } else if (code === 'auth/operation-not-allowed') {
        setError('تسجيل الدخول بحساب جوجل غير مفعّل حالياً في إعدادات Firebase Authentication.');
      } else if (code === 'auth/network-request-failed') {
        setError('تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.');
      } else {
        console.error('Login failed', err);
        setError('فشل تسجيل الدخول. يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setLoading(false);
    }
  };

  const setupOwner = async (params: { email: string; passcode: string }): Promise<boolean> => {
    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const result = await setupOwnerPasscode(params);
      setSessionToken(result.token);
      authSourceRef.current = 'server';
      setUser(mapDtoToUser(result.user));
      setOwnerSetupRequired(false);
      return true;
    } catch (err: unknown) {
      const inviteErr = err as InviteServiceError;
      setError(inviteErr?.message || 'تعذر حفظ كود دخول المالك.');
      setErrorCode(inviteErr?.code || 'owner-setup-failed');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const registerWithCode = async (params: {
    firstName: string;
    lastName: string;
    email: string;
    accessCode: string;
  }): Promise<boolean> => {
    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const result = await registerWithInviteCode(params);
      setSessionToken(result.token);
      authSourceRef.current = 'server';
      setUser(mapDtoToUser(result.user));
      return true;
    } catch (err: unknown) {
      const inviteErr = err as InviteServiceError;
      setError(inviteErr?.message || 'فشل إنشاء الحساب. يرجى التأكد من صحة البيانات.');
      setErrorCode(inviteErr?.code || 'signup-failed');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const loginWithCode = async (params: { email: string; accessCode: string }): Promise<boolean> => {
    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const result = await loginWithInviteCode(params);
      setSessionToken(result.token);
      authSourceRef.current = 'server';
      setUser(mapDtoToUser(result.user));
      return true;
    } catch (err: unknown) {
      const inviteErr = err as InviteServiceError;
      if (inviteErr?.code === 'OWNER_SETUP_REQUIRED') {
        setOwnerSetupRequired(true);
      }
      setError(inviteErr?.message || 'فشل تسجيل الدخول. يرجى التأكد من البريد الإلكتروني وكود الدخول.');
      setErrorCode(inviteErr?.code || 'login-failed');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      const wasFirebase = authSourceRef.current === 'firebase';
      authSourceRef.current = null;
      setSessionToken(null);
      setUser(null);
      setError(null);
      setErrorCode(null);
      if (wasFirebase || auth.currentUser) {
        await signOut(auth);
      }
    } catch (err) {
      console.error('Logout failed', err);
    }
  };

  const applyUpdatedSession = useCallback((token: string, dto: AuthUserDto) => {
    setSessionToken(token);
    authSourceRef.current = 'server';
    setUser(mapDtoToUser(dto));
    if (dto.isOwner && dto.email) {
      setOwnerEmail(dto.email.trim().toLowerCase());
    }
  }, []);

  const isOwner = Boolean(
    user?.isOwner &&
      (isOwnerEmail(user.email) ||
        user.email.trim().toLowerCase() === ownerEmail.trim().toLowerCase())
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isOwner,
        loading,
        error,
        errorCode,
        ownerSetupRequired,
        ownerEmail,
        clearError,
        refreshAuthStatus,
        loginWithGoogle,
        setupOwner,
        registerWithCode,
        loginWithCode,
        applyUpdatedSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
