import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FolderArchive,
  KeyRound,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import { api } from '../services/api';
import {
  getProfile,
  getSessionToken,
  isValidGmail,
  updateOwnerProfile,
} from '../services/inviteCodes';
import { Case, ProfileData, Task, UserRole } from '../types';

const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'المستشار (مالك التطبيق)',
  [UserRole.PARTNER]: 'شريك',
  [UserRole.SECRETARY]: 'سكرتير',
  [UserRole.CLIENT]: 'موكل',
};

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

const ProfilePage: React.FC = () => {
  const { user, isOwner, applyUpdatedSession } = useAuth();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Code reveal & copy state
  const [showCode, setShowCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Owner edit form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showNewPasscode, setShowNewPasscode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Activity stats state
  const [activeCases, setActiveCases] = useState<Case[]>([]);
  const [archivedCases, setArchivedCases] = useState<Case[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  const hasServerSession = Boolean(getSessionToken());

  const loadProfileData = useCallback(async () => {
    if (!user) return;
    setLoadingProfile(true);
    setProfileError(null);

    if (!hasServerSession) {
      // Firebase Google-only owner session fallback (read-only notice for server edits)
      const fallback: ProfileData = {
        id: user.id,
        email: user.email,
        name: user.name,
        firstName: user.firstName || user.name.split(' ')[0] || 'المستشار',
        lastName: user.lastName || user.name.split(' ').slice(1).join(' ') || '',
        role: user.role,
        isOwner,
        canEdit: false,
        accessCode: null,
        passcodeConfigured: true,
        envPasscodeConfigured: false,
      };
      setProfile(fallback);
      setFirstName(fallback.firstName);
      setLastName(fallback.lastName);
      setEmail(fallback.email);
      setLoadingProfile(false);
      return;
    }

    try {
      const data = await getProfile();
      setProfile(data);
      setFirstName(data.firstName || '');
      setLastName(data.lastName || '');
      setEmail(data.email || '');
    } catch (err: unknown) {
      setProfileError(err instanceof Error ? err.message : 'تعذر تحميل بيانات الملف الشخصي.');
    } finally {
      setLoadingProfile(false);
    }
  }, [user, isOwner, hasServerSession]);

  const loadActivityData = useCallback(async () => {
    if (!user) return;
    setLoadingActivity(true);
    try {
      const [active, archived, userTasks] = await Promise.all([
        api.getCases(user, false),
        api.getCases(user, true),
        user.role === UserRole.CLIENT ? Promise.resolve([] as Task[]) : api.getTasks(user),
      ]);
      setActiveCases(active);
      setArchivedCases(archived);
      setTasks(userTasks);
    } catch {
      setActiveCases([]);
      setArchivedCases([]);
      setTasks([]);
    } finally {
      setLoadingActivity(false);
    }
  }, [user]);

  useEffect(() => {
    loadProfileData();
    loadActivityData();
  }, [loadProfileData, loadActivityData]);

  const handleCopyCode = async () => {
    if (!profile?.accessCode) return;
    try {
      await navigator.clipboard.writeText(profile.accessCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleSaveOwnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = newPasscode.trim();
    const cleanConfirm = confirmPasscode.trim();

    if (cleanFirst.length < 2) {
      setSaveMessage({ type: 'error', text: 'يرجى إدخال الاسم الأول (حرفين على الأقل).' });
      return;
    }
    if (!isValidGmail(cleanEmail)) {
      setSaveMessage({ type: 'error', text: 'يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.' });
      return;
    }
    if (cleanPass.length > 0) {
      if (cleanPass.length < 4 || cleanPass.length > 64) {
        setSaveMessage({ type: 'error', text: 'يجب أن يكون كود الدخول بين 4 و64 حرفاً أو رقماً.' });
        return;
      }
      if (cleanPass !== cleanConfirm) {
        setSaveMessage({ type: 'error', text: 'تأكيد كود الدخول غير مطابق.' });
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await updateOwnerProfile({
        firstName: cleanFirst,
        lastName: cleanLast,
        email: cleanEmail,
        newPasscode: cleanPass || undefined,
      });
      setProfile(updated.profile);
      setFirstName(updated.profile.firstName);
      setLastName(updated.profile.lastName);
      setEmail(updated.profile.email);
      setNewPasscode('');
      setConfirmPasscode('');
      applyUpdatedSession(updated.token, updated.user);
      setSaveMessage({
        type: 'success',
        text: 'تم تحديث بياناتك الشخصية بنجاح.',
      });
    } catch (err: unknown) {
      setSaveMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر حفظ التعديلات.',
      });
    } finally {
      setSaving(false);
    }
  };

  const taskStats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.isDone).length;
    const pending = total - completed;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, rate };
  }, [tasks]);

  const totalCases = activeCases.length + archivedCases.length;

  if (!user) return null;

  const isClient = user.role === UserRole.CLIENT;
  const canOwnerEdit = Boolean(profile?.isOwner && profile?.canEdit && hasServerSession);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-l from-[#003366] to-[#001a33] rounded-2xl shadow-lg p-6 sm:p-8 text-white border border-[#ca8a04]/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-4 border-[#ca8a04]/70 shadow-lg shrink-0"
            />
            <div className="text-right min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold truncate">
                  {profile?.name || user.name}
                </h1>
                <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-bold bg-[#ca8a04] text-[#001a33]">
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              </div>
              <p dir="ltr" className="text-sm font-mono text-slate-200 mt-1 text-right truncate">
                {profile?.email || user.email}
              </p>
              {isOwner && (
                <p className="text-xs text-[#ffab00] mt-1 font-medium">
                  مرحباً بعودتك يا مستشار — يمكنك تعديل بياناتك الشخصية وبيانات الأعضاء في أي وقت.
                </p>
              )}
            </div>
          </div>

          <div className="shrink-0">
            {canOwnerEdit ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                <span>صلاحية تعديل كاملة</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-slate-200 text-xs font-bold">
                <Lock className="w-4 h-4 text-[#ffab00]" />
                <span>للقراءة فقط</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {profileError && (
        <div className="bg-red-50 border-r-4 border-red-500 rounded-l-xl p-4 shadow-sm">
          <p className="text-sm font-bold text-red-800">{profileError}</p>
        </div>
      )}

      {/* Personal Information Card */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 border-b border-slate-200 px-5 sm:px-6 py-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#003366] flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#ca8a04]" />
            <span>البيانات الشخصية وبيانات الدخول</span>
          </h2>
          {!isOwner && (
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              <span>محمية من التعديل</span>
            </span>
          )}
        </div>

        <div className="p-5 sm:p-6">
          {loadingProfile ? (
            <div className="py-8 text-center text-sm text-slate-500">جاري تحميل البيانات الشخصية...</div>
          ) : canOwnerEdit ? (
            <form onSubmit={handleSaveOwnerProfile} className="space-y-5">
              {saveMessage && (
                <div
                  className={`rounded-xl p-3.5 border-r-4 text-sm font-bold ${
                    saveMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : 'bg-red-50 border-red-500 text-red-800'
                  }`}
                >
                  {saveMessage.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="owner-first-name" className="block text-xs font-bold text-slate-700 mb-1.5">
                    الاسم الأول / اللقب
                  </label>
                  <div className="relative">
                    <input
                      id="owner-first-name"
                      type="text"
                      required
                      maxLength={80}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full pr-9 pl-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                    />
                    <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label htmlFor="owner-last-name" className="block text-xs font-bold text-slate-700 mb-1.5">
                    الاسم الثاني (اختياري)
                  </label>
                  <div className="relative">
                    <input
                      id="owner-last-name"
                      type="text"
                      maxLength={80}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full pr-9 pl-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                    />
                    <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="owner-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                  البريد الإلكتروني للدخول (Gmail)
                </label>
                <div className="relative">
                  <input
                    id="owner-email"
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm font-mono text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-[#003366] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#ca8a04]" />
                    <span>كود دخول المستشار</span>
                  </h3>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    محفوظ ومشفر على الخادم
                  </span>
                </div>

                {profile?.envPasscodeConfigured ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
                    كود الدخول مضبوط حالياً عبر متغير البيئة <code dir="ltr" className="font-mono font-bold">OWNER_ACCESS_CODE</code>. لتغييره، يرجى تحديث القيمة في إعدادات الخادم.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="owner-new-code" className="block text-xs font-bold text-slate-700 mb-1.5">
                        كود دخول جديد (اتركه فارغاً للإبقاء على الحالي)
                      </label>
                      <div className="relative">
                        <input
                          id="owner-new-code"
                          type={showNewPasscode ? 'text' : 'password'}
                          dir="ltr"
                          minLength={4}
                          maxLength={64}
                          value={newPasscode}
                          onChange={(e) => setNewPasscode(e.target.value)}
                          placeholder="••••••"
                          className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm font-mono text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                        />
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <button
                          type="button"
                          onClick={() => setShowNewPasscode((prev) => !prev)}
                          aria-label={showNewPasscode ? 'إخفاء الكود' : 'إظهار الكود'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#003366]"
                        >
                          {showNewPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="owner-confirm-code" className="block text-xs font-bold text-slate-700 mb-1.5">
                        تأكيد الكود الجديد
                      </label>
                      <div className="relative">
                        <input
                          id="owner-confirm-code"
                          type={showNewPasscode ? 'text' : 'password'}
                          dir="ltr"
                          minLength={4}
                          maxLength={64}
                          value={confirmPasscode}
                          onChange={(e) => setConfirmPasscode(e.target.value)}
                          placeholder="أعد إدخال الكود الجديد"
                          className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm font-mono text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366]"
                        />
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Link
                  to="/invite-codes"
                  className="text-xs font-bold text-[#003366] hover:text-[#ca8a04] hover:underline"
                >
                  لتعديل بيانات أو أكواد الأعضاء، انتقل إلى إدارة أكواد الدخول &larr;
                </Link>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-sm font-bold shadow-md transition disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {isOwner && !hasServerSession && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 font-medium leading-relaxed">
                  أنت مسجل حالياً عبر حساب جوجل فقط. لتفعيل تعديل بياناتك الشخصية وكود الدخول مباشرة من هذه الصفحة، يرجى تسجيل الخروج ثم الدخول بالبريد الإلكتروني وكود الدخول.
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-slate-500 mb-1">الاسم الأول</p>
                  <p className="text-sm font-bold text-slate-900">
                    {profile?.firstName || user.firstName || user.name.split(' ')[0] || '—'}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-slate-500 mb-1">الاسم الثاني</p>
                  <p className="text-sm font-bold text-slate-900">
                    {profile?.lastName || user.lastName || '—'}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-slate-500 mb-1">البريد الإلكتروني الذي دخلت به</p>
                  <p dir="ltr" className="text-sm font-mono font-bold text-[#003366] text-right select-all">
                    {profile?.email || user.email}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-slate-500 mb-1">كود الدخول</p>
                  {profile?.accessCode ? (
                    <div className="flex items-center justify-between gap-2" dir="ltr">
                      <code className="text-sm font-mono font-bold text-[#003366] tracking-wider select-all">
                        {showCode ? profile.accessCode : 'HL-••••-••••-••••'}
                      </code>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowCode((prev) => !prev)}
                          aria-label={showCode ? 'إخفاء الكود' : 'إظهار الكود'}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#003366]"
                        >
                          {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          aria-label="نسخ الكود"
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#003366]"
                        >
                          {copiedCode ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs font-bold text-slate-500">محفوظ ومشفر (دخول المستشار)</p>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-slate-500 mb-1">الصفة / الدور</p>
                  <p className="text-sm font-bold text-slate-900">
                    {ROLE_LABELS[user.role] || user.role}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-slate-500 mb-1">تاريخ تفعيل الحساب</p>
                  <p className="text-sm font-bold text-slate-900">
                    {formatDate(profile?.usedAt || profile?.createdAt)}
                  </p>
                </div>
              </div>

              {!isOwner && (
                <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 leading-relaxed">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    البيانات الشخصية للعرض فقط ولا يمكن تعديلها من حسابك. في حال رغبتك في تعديل الاسم أو البريد الإلكتروني أو كود الدخول، يرجى التواصل مع <strong>المستشار</strong> (مالك التطبيق).
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Activity Summary Section */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 border-b border-slate-200 px-5 sm:px-6 py-4">
          <h2 className="text-lg font-bold text-[#003366] flex items-center gap-2">
            {isClient ? (
              <>
                <Briefcase className="w-5 h-5 text-[#ca8a04]" />
                <span>ملخص قضاياي على التطبيق</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5 text-[#ca8a04]" />
                <span>ملخص الإنجازات والمهام على التطبيق</span>
              </>
            )}
          </h2>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {loadingActivity ? (
            <div className="py-6 text-center text-sm text-slate-500">جاري تحميل ملخص النشاط...</div>
          ) : isClient ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl p-4 bg-[#003366]/5 border border-[#003366]/15">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">إجمالي القضايا</span>
                    <Briefcase className="w-4 h-4 text-[#003366]" />
                  </div>
                  <p className="text-3xl font-bold text-[#003366] mt-2">{totalCases}</p>
                </div>

                <div className="rounded-xl p-4 bg-emerald-50 border border-emerald-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-700">قضايا جارية</span>
                    <Clock className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-3xl font-bold text-emerald-700 mt-2">{activeCases.length}</p>
                </div>

                <div className="rounded-xl p-4 bg-slate-100 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">قضايا مؤرشفة</span>
                    <FolderArchive className="w-4 h-4 text-slate-500" />
                  </div>
                  <p className="text-3xl font-bold text-slate-700 mt-2">{archivedCases.length}</p>
                </div>
              </div>

              {activeCases.length > 0 || archivedCases.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-700">قضاياك المسجلة</h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {[...activeCases, ...archivedCases].slice(0, 6).map((c) => (
                      <Link
                        key={c.id}
                        to={`/cases/${c.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#003366] truncate">
                            قضية رقم: {c.caseNumber}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{c.courtName}</p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                            c.isArchived
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {c.isArchived ? 'مؤرشفة' : 'جارية'}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500 text-center py-4">
                  لا توجد قضايا مرتبطة بحسابك حالياً.
                </p>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl p-4 bg-emerald-50 border border-emerald-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-700">المهام المنجزة</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-3xl font-bold text-emerald-700 mt-2">{taskStats.completed}</p>
                </div>

                <div className="rounded-xl p-4 bg-amber-50 border border-amber-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-700">المهام المعلقة</span>
                    <Clock className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-3xl font-bold text-amber-700 mt-2">{taskStats.pending}</p>
                </div>

                <div className="rounded-xl p-4 bg-[#003366]/5 border border-[#003366]/15">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">إجمالي المهام</span>
                    <ShieldCheck className="w-4 h-4 text-[#003366]" />
                  </div>
                  <p className="text-3xl font-bold text-[#003366] mt-2">{taskStats.total}</p>
                </div>

                <div className="rounded-xl p-4 bg-slate-100 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">إجمالي القضايا</span>
                    <Briefcase className="w-4 h-4 text-slate-600" />
                  </div>
                  <p className="text-3xl font-bold text-slate-800 mt-2">{totalCases}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {activeCases.length} جارية • {archivedCases.length} مؤرشفة
                  </p>
                </div>
              </div>

              {/* Completion Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>نسبة إنجاز المهام</span>
                  <span className="text-[#003366]">{taskStats.rate}%</span>
                </div>
                <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-[#003366] to-[#ca8a04] rounded-full transition-all duration-500"
                    style={{ width: `${taskStats.rate}%` }}
                  />
                </div>
              </div>

              {tasks.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-700">أحدث المهام</h3>
                    <Link to="/tasks" className="text-xs font-bold text-[#003366] hover:underline">
                      عرض كل المهام
                    </Link>
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {tasks.slice(0, 6).map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-bold truncate ${
                              t.isDone ? 'text-slate-400 line-through' : 'text-slate-800'
                            }`}
                          >
                            {t.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            الموعد: {formatDate(t.deadline)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                            t.isDone
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {t.isDone ? 'منجزة' : 'معلقة'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
