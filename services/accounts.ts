import { AccountDisplayOptions, AccountsSummary, ClientAccount, CustomField } from '../types';
import { getSessionToken } from './inviteCodes';

export interface AccountServiceError extends Error {
  code?: string;
}

const createError = (message: string, code: string): AccountServiceError => {
  const err = new Error(message) as AccountServiceError;
  err.code = code;
  return err;
};

const apiRequest = async <T>(
  url: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> => {
  const token = getSessionToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw createError('تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى.', 'network-error');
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
    throw createError(message, code);
  }

  return data as T;
};

export const DEFAULT_DISPLAY_OPTIONS: AccountDisplayOptions = {
  showAgreedFees: true,
  showPayments: true,
  showRemaining: true,
  showDueItems: true,
  showExpenses: true,
  showNetFees: false,
  showCustomFields: true,
  showNotes: true,
};

export const normalizeDisplayOptions = (
  opts?: Partial<AccountDisplayOptions>
): AccountDisplayOptions => ({
  showAgreedFees: opts?.showAgreedFees ?? DEFAULT_DISPLAY_OPTIONS.showAgreedFees,
  showPayments: opts?.showPayments ?? DEFAULT_DISPLAY_OPTIONS.showPayments,
  showRemaining: opts?.showRemaining ?? DEFAULT_DISPLAY_OPTIONS.showRemaining,
  showDueItems: opts?.showDueItems ?? DEFAULT_DISPLAY_OPTIONS.showDueItems,
  showExpenses: opts?.showExpenses ?? DEFAULT_DISPLAY_OPTIONS.showExpenses,
  showNetFees: opts?.showNetFees ?? DEFAULT_DISPLAY_OPTIONS.showNetFees,
  showCustomFields: opts?.showCustomFields ?? DEFAULT_DISPLAY_OPTIONS.showCustomFields,
  showNotes: opts?.showNotes ?? DEFAULT_DISPLAY_OPTIONS.showNotes,
});

export interface AccountTotals {
  totalAgreedFees: number;
  totalPayments: number;
  totalDueItems: number;
  remainingBalance: number;
  totalExpenses: number;
  netFees: number;
}

export const computeAccountTotals = (account: ClientAccount): AccountTotals => {
  const totalPayments = account.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const totalDueItems = account.dueItems.reduce((sum, d) => sum + Number(d.amount || 0), 0);
  const totalExpenses = account.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalAgreedFees = Number(account.totalAgreedFees || 0);
  const remainingBalance =
    totalAgreedFees > 0 ? Math.max(0, totalAgreedFees - totalPayments) : totalDueItems;
  const netFees = Math.round((totalPayments - totalExpenses) * 100) / 100;

  return {
    totalAgreedFees: Math.round(totalAgreedFees * 100) / 100,
    totalPayments: Math.round(totalPayments * 100) / 100,
    totalDueItems: Math.round(totalDueItems * 100) / 100,
    remainingBalance: Math.round(remainingBalance * 100) / 100,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    netFees,
  };
};

export const formatMoney = (amount: number, currency = 'ج.م'): string =>
  `${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ${currency}`;

export const listOwnerAccounts = (): Promise<{
  items: ClientAccount[];
  summary: AccountsSummary;
}> => apiRequest('/api/owner/accounts');

export const getOwnerAccount = async (id: string): Promise<ClientAccount> => {
  const data = await apiRequest<{ item: ClientAccount }>(
    `/api/owner/accounts/${encodeURIComponent(id)}`
  );
  return data.item;
};

export const createOwnerAccount = (payload: {
  clientName: string;
  clientEmail?: string;
  phone?: string;
  caseTitle?: string;
  currency?: string;
  totalAgreedFees?: number;
  notes?: string;
}): Promise<{ item: ClientAccount; summary: AccountsSummary }> =>
  apiRequest('/api/owner/accounts', {
    method: 'POST',
    body: payload,
  });

export const updateOwnerAccount = (
  id: string,
  payload: Partial<{
    clientName: string;
    clientEmail: string;
    phone: string;
    caseTitle: string;
    currency: string;
    totalAgreedFees: number;
    notes: string;
    isVisibleToClient: boolean;
    clientVisibilitySettings: AccountDisplayOptions;
    markSent: boolean;
  }>
): Promise<{ item: ClientAccount; summary: AccountsSummary }> =>
  apiRequest(`/api/owner/accounts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: payload,
  });

export const deleteOwnerAccount = (id: string): Promise<{ ok: boolean; summary: AccountsSummary }> =>
  apiRequest(`/api/owner/accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

export type AccountEntryType = 'payment' | 'due' | 'expense';

export const addAccountEntry = async (
  accountId: string,
  payload: {
    type: AccountEntryType;
    amount: number;
    date: string;
    note?: string;
    purpose?: string;
    customFields?: CustomField[];
  }
): Promise<ClientAccount> => {
  const data = await apiRequest<{ item: ClientAccount }>(
    `/api/owner/accounts/${encodeURIComponent(accountId)}/entries`,
    {
      method: 'POST',
      body: payload,
    }
  );
  return data.item;
};

export const updateAccountEntry = async (
  accountId: string,
  entryId: string,
  payload: {
    type: AccountEntryType;
    amount: number;
    date: string;
    note?: string;
    purpose?: string;
    customFields?: CustomField[];
  }
): Promise<ClientAccount> => {
  const data = await apiRequest<{ item: ClientAccount }>(
    `/api/owner/accounts/${encodeURIComponent(accountId)}/entries/${encodeURIComponent(entryId)}`,
    {
      method: 'PUT',
      body: payload,
    }
  );
  return data.item;
};

export const deleteAccountEntry = async (
  accountId: string,
  entryId: string
): Promise<ClientAccount> => {
  const data = await apiRequest<{ item: ClientAccount }>(
    `/api/owner/accounts/${encodeURIComponent(accountId)}/entries/${encodeURIComponent(entryId)}`,
    {
      method: 'DELETE',
    }
  );
  return data.item;
};

export const getMySharedAccounts = async (): Promise<ClientAccount[]> => {
  if (!getSessionToken()) return [];
  const data = await apiRequest<{ items: ClientAccount[] }>('/api/my-account');
  return data.items || [];
};
