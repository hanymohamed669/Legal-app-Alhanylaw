import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Copy, ExternalLink, Eye, EyeOff, Globe, KeyRound, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import { firebaseProjectId } from '../services/firebase';
import { isValidGmail, normalizeEmail } from '../services/inviteCodes';
import { GavelIcon } from '../components/icons';

const LoginPage: React.FC = () => {
  const {
    loginWithGoogle,
    loginWithCode,
    setupOwner,
    loading,
    error,
    errorCode,
    ownerSetupRequired,
    ownerEmail,
    clearError,
  } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`;

  useEffect(() => {
    clearError();
  }, [clearError]);

  useEffect(() => {
    if (errorCode === 'OWNER_SETUP_REQUIRED') {
      setSetupMode(true);
      setEmail(ownerEmail);
    }
  }, [errorCode, ownerEmail]);

  const handleCopyDomain = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    const normalized = normalizeEmail(email);
    const isOwnerAttempt = normalized === normalizeEmail(ownerEmail);

    if (!isValidGmail(normalized)) {
      setLocalError('يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.');
      return;
    }

    if (isOwnerAttempt && ownerSetupRequired) {
      setSetupMode(true);
      setEmail(ownerEmail);
      return;
    }

    if (accessCode.trim().length < 4) {
      setLocalError('يرجى إدخال كود الدخول الخاص بك.');
      return;
    }

    const ok = await loginWithCode({ email: normalized, accessCode });
    if (ok) {
      navigate('/');
    }
  };

  const handleOwnerSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    const cleanCode = accessCode.trim();
    if (cleanCode.length < 4 || cleanCode.length > 64) {
      setLocalError('يرجى إدخال كود دخول مكون من 4 إلى 64 حرفاً أو رقماً.');
      return;
    }
    if (cleanCode !== confirmPasscode.trim()) {
      setLocalError('تأكيد الكود غير مطابق. يرجى إعادة المحاولة.');
      return;
    }

    const ok = await setupOwner({
      email: ownerEmail,
      passcode: cleanCode,
    });
    if (ok) {
      navigate('/');
    }
  };

  const displayError = localError || error;

  return (
    <div className="min-h-screen bg-[#001a33] flex items-center justify-center p-4 py-8">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl p-7 sm:p-9 space-y-6 border border-white/10">
        <div className="text-center">
          <div className="bg-[#003366] w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-lg mb-4">
            <GavelIcon className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-3xl font-bold text-[#003366] tracking-tight">
            إدارة قانونية
          </h2>
          <p className="font-serif text-lg text-[#ca8a04] tracking-[0.2em] mt-1">ALHANYLAW</p>
          <div className="h-1 w-16 bg-[#ca8a04] mx-auto mt-3 rounded-full" />
          <p className="mt-4 text-sm text-gray-500 font-medium">
            {setupMode ? 'إعداد كود دخول المالك للمرة الأولى' : 'نظام الإدارة القانونية المتكامل'}
          </p>
        </div>

        <div className="space-y-5">
          {ownerSetupRequired && !setupMode && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-right space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                <span>إعداد أول مرة لحساب المالك</span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                لم يتم تعيين كود دخول المالك بعد. اضغط بالأسفل لاختيار الكود الخاص بك وحفظه بشكل مشفر على الخادم.
              </p>
              <button
                type="button"
                onClick={() => {
                  clearError();
                  setLocalError(null);
                  setEmail(ownerEmail);
                  setAccessCode('');
                  setConfirmPasscode('');
                  setSetupMode(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003366] hover:underline"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>تعيين كود دخول المالك الآن</span>
              </button>
            </div>
          )}

          {displayError && (
            <div className="bg-red-50 border-r-4 border-red-500 p-3.5 rounded-l-lg space-y-2.5 text-right">
              <p className="text-sm text-red-800 font-bold leading-relaxed">{displayError}</p>
              {errorCode === 'code-not-activated' && (
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003366] hover:underline"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>الانتقال إلى صفحة إنشاء حساب (Sign Up)</span>
                </Link>
              )}
              {errorCode === 'auth/unauthorized-domain' && currentHost && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2 bg-white border border-red-200 rounded-md px-2.5 py-2" dir="ltr">
                    <code className="flex-1 text-xs text-slate-800 font-mono truncate select-all">
                      {currentHost}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyDomain}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#003366] hover:text-[#004d99] shrink-0 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>
                  </div>
                  <a
                    href={firebaseAuthSettingsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003366] hover:underline"
                  >
                    <span>فتح إعدادات النطاقات المصرح بها في Firebase</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          {setupMode ? (
            <form onSubmit={handleOwnerSetupSubmit} className="space-y-4">
              <div>
                <label htmlFor="owner-setup-email" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
                  بريد مالك التطبيق
                </label>
                <div className="relative">
                  <input
                    id="owner-setup-email"
                    type="email"
                    dir="ltr"
                    readOnly
                    value={ownerEmail}
                    className="w-full pl-9 pr-3 py-2.5 border border-gray-200 bg-gray-50 rounded-xl text-sm text-gray-700 text-left"
                  />
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label htmlFor="owner-setup-code" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
                  اختر كود دخول المالك
                </label>
                <div className="relative">
                  <input
                    id="owner-setup-code"
                    type={showCode ? 'text' : 'password'}
                    dir="ltr"
                    required
                    minLength={4}
                    maxLength={64}
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="أدخل كود الدخول الخاص بك"
                    className="w-full pl-10 pr-10 py-2.5 border border-gray-300 rounded-xl text-sm font-mono tracking-wider text-gray-900 text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
                  />
                  <KeyRound className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <button
                    type="button"
                    onClick={() => setShowCode((prev) => !prev)}
                    aria-label={showCode ? 'إخفاء الكود' : 'إظهار الكود'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#003366]"
                  >
                    {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="owner-setup-confirm" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
                  تأكيد كود الدخول
                </label>
                <div className="relative">
                  <input
                    id="owner-setup-confirm"
                    type={showCode ? 'text' : 'password'}
                    dir="ltr"
                    required
                    minLength={4}
                    maxLength={64}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="أعد إدخال الكود للتأكيد"
                    className="w-full pl-10 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm font-mono tracking-wider text-gray-900 text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
                  />
                  <KeyRound className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center py-3 px-6 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-sm font-bold shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-60"
              >
                {loading ? 'جاري الحفظ...' : 'حفظ الكود والدخول كمالك'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSetupMode(false);
                  setLocalError(null);
                  clearError();
                }}
                className="w-full py-2 text-xs font-bold text-gray-500 hover:text-[#003366] transition"
              >
                العودة إلى تسجيل الدخول العادي
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleCodeLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
                    البريد الإلكتروني (Gmail)
                  </label>
                  <div className="relative">
                    <input
                      id="login-email"
                      type="email"
                      dir="ltr"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="example@gmail.com"
                      className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
                    />
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-code" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
                    كود الدخول (كلمة المرور)
                  </label>
                  <div className="relative">
                    <input
                      id="login-code"
                      type={showCode ? 'text' : 'password'}
                      dir="ltr"
                      required
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder="كود المالك أو HL-XXXX-XXXX-XXXX"
                      className="w-full pl-10 pr-10 py-2.5 border border-gray-300 rounded-xl text-sm font-mono tracking-wider text-gray-900 text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
                    />
                    <KeyRound className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <button
                      type="button"
                      onClick={() => setShowCode((prev) => !prev)}
                      aria-label={showCode ? 'إخفاء الكود' : 'إظهار الكود'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#003366]"
                    >
                      {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center py-3 px-6 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-sm font-bold shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-60"
                >
                  {loading ? 'جاري التحقق...' : 'تسجيل الدخول'}
                </button>
              </form>

              <Link
                to="/signup"
                className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl border-2 border-[#ca8a04] text-[#926200] bg-amber-50/70 hover:bg-amber-50 text-sm font-bold transition-all duration-200"
              >
                <UserPlus className="w-4 h-4" />
                <span>إنشاء حساب جديد (Sign Up)</span>
              </Link>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-gray-200" />
                <span className="shrink-0 mx-3 text-xs font-medium text-gray-400">أو لحساب المالك عبر جوجل</span>
                <div className="flex-grow border-t border-gray-200" />
              </div>

              <button
                type="button"
                onClick={loginWithGoogle}
                disabled={loading}
                className="w-full flex items-center justify-center py-3 px-6 border border-gray-200 text-sm font-bold rounded-xl text-gray-700 bg-white hover:bg-gray-50 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#003366] disabled:opacity-50 transition-all duration-200 shadow-sm"
              >
                <img
                  src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                  alt="Google"
                  className="w-5 h-5 ml-3"
                />
                <span>الدخول عبر حساب جوجل</span>
              </button>
            </>
          )}

          <div className="pt-3 border-t border-gray-100 space-y-3">
            <Link
              to="/website"
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-gradient-to-l from-[#003366] to-[#004d99] hover:from-[#002244] hover:to-[#003366] text-white shadow-sm hover:shadow-md transition-all duration-200 border border-[#ca8a04]/40 group"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#ca8a04]/20 border border-[#ca8a04]/50 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5 text-[#ffab00] group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold leading-tight">تصفح الموقع الرسمي</div>
                  <div dir="ltr" className="text-[11px] text-[#ffab00]/90 font-mono text-right">
                    alhanylaw.vercel.app
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#ffab00] shrink-0" />
            </Link>
            <p className="text-xs text-gray-400 text-center">
              جميع الحقوق محفوظة &copy; {new Date().getFullYear()} ALHANYLAW
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
