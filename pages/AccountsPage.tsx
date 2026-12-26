import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  Mail,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import { api } from '../services/api';
import {
  AccountEntryType,
  DEFAULT_DISPLAY_OPTIONS,
  addAccountEntry,
  computeAccountTotals,
  createOwnerAccount,
  deleteAccountEntry,
  deleteOwnerAccount,
  formatMoney,
  getOwnerAccount,
  listOwnerAccounts,
  normalizeDisplayOptions,
  updateAccountEntry,
  updateOwnerAccount,
} from '../services/accounts';
import { getSessionToken, isValidGmail } from '../services/inviteCodes';
import {
  AccountDisplayOptions,
  AccountsSummary,
  Client,
  ClientAccount,
  CustomField,
  DueEntry,
  ExpenseEntry,
  PaymentEntry,
} from '../types';
import {
  buildEmailStatementBody,
  downloadAccountPdf,
  printAccountStatement,
} from '../utils/accountPdf';

const CURRENCIES = ['ج.م', 'ر.س', 'د.إ', '$', '€'];
const todayIso = () => new Date().toISOString().slice(0, 10);

const formatDateAr = (iso?: string) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
};

const DISPLAY_OPTION_ITEMS: {
  key: keyof AccountDisplayOptions;
  label: string;
  hint?: string;
}[] = [
  { key: 'showAgreedFees', label: 'إجمالي الأتعاب المتفق عليها' },
  { key: 'showPayments', label: 'قسم المدفوعات المسددة وإجمالي المدفوع' },
  { key: 'showRemaining', label: 'إجمالي المتبقي غير المسدد' },
  { key: 'showDueItems', label: 'جدول المبالغ المتبقية / المستحقة بالتاريخ' },
  { key: 'showExpenses', label: 'قسم المصروفات ووجه الصرف وإجمالي المصروفات' },
  {
    key: 'showNetFees',
    label: 'صافي الأتعاب (المدفوع - المصروفات)',
    hint: 'مخفي افتراضياً لحماية خصوصية دخلك الصافي',
  },
  { key: 'showCustomFields', label: 'الحقول الإضافية المخصصة داخل البنود' },
  { key: 'showNotes', label: 'الملاحظات العامة' },
];

type EntryModalState = {
  type: AccountEntryType;
  mode: 'create' | 'edit';
  entryId?: string;
  amount: string;
  date: string;
  text: string;
  customFields: CustomField[];
};

const makeFieldId = () => `cf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

const DisplayOptionsChecklist: React.FC<{
  options: AccountDisplayOptions;
  onChange: (next: AccountDisplayOptions) => void;
}> = ({ options, onChange }) => (
  <div className="space-y-2">
    {DISPLAY_OPTION_ITEMS.map((item) => {
      const checked = options[item.key];
      const isPrivateItem = item.key === 'showNetFees';
      return (
        <label
          key={item.key}
          className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
            checked
              ? isPrivateItem
                ? 'bg-teal-50 border-teal-300'
                : 'bg-blue-50/70 border-blue-200'
              : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange({ ...options, [item.key]: e.target.checked })}
            className="mt-0.5 w-4 h-4 accent-[#003366] rounded shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-slate-800">{item.label}</p>
            {item.hint && (
              <p className="text-[11px] text-amber-700 font-medium mt-0.5">{item.hint}</p>
            )}
          </div>
        </label>
      );
    })}
  </div>
);

const renderCustomFieldsBadges = (fields?: CustomField[]) => {
  if (!fields || fields.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {fields.map((f) => (
        <span
          key={f.id}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-700"
        >
          <strong className="text-[#003366]">{f.label}:</strong>
          <span>{f.value || '—'}</span>
        </span>
      ))}
    </div>
  );
};

const AccountsPage: React.FC = () => {
  const { accountId } = useParams<{ accountId?: string }>();
  const navigate = useNavigate();
  const { isOwner } = useAuth();

  const [accounts, setAccounts] = useState<ClientAccount[]>([]);
  const [summary, setSummary] = useState<AccountsSummary | null>(null);
  const [clientsList, setClientsList] = useState<Client[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [activeAccount, setActiveAccount] = useState<ClientAccount | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null);

  // Create / Edit Account Modal
  const [accountModalOpen, setAccountModalOpen] = useState<'create' | 'edit' | null>(null);
  const [formClientName, setFormClientName] = useState('');
  const [formClientEmail, setFormClientEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formCaseTitle, setFormCaseTitle] = useState('');
  const [formCurrency, setFormCurrency] = useState('ج.م');
  const [formAgreedFees, setFormAgreedFees] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  // Entry Add/Edit Modal (with dynamic custom fields!)
  const [entryModal, setEntryModal] = useState<EntryModalState | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [entrySaving, setEntrySaving] = useState(false);

  // PDF / Print Filter Modal
  const [exportFilterMode, setExportFilterMode] = useState<'pdf' | 'print' | null>(null);
  const [exportFilterOpts, setExportFilterOpts] = useState<AccountDisplayOptions>({
    ...DEFAULT_DISPLAY_OPTIONS,
  });

  // Client Visibility Filter Modal
  const [visibilityModalOpen, setVisibilityModalOpen] = useState(false);
  const [visibilityEnabled, setVisibilityEnabled] = useState(false);
  const [visibilityOpts, setVisibilityOpts] = useState<AccountDisplayOptions>({
    ...DEFAULT_DISPLAY_OPTIONS,
  });
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [visibilitySaving, setVisibilitySaving] = useState(false);

  // Email & Send PDF Modal
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailTarget, setEmailTarget] = useState('');
  const [emailFilterOpts, setEmailFilterOpts] = useState<AccountDisplayOptions>({
    ...DEFAULT_DISPLAY_OPTIONS,
  });
  const [emailModalError, setEmailModalError] = useState<string | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg((curr) => (curr === msg ? null : curr)), 4000);
  };

  const loadList = useCallback(async () => {
    if (!getSessionToken()) {
      setError('لإدارة حسابات الموكلين، يرجى تسجيل الدخول ببريد المستشار وكود الدخول الخاص بك.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [res, clients] = await Promise.all([listOwnerAccounts(), api.getClients()]);
      setAccounts(res.items);
      setSummary(res.summary);
      setClientsList(clients);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل حسابات الموكلين.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSingle = useCallback(async (id: string) => {
    if (!getSessionToken()) {
      setError('لإدارة حسابات الموكلين، يرجى تسجيل الدخول ببريد المستشار وكود الدخول الخاص بك.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const acc = await getOwnerAccount(id);
      setActiveAccount(acc);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل حساب الموكل.');
      setActiveAccount(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setConfirmDeleteAccount(false);
    setConfirmDeleteEntryId(null);
    if (accountId) {
      loadSingle(accountId);
    } else {
      setActiveAccount(null);
      loadList();
    }
  }, [isOwner, accountId, loadList, loadSingle]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.clientName.toLowerCase().includes(q) ||
        a.clientEmail.toLowerCase().includes(q) ||
        a.caseTitle.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q)
    );
  }, [accounts, searchQuery]);

  const openCreateAccountModal = () => {
    setFormClientName('');
    setFormClientEmail('');
    setFormPhone('');
    setFormCaseTitle('');
    setFormCurrency('ج.م');
    setFormAgreedFees('');
    setFormNotes('');
    setFormError(null);
    setAccountModalOpen('create');
  };

  const openEditAccountModal = (acc: ClientAccount) => {
    setFormClientName(acc.clientName);
    setFormClientEmail(acc.clientEmail);
    setFormPhone(acc.phone);
    setFormCaseTitle(acc.caseTitle);
    setFormCurrency(acc.currency || 'ج.م');
    setFormAgreedFees(acc.totalAgreedFees ? String(acc.totalAgreedFees) : '');
    setFormNotes(acc.notes);
    setFormError(null);
    setAccountModalOpen('edit');
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const name = formClientName.trim();
    const email = formClientEmail.trim().toLowerCase();
    const agreed = formAgreedFees.trim() === '' ? 0 : Number(formAgreedFees);

    if (name.length < 2) {
      setFormError('يرجى إدخال اسم الموكل (حرفين على الأقل).');
      return;
    }
    if (email && !isValidGmail(email)) {
      setFormError('يرجى إدخال بريد Gmail صحيح للموكل ينتهي بـ @gmail.com أو تركه فارغاً.');
      return;
    }
    if (!Number.isFinite(agreed) || agreed < 0) {
      setFormError('يرجى إدخال مبلغ صحيح لإجمالي الأتعاب.');
      return;
    }

    setFormSaving(true);
    try {
      if (accountModalOpen === 'create') {
        const res = await createOwnerAccount({
          clientName: name,
          clientEmail: email,
          phone: formPhone.trim(),
          caseTitle: formCaseTitle.trim(),
          currency: formCurrency,
          totalAgreedFees: agreed,
          notes: formNotes.trim(),
        });
        setAccountModalOpen(null);
        flashSuccess('تم إنشاء حساب الموكل بنجاح (مخفي عن الموكل حتى تقرر إظهاره).');
        navigate(`/accounts/${res.item.id}`);
      } else if (accountModalOpen === 'edit' && activeAccount) {
        const res = await updateOwnerAccount(activeAccount.id, {
          clientName: name,
          clientEmail: email,
          phone: formPhone.trim(),
          caseTitle: formCaseTitle.trim(),
          currency: formCurrency,
          totalAgreedFees: agreed,
          notes: formNotes.trim(),
        });
        setActiveAccount(res.item);
        setAccountModalOpen(null);
        flashSuccess('تم تحديث بيانات الحساب بنجاح.');
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات الحساب.');
    } finally {
      setFormSaving(false);
    }
  };

  const openVisibilityModal = () => {
    if (!activeAccount) return;
    setVisibilityEnabled(Boolean(activeAccount.isVisibleToClient));
    setVisibilityOpts(normalizeDisplayOptions(activeAccount.clientVisibilitySettings));
    setVisibilityError(null);
    setVisibilityModalOpen(true);
  };

  const handleSaveVisibility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount) return;
    setVisibilityError(null);

    if (visibilityEnabled && !activeAccount.clientEmail) {
      setVisibilityError(
        'يرجى ربط البريد الإلكتروني (Gmail) الخاص بالموكل أولاً قبل تفعيل إظهار الحساب له.'
      );
      return;
    }

    setVisibilitySaving(true);
    try {
      const res = await updateOwnerAccount(activeAccount.id, {
        isVisibleToClient: visibilityEnabled,
        clientVisibilitySettings: visibilityOpts,
      });
      setActiveAccount(res.item);
      setVisibilityModalOpen(false);
      flashSuccess(
        visibilityEnabled
          ? 'تم تحديث إعدادات العرض وإظهار الأقسام المحددة فقط للموكل.'
          : 'تم إخفاء الحساب عن الموكل وحفظ إعدادات العرض.'
      );
    } catch (err: unknown) {
      setVisibilityError(err instanceof Error ? err.message : 'تعذر حفظ إعدادات الظهور.');
    } finally {
      setVisibilitySaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!activeAccount) return;
    setBusyAction('delete-account');
    try {
      await deleteOwnerAccount(activeAccount.id);
      navigate('/accounts');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الحساب.');
      setBusyAction(null);
    }
  };

  const openCreateEntry = (type: AccountEntryType) => {
    setEntryError(null);
    setEntryModal({
      type,
      mode: 'create',
      amount: '',
      date: todayIso(),
      text: '',
      customFields: [],
    });
  };

  const openEditEntry = (
    type: AccountEntryType,
    entry: PaymentEntry | DueEntry | ExpenseEntry
  ) => {
    setEntryError(null);
    setEntryModal({
      type,
      mode: 'edit',
      entryId: entry.id,
      amount: String(entry.amount),
      date: entry.date,
      text: type === 'expense' ? (entry as ExpenseEntry).purpose : (entry as PaymentEntry).note,
      customFields: (entry.customFields || []).map((f) => ({ ...f })),
    });
  };

  const addCustomFieldRow = () => {
    if (!entryModal) return;
    if (entryModal.customFields.length >= 20) return;
    setEntryModal({
      ...entryModal,
      customFields: [...entryModal.customFields, { id: makeFieldId(), label: '', value: '' }],
    });
  };

  const updateCustomFieldRow = (id: string, key: 'label' | 'value', val: string) => {
    if (!entryModal) return;
    setEntryModal({
      ...entryModal,
      customFields: entryModal.customFields.map((f) => (f.id === id ? { ...f, [key]: val } : f)),
    });
  };

  const removeCustomFieldRow = (id: string) => {
    if (!entryModal) return;
    setEntryModal({
      ...entryModal,
      customFields: entryModal.customFields.filter((f) => f.id !== id),
    });
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !entryModal) return;
    setEntryError(null);

    const amountNum = Number(entryModal.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setEntryError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    if (entryModal.type === 'expense' && entryModal.text.trim().length < 2) {
      setEntryError('يرجى توضيح وجه الصرف.');
      return;
    }

    const cleanedFields = entryModal.customFields
      .map((f) => ({ id: f.id, label: f.label.trim(), value: f.value.trim() }))
      .filter((f) => f.label.length > 0 || f.value.length > 0);

    setEntrySaving(true);
    try {
      const payload =
        entryModal.type === 'expense'
          ? {
              type: entryModal.type,
              amount: amountNum,
              date: entryModal.date,
              purpose: entryModal.text.trim(),
              customFields: cleanedFields,
            }
          : {
              type: entryModal.type,
              amount: amountNum,
              date: entryModal.date,
              note: entryModal.text.trim(),
              customFields: cleanedFields,
            };

      const updated =
        entryModal.mode === 'create'
          ? await addAccountEntry(activeAccount.id, payload)
          : await updateAccountEntry(activeAccount.id, entryModal.entryId!, payload);

      setActiveAccount(updated);
      setEntryModal(null);
      flashSuccess(entryModal.mode === 'create' ? 'تمت إضافة البند بنجاح.' : 'تم تعديل البند بنجاح.');
    } catch (err: unknown) {
      setEntryError(err instanceof Error ? err.message : 'تعذر حفظ البند.');
    } finally {
      setEntrySaving(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!activeAccount) return;
    setBusyAction(`del-${entryId}`);
    try {
      const updated = await deleteAccountEntry(activeAccount.id, entryId);
      setActiveAccount(updated);
      setConfirmDeleteEntryId(null);
      flashSuccess('تم حذف البند بنجاح.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر حذف البند.');
    } finally {
      setBusyAction(null);
    }
  };

  const openExportFilter = (mode: 'pdf' | 'print') => {
    setExportFilterOpts({ ...DEFAULT_DISPLAY_OPTIONS });
    setExportFilterMode(mode);
  };

  const handleConfirmExport = async () => {
    if (!activeAccount || !exportFilterMode) return;
    if (exportFilterMode === 'print') {
      printAccountStatement(activeAccount, exportFilterOpts);
      setExportFilterMode(null);
      return;
    }

    setBusyAction('pdf');
    setError(null);
    try {
      const fileName = await downloadAccountPdf(activeAccount, exportFilterOpts);
      setExportFilterMode(null);
      flashSuccess(`تم إنشاء وتحميل ملف PDF حسب الفلتر المحدد: ${fileName}`);
    } catch {
      setError('تعذر إنشاء ملف PDF. يمكنك استخدام زر الطباعة وحفظه كـ PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  const openEmailModal = () => {
    if (!activeAccount) return;
    setEmailTarget(activeAccount.clientEmail || '');
    setEmailFilterOpts({ ...DEFAULT_DISPLAY_OPTIONS });
    setEmailModalError(null);
    setCopiedSummary(false);
    setEmailModalOpen(true);
  };

  const handleCopyEmailSummary = async () => {
    if (!activeAccount) return;
    try {
      await navigator.clipboard.writeText(buildEmailStatementBody(activeAccount, emailFilterOpts));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleLinkAndSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount) return;
    setEmailModalError(null);

    const normalized = emailTarget.trim().toLowerCase();
    if (!isValidGmail(normalized)) {
      setEmailModalError('يرجى إدخال بريد Gmail صحيح للموكل ينتهي بـ @gmail.com.');
      return;
    }

    setEmailSending(true);
    try {
      const res = await updateOwnerAccount(activeAccount.id, {
        clientEmail: normalized,
        markSent: true,
      });
      setActiveAccount(res.item);

      await downloadAccountPdf(res.item, emailFilterOpts);

      const subject = encodeURIComponent(`كشف حساب مالي - ${res.item.clientName} | ALHANYLAW`);
      const body = encodeURIComponent(buildEmailStatementBody(res.item, emailFilterOpts));
      const mailtoLink = document.createElement('a');
      mailtoLink.href = `mailto:${encodeURIComponent(normalized)}?subject=${subject}&body=${body}`;
      mailtoLink.click();

      setEmailModalOpen(false);
      flashSuccess('تم ربط البريد وتحميل ملف PDF المفلتر وتجهيز مسودة البريد الإلكتروني.');
    } catch (err: unknown) {
      setEmailModalError(err instanceof Error ? err.message : 'تعذر إتمام العملية.');
    } finally {
      setEmailSending(false);
    }
  };

  if (!isOwner) {
    return (
      <div className="bg-white rounded-2xl shadow-lg p-8 text-center max-w-lg mx-auto mt-10">
        <Wallet className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h1 className="text-2xl font-bold text-slate-900">صلاحية مقصورة على المستشار</h1>
        <p className="mt-2 text-sm text-slate-600">
          إدارة حسابات الموكلين والمصروفات متاحة فقط لحساب المستشار (مالك التطبيق).
        </p>
      </div>
    );
  }

  // ========================================================================
  // Detail View (/accounts/:accountId)
  // ========================================================================
  if (accountId) {
    const totals = activeAccount ? computeAccountTotals(activeAccount) : null;
    const currency = activeAccount?.currency || 'ج.م';

    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/accounts"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#003366] hover:text-[#ca8a04] transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى قائمة حسابات الموكلين</span>
          </Link>

          {activeAccount && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openVisibilityModal}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition shadow-sm ${
                  activeAccount.isVisibleToClient
                    ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
                title="التحكم في إظهار الحساب للموكل وما يظهر له"
              >
                {activeAccount.isVisibleToClient ? (
                  <>
                    <Eye className="w-4 h-4" />
                    <span>ظاهر للموكل (فلتر العرض)</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-4 h-4" />
                    <span>إظهار للموكل (فلتر)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => openExportFilter('pdf')}
                disabled={busyAction === 'pdf'}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-xs font-bold shadow-sm transition disabled:opacity-60"
                title="اختيار عناصر الكشف وتحويله إلى ملف PDF"
              >
                <FileDown className="w-4 h-4 text-[#ffab00]" />
                <span>{busyAction === 'pdf' ? 'جاري التحويل...' : 'PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => openExportFilter('print')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition"
                title="اختيار عناصر الكشف وطباعته"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>

              <button
                type="button"
                onClick={openEmailModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ca8a04] hover:bg-[#b47b03] text-[#001a33] text-xs font-bold shadow-sm transition"
                title="ربط بريد الموكل وإرسال PDF"
              >
                <Mail className="w-4 h-4" />
                <span>إرسال لبريد الموكل</span>
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="bg-red-50 border-r-4 border-red-500 rounded-l-xl p-4 text-sm font-bold text-red-800">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="bg-emerald-50 border-r-4 border-emerald-500 rounded-l-xl p-4 text-sm font-bold text-emerald-800">
            {successMsg}
          </div>
        )}

        {loading || !activeAccount || !totals ? (
          <div className="bg-white rounded-2xl shadow-md p-12 text-center text-sm text-slate-500">
            {loading ? 'جاري تحميل كشف الحساب...' : 'تعذر عرض بيانات هذا الحساب.'}
          </div>
        ) : (
          <>
            {/* Client Account Header Card */}
            <div className="bg-gradient-to-l from-[#003366] to-[#001a33] text-white rounded-2xl shadow-lg p-6 border border-[#ca8a04]/30">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl sm:text-3xl font-bold">{activeAccount.clientName}</h1>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        activeAccount.isVisibleToClient
                          ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/40'
                          : 'bg-white/10 text-slate-200 border border-white/20'
                      }`}
                    >
                      {activeAccount.isVisibleToClient ? 'ظاهر للموكل (قراءة فقط)' : 'خاص بك فقط'}
                    </span>
                  </div>
                  {activeAccount.caseTitle && (
                    <p className="text-sm text-[#ffab00] font-medium">{activeAccount.caseTitle}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200 pt-1">
                    <span dir="ltr" className="font-mono">
                      {activeAccount.clientEmail || 'لم يُربط بريد إلكتروني بعد'}
                    </span>
                    {activeAccount.phone && (
                      <span dir="ltr" className="font-mono">
                        {activeAccount.phone}
                      </span>
                    )}
                    {activeAccount.lastSentAt && (
                      <span className="text-emerald-300">
                        آخر تجهيز إرسال: {formatDateAr(activeAccount.lastSentAt)}
                      </span>
                    )}
                  </div>
                  {activeAccount.notes && (
                    <p className="text-xs text-slate-300 pt-1 max-w-2xl leading-relaxed">
                      ملاحظات: {activeAccount.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditAccountModal(activeAccount)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 transition"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل البيانات</span>
                  </button>

                  {confirmDeleteAccount ? (
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      disabled={busyAction === 'delete-account'}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition"
                    >
                      تأكيد الحذف
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold border border-red-400/30 transition"
                      title="حذف الحساب بالكامل"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* KPI Cards (Including صافي الأتعاب!) */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-blue-200">
                <p className="text-xs font-bold text-slate-500">إجمالي الأتعاب المتفق عليها</p>
                <p className="text-lg sm:text-xl font-bold text-[#003366] mt-1.5">
                  {formatMoney(totals.totalAgreedFees, currency)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-emerald-200">
                <p className="text-xs font-bold text-emerald-700">إجمالي ما دُفع</p>
                <p className="text-lg sm:text-xl font-bold text-emerald-700 mt-1.5">
                  {formatMoney(totals.totalPayments, currency)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-200">
                <p className="text-xs font-bold text-amber-700">المتبقي غير المسدد</p>
                <p className="text-lg sm:text-xl font-bold text-amber-700 mt-1.5">
                  {formatMoney(totals.remainingBalance, currency)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-red-200">
                <p className="text-xs font-bold text-red-700">إجمالي المصروفات</p>
                <p className="text-lg sm:text-xl font-bold text-red-700 mt-1.5">
                  {formatMoney(totals.totalExpenses, currency)}
                </p>
              </div>
              <div
                className={`rounded-2xl p-4 shadow-sm border col-span-2 md:col-span-1 ${
                  totals.netFees >= 0
                    ? 'bg-teal-50 border-teal-300'
                    : 'bg-rose-50 border-rose-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <p
                    className={`text-xs font-bold ${
                      totals.netFees >= 0 ? 'text-teal-800' : 'text-rose-800'
                    }`}
                  >
                    صافي الأتعاب
                  </p>
                  <TrendingUp
                    className={`w-4 h-4 shrink-0 ${
                      totals.netFees >= 0 ? 'text-teal-600' : 'text-rose-600'
                    }`}
                  />
                </div>
                <p
                  className={`text-lg sm:text-xl font-bold mt-1.5 ${
                    totals.netFees >= 0 ? 'text-teal-900' : 'text-rose-900'
                  }`}
                >
                  {formatMoney(totals.netFees, currency)}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">المدفوع − المصروفات</p>
              </div>
            </div>

            {/* Payments Section */}
            <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-emerald-900">أولاً: المدفوعات المسددة</h2>
                  <p className="text-xs text-emerald-700">المبالغ التي سددها الموكل بالتاريخ والحقول الإضافية</p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateEntry('payment')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة دفعة</span>
                </button>
              </div>

              {activeAccount.payments.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">لا توجد مدفوعات مسجلة حتى الآن.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-right">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">المبلغ</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">التاريخ</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">ملاحظة / تفاصيل إضافية</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600 w-32">تعديل / حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeAccount.payments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-sm font-bold text-emerald-700 whitespace-nowrap align-top">
                            {formatMoney(p.amount, currency)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap align-top">
                            {formatDateAr(p.date)}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-700">
                            <div>{p.note || '—'}</div>
                            {renderCustomFieldsBadges(p.customFields)}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditEntry('payment', p)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-700"
                                title="تعديل الدفعة"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteEntryId === p.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(p.id)}
                                  className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold"
                                >
                                  تأكيد
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEntryId(p.id)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-slate-600 hover:text-red-600"
                                  title="حذف الدفعة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Due Items Section */}
            <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 bg-amber-50 border-b border-amber-100 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-amber-900">ثانياً: المبالغ المتبقية / المستحقة بالتاريخ</h2>
                  <p className="text-xs text-amber-700">تتبع الأقساط أو المبالغ التي لم تُسدد بعد مع تاريخ استحقاقها</p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateEntry('due')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة مبلغ متبقي</span>
                </button>
              </div>

              {activeAccount.dueItems.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">لا توجد مبالغ متبقية مجدولة مسجلة.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-right">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">المبلغ المتبقي</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">التاريخ</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">البيان / تفاصيل إضافية</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600 w-32">تعديل / حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeAccount.dueItems.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-sm font-bold text-amber-700 whitespace-nowrap align-top">
                            {formatMoney(d.amount, currency)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap align-top">
                            {formatDateAr(d.date)}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-700">
                            <div>{d.note || '—'}</div>
                            {renderCustomFieldsBadges(d.customFields)}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditEntry('due', d)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-700"
                                title="تعديل البند"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteEntryId === d.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(d.id)}
                                  className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold"
                                >
                                  تأكيد
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEntryId(d.id)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-slate-600 hover:text-red-600"
                                  title="حذف البند"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Expenses Section */}
            <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-red-900">ثالثاً: المصروفات ووجه الصرف</h2>
                  <p className="text-xs text-red-700">كل مبلغ مصروف مع بيان وجه صرفه وتاريخه والحقول الإضافية</p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateEntry('expense')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة مصروف</span>
                </button>
              </div>

              {activeAccount.expenses.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">لا توجد مصروفات مسجلة حتى الآن.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-right">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">المبلغ المصروف</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">التاريخ</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600">وجه الصرف / تفاصيل إضافية</th>
                        <th className="px-4 py-3 text-xs font-bold text-slate-600 w-32">تعديل / حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeAccount.expenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-sm font-bold text-red-700 whitespace-nowrap align-top">
                            {formatMoney(exp.amount, currency)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap align-top">
                            {formatDateAr(exp.date)}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-700">
                            <div>{exp.purpose}</div>
                            {renderCustomFieldsBadges(exp.customFields)}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditEntry('expense', exp)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-700"
                                title="تعديل المصروف"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteEntryId === exp.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(exp.id)}
                                  className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold"
                                >
                                  تأكيد
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEntryId(exp.id)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-slate-600 hover:text-red-600"
                                  title="حذف المصروف"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* Entry Add/Edit Modal with Dynamic Custom Fields */}
        {entryModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !entrySaving && setEntryModal(null)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#003366] px-5 py-4 flex items-center justify-between text-white">
                <h3 className="text-base font-bold">
                  {entryModal.mode === 'create' ? 'إضافة ' : 'تعديل '}
                  {entryModal.type === 'payment'
                    ? 'دفعة مسددة'
                    : entryModal.type === 'due'
                    ? 'مبلغ متبقي / مستحق'
                    : 'مصروف ووجه صرف'}
                </h3>
                <button
                  type="button"
                  onClick={() => !entrySaving && setEntryModal(null)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveEntry} className="p-5 space-y-4 overflow-y-auto">
                {entryError && (
                  <div className="bg-red-50 border-r-4 border-red-500 p-3 rounded-l-lg text-xs font-bold text-red-700">
                    {entryError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      المبلغ ({currency}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={entryModal.amount}
                      onChange={(e) => setEntryModal({ ...entryModal, amount: e.target.value })}
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ *</label>
                    <input
                      type="date"
                      required
                      value={entryModal.date}
                      onChange={(e) => setEntryModal({ ...entryModal, date: e.target.value })}
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {entryModal.type === 'expense'
                      ? 'وجه الصرف (صُرف في إيه) *'
                      : entryModal.type === 'payment'
                      ? 'ملاحظة / طريقة السداد'
                      : 'بيان المبلغ المتبقي'}
                  </label>
                  <textarea
                    rows={2}
                    required={entryModal.type === 'expense'}
                    maxLength={entryModal.type === 'expense' ? 240 : 200}
                    value={entryModal.text}
                    onChange={(e) => setEntryModal({ ...entryModal, text: e.target.value })}
                    placeholder={
                      entryModal.type === 'expense'
                        ? 'مثال: رسوم رفع الدعوى / انتقالات / إعلانات قضائية'
                        : 'تفاصيل إضافية...'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                  />
                </div>

                {/* Dynamic Custom Fields Section */}
                <div className="border-t border-slate-200 pt-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#003366]">حقول إضافية داخل البند</span>
                    <button
                      type="button"
                      onClick={addCustomFieldRow}
                      disabled={entryModal.customFields.length >= 20}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#ca8a04]/15 hover:bg-[#ca8a04]/25 text-[#926200] text-xs font-bold border border-[#ca8a04]/40 transition disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة حقل جديد</span>
                    </button>
                  </div>

                  {entryModal.customFields.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      يمكنك إضافة أي حقل مخصص مثل: رقم الإيصال، اسم المستلم، طريقة الدفع، أو رقم المحضر.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {entryModal.customFields.map((field) => (
                        <div key={field.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={60}
                            value={field.label}
                            onChange={(e) => updateCustomFieldRow(field.id, 'label', e.target.value)}
                            placeholder="اسم الحقل (مثال: رقم الإيصال)"
                            className="w-2/5 px-2.5 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#003366]/30"
                          />
                          <input
                            type="text"
                            maxLength={200}
                            value={field.value}
                            onChange={(e) => updateCustomFieldRow(field.id, 'value', e.target.value)}
                            placeholder="القيمة / التفاصيل"
                            className="flex-1 px-2.5 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#003366]/30"
                          />
                          <button
                            type="button"
                            onClick={() => removeCustomFieldRow(field.id)}
                            aria-label="حذف الحقل"
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => !entrySaving && setEntryModal(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={entrySaving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-xs font-bold shadow-sm disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{entrySaving ? 'جاري الحفظ...' : 'حفظ'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PDF / Print Filter Modal */}
        {exportFilterMode && activeAccount && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => busyAction !== 'pdf' && setExportFilterMode(null)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#003366] px-5 py-4 flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-[#ffab00]" />
                  <h3 className="text-base font-bold">
                    {exportFilterMode === 'pdf'
                      ? 'فلتر محتويات ملف PDF'
                      : 'فلتر محتويات الطباعة'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => busyAction !== 'pdf' && setExportFilterMode(null)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 space-y-4 overflow-y-auto">
                <p className="text-xs text-slate-600 leading-relaxed">
                  اختر العناصر التي تريد إظهارها فقط. أي عنصر غير محدد (مثل <strong>صافي الأتعاب</strong>) سيتم إخفاؤه تماماً من الملف.
                </p>
                <DisplayOptionsChecklist
                  options={exportFilterOpts}
                  onChange={setExportFilterOpts}
                />
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => busyAction !== 'pdf' && setExportFilterMode(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmExport}
                    disabled={busyAction === 'pdf'}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-xs font-bold disabled:opacity-60"
                  >
                    {exportFilterMode === 'pdf' ? (
                      <>
                        <FileDown className="w-4 h-4 text-[#ffab00]" />
                        <span>{busyAction === 'pdf' ? 'جاري التحميل...' : 'إنشاء وتحميل PDF'}</span>
                      </>
                    ) : (
                      <>
                        <Printer className="w-4 h-4" />
                        <span>طباعة الآن</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Client Visibility Filter Modal */}
        {visibilityModalOpen && activeAccount && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !visibilitySaving && setVisibilityModalOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#003366] px-5 py-4 flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <Eye className="w-5 h-5 text-[#ffab00]" />
                  <h3 className="text-base font-bold">إعدادات إظهار الحساب للموكل</h3>
                </div>
                <button
                  type="button"
                  onClick={() => !visibilitySaving && setVisibilityModalOpen(false)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveVisibility} className="p-5 space-y-4 overflow-y-auto">
                {visibilityError && (
                  <div className="bg-red-50 border-r-4 border-red-500 p-3 rounded-l-lg text-xs font-bold text-red-700">
                    {visibilityError}
                  </div>
                )}

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-300 cursor-pointer">
                  <div>
                    <p className="text-sm font-bold text-[#003366]">إظهار الحساب للموكل داخل التطبيق</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      للقراءة فقط مع علامة مائية وحماية من النسخ والطباعة
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={visibilityEnabled}
                    onChange={(e) => setVisibilityEnabled(e.target.checked)}
                    className="w-5 h-5 accent-emerald-600 shrink-0"
                  />
                </label>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">
                    اختر ما تريد إظهاره للموكل (يتم حجب غير المحدد من الخادم تماماً):
                  </p>
                  <DisplayOptionsChecklist
                    options={visibilityOpts}
                    onChange={setVisibilityOpts}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => !visibilitySaving && setVisibilityModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={visibilitySaving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{visibilitySaving ? 'جاري الحفظ...' : 'حفظ إعدادات الظهور'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Email & Send PDF Modal (with filter!) */}
        {emailModalOpen && activeAccount && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !emailSending && setEmailModalOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#003366] px-5 py-4 flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <Mail className="w-5 h-5 text-[#ffab00]" />
                  <h3 className="text-base font-bold">ربط بريد الموكل وإرسال PDF</h3>
                </div>
                <button
                  type="button"
                  onClick={() => !emailSending && setEmailModalOpen(false)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleLinkAndSendEmail} className="p-5 space-y-4 overflow-y-auto">
                {emailModalError && (
                  <div className="bg-red-50 border-r-4 border-red-500 p-3 rounded-l-lg text-xs font-bold text-red-700">
                    {emailModalError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    البريد الإلكتروني للموكل (Gmail) *
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={emailTarget}
                    onChange={(e) => setEmailTarget(e.target.value)}
                    placeholder="client@gmail.com"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-mono text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">فلتر ما يظهر داخل الـ PDF والرسالة:</p>
                  <DisplayOptionsChecklist
                    options={emailFilterOpts}
                    onChange={setEmailFilterOpts}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleCopyEmailSummary}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#003366] text-xs font-bold transition"
                >
                  {copiedSummary ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedSummary ? 'تم نسخ ملخص الحساب' : 'نسخ نص ملخص الحساب'}</span>
                </button>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => !emailSending && setEmailModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={emailSending}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#ca8a04] hover:bg-[#b47b03] text-[#001a33] text-xs font-bold shadow-sm disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    <span>{emailSending ? 'جاري التجهيز...' : 'تحميل PDF وفتح البريد'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Account Metadata Modal */}
        {accountModalOpen === 'edit' && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !formSaving && setAccountModalOpen(null)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#003366] px-5 py-4 flex items-center justify-between text-white">
                <h3 className="text-base font-bold">تعديل بيانات حساب الموكل</h3>
                <button
                  type="button"
                  onClick={() => !formSaving && setAccountModalOpen(null)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveAccount} className="p-5 space-y-3.5 overflow-y-auto">
                {formError && (
                  <div className="bg-red-50 border-r-4 border-red-500 p-3 rounded-l-lg text-xs font-bold text-red-700">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم الموكل *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={formClientName}
                    onChange={(e) => setFormClientName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">بريد الموكل (Gmail)</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={formClientEmail}
                      onChange={(e) => setFormClientEmail(e.target.value)}
                      placeholder="client@gmail.com"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono text-left"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">موضوع القضية / الملف</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={formCaseTitle}
                    onChange={(e) => setFormCaseTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">إجمالي الأتعاب المتفق عليها</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formAgreedFees}
                      onChange={(e) => setFormAgreedFees(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">العملة</label>
                    <select
                      value={formCurrency}
                      onChange={(e) => setFormCurrency(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات عامة</label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => !formSaving && setAccountModalOpen(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={formSaving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#003366] text-white text-xs font-bold disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{formSaving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ========================================================================
  // Accounts List View (/accounts)
  // ========================================================================
  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
            <Wallet className="w-7 h-7 text-[#003366]" />
            <span>حسابات الموكلين</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            قسم سري خاص بك فقط لإدارة الأتعاب والمدفوعات والمتبقي والمصروفات وصافي الأتعاب لكل موكل.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadList}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#003366] hover:bg-slate-50 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={openCreateAccountModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-sm font-bold shadow-md transition"
          >
            <Plus className="w-4 h-4 text-[#ffab00]" />
            <span>إضافة حساب موكل</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border-r-4 border-red-500 rounded-l-xl p-4 text-sm font-bold text-red-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border-r-4 border-emerald-500 rounded-l-xl p-4 text-sm font-bold text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* Overall Summary KPIs (Including إجمالي صافي الأتعاب) */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-blue-200">
            <p className="text-xs font-bold text-slate-500">إجمالي الأتعاب</p>
            <p className="text-lg sm:text-xl font-bold text-[#003366] mt-1">
              {formatMoney(summary.totalAgreedFees, '')}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">{summary.totalAccounts} حساب موكل</p>
          </div>
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-emerald-200">
            <p className="text-xs font-bold text-emerald-700">إجمالي المحصّل</p>
            <p className="text-lg sm:text-xl font-bold text-emerald-700 mt-1">
              {formatMoney(summary.totalPayments, '')}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-200">
            <p className="text-xs font-bold text-amber-700">إجمالي المتبقي</p>
            <p className="text-lg sm:text-xl font-bold text-amber-700 mt-1">
              {formatMoney(summary.totalRemaining, '')}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-red-200">
            <p className="text-xs font-bold text-red-700">إجمالي المصروفات</p>
            <p className="text-lg sm:text-xl font-bold text-red-700 mt-1">
              {formatMoney(summary.totalExpenses, '')}
            </p>
          </div>
          <div
            className={`rounded-2xl p-4 shadow-sm border col-span-2 md:col-span-1 ${
              summary.totalNetFees >= 0
                ? 'bg-teal-50 border-teal-300'
                : 'bg-rose-50 border-rose-300'
            }`}
          >
            <p
              className={`text-xs font-bold ${
                summary.totalNetFees >= 0 ? 'text-teal-800' : 'text-rose-800'
              }`}
            >
              إجمالي صافي الأتعاب
            </p>
            <p
              className={`text-lg sm:text-xl font-bold mt-1 ${
                summary.totalNetFees >= 0 ? 'text-teal-900' : 'text-rose-900'
              }`}
            >
              {formatMoney(summary.totalNetFees, '')}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">المدفوع − المصروفات</p>
          </div>
        </div>
      )}

      {/* Search & Accounts Grid */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <div className="relative max-w-md">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الموكل أو البريد أو القضية..."
              className="w-full pr-9 pl-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">جاري تحميل حسابات الموكلين...</div>
        ) : filteredAccounts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Receipt className="w-12 h-12 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-600">
              {accounts.length === 0
                ? 'لا توجد حسابات موكلين بعد. اضغط على "إضافة حساب موكل" لبدء تسجيل الأتعاب والمدفوعات والمصروفات.'
                : 'لا توجد نتائج مطابقة للبحث.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-5">
            {filteredAccounts.map((acc) => {
              const totals = computeAccountTotals(acc);
              return (
                <Link
                  key={acc.id}
                  to={`/accounts/${acc.id}`}
                  className="group bg-slate-50 hover:bg-white rounded-2xl border border-slate-200 hover:border-[#ca8a04] p-5 shadow-sm hover:shadow-md transition-all flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[#003366] group-hover:text-[#004d99] truncate">
                        {acc.clientName}
                      </h3>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {acc.caseTitle || acc.clientEmail || 'بدون وصف'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        acc.isVisibleToClient
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {acc.isVisibleToClient ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      {acc.isVisibleToClient ? 'ظاهر للموكل' : 'مخفي'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-center">
                    <div className="bg-emerald-50/80 rounded-lg p-2">
                      <p className="text-[10px] font-bold text-emerald-700">المدفوع</p>
                      <p className="text-xs font-bold text-emerald-800 mt-0.5">
                        {formatMoney(totals.totalPayments, acc.currency)}
                      </p>
                    </div>
                    <div className="bg-amber-50/80 rounded-lg p-2">
                      <p className="text-[10px] font-bold text-amber-700">المتبقي</p>
                      <p className="text-xs font-bold text-amber-800 mt-0.5">
                        {formatMoney(totals.remainingBalance, acc.currency)}
                      </p>
                    </div>
                    <div className="bg-red-50/80 rounded-lg p-2">
                      <p className="text-[10px] font-bold text-red-700">المصروفات</p>
                      <p className="text-xs font-bold text-red-800 mt-0.5">
                        {formatMoney(totals.totalExpenses, acc.currency)}
                      </p>
                    </div>
                    <div
                      className={`rounded-lg p-2 ${
                        totals.netFees >= 0 ? 'bg-teal-50/90' : 'bg-rose-50/90'
                      }`}
                    >
                      <p
                        className={`text-[10px] font-bold ${
                          totals.netFees >= 0 ? 'text-teal-700' : 'text-rose-700'
                        }`}
                      >
                        صافي الأتعاب
                      </p>
                      <p
                        className={`text-xs font-bold mt-0.5 ${
                          totals.netFees >= 0 ? 'text-teal-900' : 'text-rose-900'
                        }`}
                      >
                        {formatMoney(totals.netFees, acc.currency)}
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Client Account Modal */}
      {accountModalOpen === 'create' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !formSaving && setAccountModalOpen(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#003366] px-5 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#ffab00]" />
                <h3 className="text-base font-bold">إضافة حساب موكل جديد</h3>
              </div>
              <button
                type="button"
                onClick={() => !formSaving && setAccountModalOpen(null)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="p-5 space-y-3.5 overflow-y-auto">
              {formError && (
                <div className="bg-red-50 border-r-4 border-red-500 p-3 rounded-l-lg text-xs font-bold text-red-700">
                  {formError}
                </div>
              )}

              {clientsList.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    اختيار سريع من العملاء المسجلين (اختياري)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const picked = clientsList.find((c) => c.id === e.target.value);
                      if (picked) {
                        setFormClientName(picked.name);
                        if (picked.phoneNumber) setFormPhone(picked.phoneNumber);
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-slate-50"
                  >
                    <option value="">— اختر عميلاً أو اكتب اسماً جديداً بالأسفل —</option>
                    {clientsList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم الموكل *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={formClientName}
                  onChange={(e) => setFormClientName(e.target.value)}
                  placeholder="الاسم الكامل للموكل"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    بريد الموكل (Gmail)
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={formClientEmail}
                    onChange={(e) => setFormClientEmail(e.target.value)}
                    placeholder="client@gmail.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono text-left"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono text-left"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  موضوع القضية / الملف
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={formCaseTitle}
                  onChange={(e) => setFormCaseTitle(e.target.value)}
                  placeholder="مثال: دعوى تجارية رقم..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    إجمالي الأتعاب المتفق عليها
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formAgreedFees}
                    onChange={(e) => setFormAgreedFees(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">العملة</label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات عامة</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                يكون الحساب <strong>مخفياً عن الموكل تلقائياً</strong> عند الإنشاء، ويمكنك اختيار العناصر التي تظهر له قبل التفعيل.
              </p>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => !formSaving && setAccountModalOpen(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-xs font-bold disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>{formSaving ? 'جاري الإنشاء...' : 'إنشاء الحساب'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountsPage;
