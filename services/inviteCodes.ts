import { InviteableRole, InviteCodeRecord, ProfileData, UpdateInvitePayload, UserRole } from '../types';

const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@gmail\.com$/;

export interface InviteServiceError extends Error {
  code?: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  role: UserRole;
  isOwner: boolean;
}

export interface AuthResponse {
  token: string;
  user: AuthUserDto;
}

export interface AuthStatus {
  ownerEmail: string;
  envPasscodeConfigured: boolean;
  ownerSetupRequired: boolean;
}

// Held strictly in JS memory — never stored in localStorage or sessionStorage
let inMemoryBearerToken: string | null = null;

export const setSessionToken = (token: string | null): void => {
  inMemoryBearerToken = token;
};

export const getSessionToken = (): string | null => inMemoryBearerToken;

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export const isValidGmail = (email: string): boolean => {
  const normalized = normalizeEmail(email);
  if (!GMAIL_REGEX.test(normalized)) return false;
  return !normalized.split('@')[0].includes('..');
};

export const compactCode = (code: string): string =>
  code.toUpperCase().replace(/[\s-]+/g, '');

const createServiceError = (message: string, code: string): InviteServiceError => {
  const err = new Error(message) as InviteServiceError;
  err.code = code;
  return err;
};

const apiRequest = async <T>(
  url: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<T> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.auth && inMemoryBearerToken) {
    headers.Authorization = `Bearer ${inMemoryBearerToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw createServiceError('تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى.', 'network-error');
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (!response.ok) {
    const message =
      typeof data.message === 'string' && data.message.trim().length > 0
        ? data.message
        : 'حدث خطأ أثناء تنفيذ الطلب.';
    const code = typeof data.code === 'string' ? data.code : 'request-failed';
    throw createServiceError(message, code);
  }

  return data as T;
};

export const getAuthStatus = (): Promise<AuthStatus> =>
  apiRequest<AuthStatus>('/api/auth/status');

export const setupOwnerPasscode = async (params: {
  email: string;
  passcode: string;
}): Promise<AuthResponse> => {
  return apiRequest<AuthResponse>('/api/auth/owner-setup', {
    method: 'POST',
    body: {
      email: normalizeEmail(params.email),
      passcode: params.passcode.trim(),
    },
  });
};

export const loginWithInviteCode = async (params: {
  email: string;
  accessCode: string;
}): Promise<AuthResponse> => {
  return apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: {
      email: normalizeEmail(params.email),
      accessCode: params.accessCode.trim(),
    },
  });
};

export const registerWithInviteCode = async (params: {
  firstName: string;
  lastName: string;
  email: string;
  accessCode: string;
}): Promise<AuthResponse> => {
  return apiRequest<AuthResponse>('/api/auth/signup', {
    method: 'POST',
    body: {
      firstName: params.firstName.trim(),
      lastName: params.lastName.trim(),
      email: normalizeEmail(params.email),
      accessCode: params.accessCode.trim(),
    },
  });
};

export const listInviteCodes = async (): Promise<InviteCodeRecord[]> => {
  const data = await apiRequest<{ items: InviteCodeRecord[] }>('/api/owner/invite-codes', {
    auth: true,
  });
  return data.items || [];
};

export const generateInviteCodeForEmail = async (params: {
  email: string;
  role: InviteableRole;
  note?: string;
}): Promise<InviteCodeRecord> => {
  const data = await apiRequest<{ item: InviteCodeRecord }>('/api/owner/invite-codes', {
    method: 'POST',
    auth: true,
    body: {
      email: normalizeEmail(params.email),
      role: params.role,
      note: (params.note || '').trim().slice(0, 120),
    },
  });
  return data.item;
};

export const regenerateInviteCodeForEmail = async (email: string): Promise<InviteCodeRecord> => {
  const data = await apiRequest<{ item: InviteCodeRecord }>(
    '/api/owner/invite-codes/regenerate',
    {
      method: 'POST',
      auth: true,
      body: { email: normalizeEmail(email) },
    }
  );
  return data.item;
};

export const revokeInviteCode = async (emailHash: string): Promise<InviteCodeRecord> => {
  const data = await apiRequest<{ item: InviteCodeRecord }>('/api/owner/invite-codes/revoke', {
    method: 'POST',
    auth: true,
    body: { emailHash },
  });
  return data.item;
};

export const getProfile = async (): Promise<ProfileData> => {
  const data = await apiRequest<{ profile: ProfileData }>('/api/profile', {
    auth: true,
  });
  return data.profile;
};

export const updateOwnerProfile = async (params: {
  firstName: string;
  lastName: string;
  email: string;
  newPasscode?: string;
}): Promise<AuthResponse & { profile: ProfileData }> => {
  return apiRequest<AuthResponse & { profile: ProfileData }>('/api/profile', {
    method: 'PUT',
    auth: true,
    body: {
      firstName: params.firstName.trim(),
      lastName: params.lastName.trim(),
      email: normalizeEmail(params.email),
      newPasscode: params.newPasscode ? params.newPasscode.trim() : undefined,
    },
  });
};

export const updateInviteRecord = async (
  emailHash: string,
  payload: UpdateInvitePayload
): Promise<{ previousEmailHash: string; item: InviteCodeRecord }> => {
  return apiRequest<{ previousEmailHash: string; item: InviteCodeRecord }>(
    `/api/owner/invite-codes/${encodeURIComponent(emailHash)}`,
    {
      method: 'PUT',
      auth: true,
      body: {
        ...payload,
        email: payload.email ? normalizeEmail(payload.email) : undefined,
        firstName: payload.firstName !== undefined ? payload.firstName.trim() : undefined,
        lastName: payload.lastName !== undefined ? payload.lastName.trim() : undefined,
        note: payload.note !== undefined ? payload.note.trim().slice(0, 120) : undefined,
        accessCode: payload.accessCode !== undefined ? payload.accessCode.trim() : undefined,
      },
    }
  );
};
