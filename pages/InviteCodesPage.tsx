import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MessageSquare,
  Pencil,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import {
  generateInviteCodeForEmail,
  getSessionToken,
  isValidGmail,
  listInviteCodes,
  regenerateInviteCodeForEmail,
  revokeInviteCode,
  updateInviteRecord,
} from '../services/inviteCodes';
import { InviteableRole, InviteCodeRecord, InviteCodeStatus, UserRole } from '../types';

type FilterStatus = 'all' | InviteCodeStatus;

const ROLE_LABELS: Record<InviteableRole, string> = {
  [UserRole.CLIENT]: 'موكل',
  [UserRole.SECRETARY]: 'سكرتير',
  [UserRole.PARTNER]: 'شريك',
};

const STATUS_META: Record<InviteCodeStatus, { label: string; badgeClass: string }> = {
  active: { label: 'جاهز للتفعيل', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  used: { label: 'مفعّل', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  revoked: { label: 'ملغى', badgeClass: 'bg-red-100 text-red-700 border-red-200' },
};

const buildShareMessage = (record: InviteCodeRecord) =>
  `مرحباً،\nتم إنشاء كود دخول خاص بك للانضمام إلى منصة ALHANYLAW للإدارة القانونية:\n\nالبريد الإلكتروني (Gmail): ${record.email}\nكود الدخول: ${record.code}\n\nيرجى فتح التطبيق، والضغط على "إنشاء حساب جديد (Sign Up)"، ثم إدخال الاسم الأول والاسم الثاني والبريد الإلكتروني وكود الدخول.\nملاحظة: هذا الكود مخصص لبريدك الإلكتروني فقط ولا يعمل مع أي بريد آخر.`;

const formatDate = (iso?: string) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
};

const InviteCodesPage: React.FC = () => {
  const { isOwner } = useAuth();
  const [records, setRecords] = useState<InviteCodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  // Generator form state
  const [emailInput, setEmailInput] = useState('');
  const [roleInput, setRoleInput] = useState<InviteableRole>(UserRole.CLIENT);
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastGenerated, setLastGenerated] = useState<InviteCodeRecord | null>(null);

  // Table & UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [confirmRevokeKey, setConfirmRevokeKey] = useState<string | null>(null);

  // Edit user modal state
  const [editingRecord, setEditingRecord] = useState<InviteCodeRecord | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<InviteableRole>(UserRole.CLIENT);
  const [editNote, setEditNote] = useState('');
  const [editCodeMode, setEditCodeMode] = useState<'keep' | 'custom' | 'auto'>('keep');
  const [editCustomCode, setEditCustomCode] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const loadCodes = useCallback(async () => {
    if (!getSessionToken()) {
      setPageError('لتوليد وإدارة أكواد الدخول، يرجى تسجيل الخروج ثم الدخول ببريد المالك وكود الدخول الخاص بك.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setPageError(null);
    try {
      const data = await listInviteCodes();
      setRecords(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذر تحميل أكواد الدخول.';
      setPageError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOwner) {
      loadCodes();
    } else {
      setLoading(false);
    }
  }, [isOwner, loadCodes]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setLastGenerated(null);

    if (!isValidGmail(emailInput)) {
      setFormError('يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await generateInviteCodeForEmail({
        email: emailInput,
        role: roleInput,
        note: noteInput,
      });
      setLastGenerated(created);
      setEmailInput('');
      setNoteInput('');
      setRevealedKeys((prev) => ({ ...prev, [created.emailHash]: true }));
      setRecords((prev) => {
        const filtered = prev.filter((item) => item.emailHash !== created.emailHash);
        return [created, ...filtered];
      });
      setPageError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'فشل توليد الكود.';
      setFormError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegenerate = async (record: InviteCodeRecord) => {
    setActionBusyKey(record.emailHash);
    setPageError(null);
    try {
      const updated = await regenerateInviteCodeForEmail(record.email);
      setLastGenerated(updated);
      setRevealedKeys((prev) => ({ ...prev, [updated.emailHash]: true }));
      setRecords((prev) =>
        prev.map((item) => (item.emailHash === updated.emailHash ? updated : item))
      );
      setConfirmRevokeKey(null);
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : 'تعذر إعادة توليد الكود.');
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleRevoke = async (record: InviteCodeRecord) => {
    setActionBusyKey(record.emailHash);
    setPageError(null);
    try {
      await revokeInviteCode(record.emailHash);
      const now = new Date().toISOString();
      setRecords((prev) =>
        prev.map((item) =>
          item.emailHash === record.emailHash ? { ...item, status: 'revoked', revokedAt: now } : item
        )
      );
      setConfirmRevokeKey(null);
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : 'تعذر إلغاء الكود.');
    } finally {
      setActionBusyKey(null);
    }
  };

  const openEditModal = (record: InviteCodeRecord) => {
    setEditingRecord(record);
    setEditFirstName(record.firstName || '');
    setEditLastName(record.lastName || '');
    setEditEmail(record.email);
    setEditRole(record.role);
    setEditNote(record.note || '');
    setEditCodeMode('keep');
    setEditCustomCode('');
    setEditError(null);
  };

  const closeEditModal = () => {
    if (editSaving) return;
    setEditingRecord(null);
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setEditError(null);

    if (!isValidGmail(editEmail)) {
      setEditError('يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.');
      return;
    }
    if (editCodeMode === 'custom') {
      const compact = editCustomCode.trim().replace(/[\s-]+/g, '');
      if (compact.length < 4 || compact.length > 32) {
        setEditError('يجب أن يكون كود الدخول بين 4 و32 حرفاً أو رقماً.');
        return;
      }
    }

    setEditSaving(true);
    try {
      const result = await updateInviteRecord(editingRecord.emailHash, {
        firstName: editFirstName,
        lastName: editLastName,
        email: editEmail,
        role: editRole,
        note: editNote,
        accessCode: editCodeMode === 'custom' ? editCustomCode : undefined,
        autoGenerateCode: editCodeMode === 'auto',
      });

      const updated = result.item;
      setRecords((prev) =>
        prev.map((item) => (item.emailHash === result.previousEmailHash ? updated : item))
      );
      if (editCodeMode !== 'keep' || updated.email !== editingRecord.email) {
        setLastGenerated(updated);
        setRevealedKeys((prev) => ({ ...prev, [updated.emailHash]: true }));
      }
      setEditingRecord(null);
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : 'تعذر حفظ تعديلات المستخدم.');
    } finally {
      setEditSaving(false);
    }
  };

  const stats = useMemo(() => {
    return records.reduce(
      (acc, item) => {
        acc.total += 1;
        acc[item.status] += 1;
        return acc;
      },
      { total: 0, active: 0, used: 0, revoked: 0 }
    );
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const fullName = `${item.firstName || ''} ${item.lastName || ''}`.toLowerCase();
      return (
        item.email.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q) ||
        fullName.includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

  if (!isOwner) {
    return (
      <div className="bg-surface rounded-2xl shadow-lg p-8 text-center max-w-lg mx-auto mt-10">
        <KeyRound className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h1 className="text-2xl font-bold text-slate-900">صلاحية مقصورة على المالك</h1>
        <p className="mt-2 text-sm text-slate-600">
          توليد وإدارة أكواد الدخول متاح فقط لحساب مالك التطبيق.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
            <KeyRound className="w-7 h-7 text-[#003366]" />
            <span>إدارة أكواد الدخول</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            أنشئ كوداً فريداً ومرتبطاً ببريد Gmail محدد لكل عميل أو عضو فريق. لا يتم تكرار أي كود نهائياً.
          </p>
        </div>
        <button
          type="button"
          onClick={loadCodes}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold text-[#003366] hover:bg-slate-50 shadow-sm transition disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث القائمة</span>
        </button>
      </div>

      {pageError && (
        <div className="bg-red-50 border-r-4 border-red-500 rounded-l-xl p-4 shadow-sm">
          <p className="text-sm font-bold text-red-800">{pageError}</p>
        </div>
      )}

      {/* Generator Card */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
        <div className="bg-[#003366] px-5 sm:px-6 py-4 flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-[#ffab00]" />
          <h2 className="text-lg font-bold text-white">توليد كود جديد لعميل</h2>
        </div>

        <form onSubmit={handleGenerate} className="p-5 sm:p-6 space-y-4">
          {formError && (
            <div className="bg-red-50 border-r-4 border-red-500 px-4 py-3 rounded-l-lg text-sm font-bold text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label htmlFor="invite-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                بريد العميل (Gmail) *
              </label>
              <div className="relative">
                <input
                  id="invite-email"
                  type="email"
                  dir="ltr"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="client@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="invite-role" className="block text-xs font-bold text-slate-700 mb-1.5">
                نوع الحساب
              </label>
              <select
                id="invite-role"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as InviteableRole)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
              >
                <option value={UserRole.CLIENT}>موكل</option>
                <option value={UserRole.SECRETARY}>سكرتير</option>
                <option value={UserRole.PARTNER}>شريك</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label htmlFor="invite-note" className="block text-xs font-bold text-slate-700 mb-1.5">
                ملاحظة / اسم العميل (اختياري)
              </label>
              <input
                id="invite-note"
                type="text"
                maxLength={120}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="مثال: أ. محمد - قضية تجارية"
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>يتم حجز بصمة الكود نهائياً لمنع تكراره مع أي بريد آخر حتى بعد الإلغاء.</span>
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-sm font-bold shadow-md transition disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              <span>{submitting ? 'جاري التوليد...' : 'توليد كود تلقائياً'}</span>
            </button>
          </div>
        </form>

        {/* Highlight newly generated code */}
        {lastGenerated && (
          <div className="mx-5 sm:mx-6 mb-6 p-4 sm:p-5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-sm font-bold text-emerald-900">
                تم توليد الكود الفريد بنجاح للبريد:
              </p>
              <span dir="ltr" className="text-xs font-mono bg-white px-2.5 py-1 rounded-md border border-emerald-200 text-slate-700">
                {lastGenerated.email}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div
                dir="ltr"
                className="flex-1 bg-white border-2 border-emerald-400 rounded-xl px-4 py-3 text-center font-mono text-lg sm:text-xl font-bold tracking-widest text-[#003366] select-all"
              >
                {lastGenerated.code}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => copyText('latest-code', lastGenerated.code)}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-xs font-bold transition"
                >
                  {copiedKey === 'latest-code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKey === 'latest-code' ? 'تم النسخ' : 'نسخ الكود'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText('latest-msg', buildShareMessage(lastGenerated))}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                >
                  {copiedKey === 'latest-msg' ? <Check className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                  <span>{copiedKey === 'latest-msg' ? 'تم نسخ الرسالة' : 'نسخ رسالة للعميل'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
          <p className="text-xs font-medium text-slate-500">إجمالي الأكواد</p>
          <p className="mt-1 text-2xl font-bold text-[#003366]">{stats.total}</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm border border-amber-200">
          <p className="text-xs font-medium text-amber-700">جاهزة للتفعيل</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">{stats.active}</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm border border-emerald-200">
          <p className="text-xs font-medium text-emerald-700">مفعّلة</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{stats.used}</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm border border-red-200">
          <p className="text-xs font-medium text-red-700">ملغاة</p>
          <p className="mt-1 text-2xl font-bold text-red-600">{stats.revoked}</p>
        </div>
      </div>

      {/* Filter & Table */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالبريد الإلكتروني أو الكود أو الاسم..."
              className="w-full pr-9 pl-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'الكل'],
                ['active', 'جاهز للتفعيل'],
                ['used', 'مفعّل'],
                ['revoked', 'ملغى'],
              ] as [FilterStatus, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setStatusFilter(value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  statusFilter === value
                    ? 'bg-[#003366] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">جاري تحميل أكواد الدخول...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {records.length === 0
              ? 'لم يتم توليد أي أكواد بعد. أدخل بريد العميل بالأعلى لإنشاء أول كود فريد.'
              : 'لا توجد نتائج مطابقة للبحث الحالي.'}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-right">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-xs font-bold text-slate-600">البريد الإلكتروني</th>
                    <th className="px-4 py-3 text-xs font-bold text-slate-600">الاسم / ملاحظة</th>
                    <th className="px-4 py-3 text-xs font-bold text-slate-600">الدور</th>
                    <th className="px-4 py-3 text-xs font-bold text-slate-600">كود الدخول</th>
                    <th className="px-4 py-3 text-xs font-bold text-slate-600">الحالة</th>
                    <th className="px-4 py-3 text-xs font-bold text-slate-600">التاريخ</th>
                    <th className="px-4 py-3 text-xs font-bold text-slate-600">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((rec) => {
                    const isRevealed = Boolean(revealedKeys[rec.emailHash]);
                    const isBusy = actionBusyKey === rec.emailHash;
                    const registeredName = `${rec.firstName || ''} ${rec.lastName || ''}`.trim();
                    return (
                      <tr key={rec.emailHash} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-sm font-mono text-slate-800" dir="ltr">
                          {rec.email}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700">
                          <div className="font-semibold">{registeredName || rec.note || '—'}</div>
                          {registeredName && rec.note && (
                            <div className="text-xs text-slate-400">{rec.note}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-700">
                          {ROLE_LABELS[rec.role] || rec.role}
                        </td>
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-1.5" dir="ltr">
                            <code className="text-xs font-mono bg-slate-100 px-2 py-1 rounded text-[#003366] font-bold">
                              {isRevealed ? rec.code : 'HL-••••-••••-••••'}
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedKeys((prev) => ({
                                  ...prev,
                                  [rec.emailHash]: !prev[rec.emailHash],
                                }))
                              }
                              aria-label={isRevealed ? 'إخفاء' : 'إظهار'}
                              className="p-1 text-slate-500 hover:text-[#003366]"
                            >
                              {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => copyText(`code-${rec.emailHash}`, rec.code)}
                              aria-label="نسخ الكود"
                              className="p-1 text-slate-500 hover:text-[#003366]"
                            >
                              {copiedKey === `code-${rec.emailHash}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${STATUS_META[rec.status].badgeClass}`}
                          >
                            {STATUS_META[rec.status].label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(rec.usedAt || rec.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-700 transition"
                              title="تعديل بيانات المستخدم (الاسم / البريد / الكود)"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => copyText(`msg-${rec.emailHash}`, buildShareMessage(rec))}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-700 transition"
                              title="نسخ رسالة التفعيل للعميل"
                            >
                              {copiedKey === `msg-${rec.emailHash}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <MessageSquare className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRegenerate(rec)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-[#003366] transition disabled:opacity-50"
                              title="إعادة توليد كود جديد فريد"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                            </button>
                            {rec.status !== 'revoked' && (
                              confirmRevokeKey === rec.emailHash ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRevoke(rec)}
                                  className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 transition disabled:opacity-50"
                                >
                                  تأكيد الإلغاء
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeKey(rec.emailHash)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-slate-600 hover:text-red-600 transition"
                                  title="إلغاء الكود"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-slate-200">
              {filteredRecords.map((rec) => {
                const isRevealed = Boolean(revealedKeys[rec.emailHash]);
                const isBusy = actionBusyKey === rec.emailHash;
                const registeredName = `${rec.firstName || ''} ${rec.lastName || ''}`.trim();
                return (
                  <div key={rec.emailHash} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-mono font-bold text-slate-900 truncate" dir="ltr">
                          {rec.email}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {registeredName || rec.note || 'لم يكتمل التسجيل بعد'} • {ROLE_LABELS[rec.role] || rec.role}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_META[rec.status].badgeClass}`}
                      >
                        {STATUS_META[rec.status].label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl px-3 py-2" dir="ltr">
                      <code className="text-xs font-mono font-bold text-[#003366]">
                        {isRevealed ? rec.code : 'HL-••••-••••-••••'}
                      </code>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedKeys((prev) => ({
                              ...prev,
                              [rec.emailHash]: !prev[rec.emailHash],
                            }))
                          }
                          className="p-1.5 text-slate-500 hover:text-[#003366]"
                        >
                          {isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(`mcode-${rec.emailHash}`, rec.code)}
                          className="p-1.5 text-slate-500 hover:text-[#003366]"
                        >
                          {copiedKey === `mcode-${rec.emailHash}` ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>تعديل البيانات</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(`mmsg-${rec.emailHash}`, buildShareMessage(rec))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200"
                      >
                        {copiedKey === `mmsg-${rec.emailHash}` ? <Check className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
                        <span>{copiedKey === `mmsg-${rec.emailHash}` ? 'تم النسخ' : 'نسخ الرسالة'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRegenerate(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-[#003366] text-xs font-bold disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                        <span>كود جديد</span>
                      </button>
                      {rec.status !== 'revoked' && (
                        confirmRevokeKey === rec.emailHash ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRevoke(rec)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold"
                          >
                            <span>تأكيد الإلغاء</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeKey(rec.emailHash)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold border border-red-200"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>إلغاء</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Edit User Modal */}
      {editingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={closeEditModal}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#003366] px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-white">
                <Pencil className="w-5 h-5 text-[#ffab00]" />
                <h2 className="text-base font-bold">تعديل بيانات المستخدم</h2>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="إغلاق"
                className="text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4 overflow-y-auto">
              {editError && (
                <div className="bg-red-50 border-r-4 border-red-500 p-3 rounded-l-lg text-sm font-bold text-red-700">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="edit-first-name" className="block text-xs font-bold text-slate-700 mb-1">
                    الاسم الأول
                  </label>
                  <div className="relative">
                    <input
                      id="edit-first-name"
                      type="text"
                      maxLength={80}
                      value={editFirstName}
                      onChange={(e) => setEditFirstName(e.target.value)}
                      placeholder="الاسم الأول"
                      className="w-full pr-9 pl-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                    />
                    <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-last-name" className="block text-xs font-bold text-slate-700 mb-1">
                    الاسم الثاني
                  </label>
                  <div className="relative">
                    <input
                      id="edit-last-name"
                      type="text"
                      maxLength={80}
                      value={editLastName}
                      onChange={(e) => setEditLastName(e.target.value)}
                      placeholder="الاسم الثاني"
                      className="w-full pr-9 pl-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                    />
                    <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="edit-email" className="block text-xs font-bold text-slate-700 mb-1">
                  البريد الإلكتروني (Gmail) *
                </label>
                <div className="relative">
                  <input
                    id="edit-email"
                    type="email"
                    dir="ltr"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm font-mono text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="edit-role" className="block text-xs font-bold text-slate-700 mb-1">
                    نوع الحساب
                  </label>
                  <select
                    id="edit-role"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as InviteableRole)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                  >
                    <option value={UserRole.CLIENT}>موكل</option>
                    <option value={UserRole.SECRETARY}>سكرتير</option>
                    <option value={UserRole.PARTNER}>شريك</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="edit-note" className="block text-xs font-bold text-slate-700 mb-1">
                    ملاحظة
                  </label>
                  <input
                    id="edit-note"
                    type="text"
                    maxLength={120}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="ملاحظة اختيارية"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#ca8a04]" />
                  <span>تعديل كود الدخول</span>
                </p>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['keep', 'إبقاء الحالي'],
                      ['auto', 'توليد جديد'],
                      ['custom', 'كود مخصص'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setEditCodeMode(mode)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                        editCodeMode === mode
                          ? 'bg-[#003366] text-white border-[#003366]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {editCodeMode === 'keep' && (
                  <p dir="ltr" className="text-xs font-mono text-slate-500 bg-slate-50 px-3 py-2 rounded-lg text-center">
                    الكود الحالي: {editingRecord.code}
                  </p>
                )}

                {editCodeMode === 'auto' && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                    سيتم توليد كود جديد فريد تلقائياً وربطه بالبريد الإلكتروني المحدّث دون تكرار أي كود سابق.
                  </p>
                )}

                {editCodeMode === 'custom' && (
                  <div>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={editCustomCode}
                      onChange={(e) => setEditCustomCode(e.target.value)}
                      placeholder="HL-XXXX-XXXX-XXXX"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono text-center tracking-wider focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      سيتم التحقق من عدم استخدام هذا الكود سابقاً لأي مستخدم آخر.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={editSaving}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-xs font-bold shadow-sm transition disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{editSaving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InviteCodesPage;
