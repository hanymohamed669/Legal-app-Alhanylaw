import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  FolderArchive,
  KeyRound,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import { api } from '../services/api';
import {
  formatMoney,
  getMySharedAccounts,
  listOwnerAccounts,
} from '../services/accounts';
import { getSessionToken, listInviteCodes } from '../services/inviteCodes';
import {
  AccountsSummary,
  Case,
  Document,
  Session,
  Task,
  UserRole,
} from '../types';
import {
  DocumentIcon,
  ExternalLinkIcon,
  SessionIcon,
  TaskIcon,
} from '../components/icons';

const DashboardCard: React.FC<{
  title: string;
  icon: React.ReactElement;
  children: React.ReactNode;
  showViewAll?: boolean;
  linkTo?: string;
}> = ({ title, icon, children, showViewAll = true, linkTo = '/' }) => (
  <div className="bg-surface rounded-xl shadow p-6 flex flex-col border border-slate-100">
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center">
        <h3 className="text-lg font-semibold text-on-surface mr-3">{title}</h3>
        {icon}
      </div>
      {showViewAll && (
        <Link to={linkTo} className="text-sm text-primary hover:underline">
          عرض الكل
        </Link>
      )}
    </div>
    <div className="flex-grow space-y-3">{children}</div>
  </div>
);

const LoadingSkeleton = () => (
  <div className="bg-surface rounded-xl shadow p-6">
    <div className="h-6 bg-gray-200 rounded w-1/3 mb-4 animate-pulse" />
    <div className="space-y-3">
      <div className="h-4 bg-gray-200 rounded w-full animate-pulse" />
      <div className="h-4 bg-gray-200 rounded w-5/6 animate-pulse" />
      <div className="h-4 bg-gray-200 rounded w-full animate-pulse" />
    </div>
  </div>
);

const StatTile: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactElement;
  accentClass: string;
  to?: string;
}> = ({ label, value, sub, icon, accentClass, to }) => {
  const content = (
    <div
      className={`bg-white rounded-2xl p-4 sm:p-5 shadow-sm border transition-all h-full flex flex-col justify-between ${accentClass} ${
        to ? 'hover:shadow-md hover:-translate-y-0.5' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-600">{label}</span>
        {icon}
      </div>
      <div className="mt-2.5">
        <p className="text-2xl sm:text-3xl font-bold text-[#003366]">{value}</p>
        {sub && <p className="text-[11px] text-slate-500 mt-1">{sub}</p>}
      </div>
    </div>
  );

  return to ? <Link to={to}>{content}</Link> : content;
};

const DashboardPage: React.FC = () => {
  const { user, isOwner } = useAuth();
  const [data, setData] = useState<{
    upcomingSessions: Session[];
    pendingTasks: Task[];
    recentDocuments: Document[];
  } | null>(null);

  const [activeCases, setActiveCases] = useState<Case[]>([]);
  const [archivedCases, setArchivedCases] = useState<Case[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [allSessions, setAllSessions] = useState<Session[]>([]);
  const [clientsCount, setClientsCount] = useState<number>(0);
  const [inviteCount, setInviteCount] = useState<number | null>(null);
  const [accountsSummary, setAccountsSummary] = useState<AccountsSummary | null>(null);
  const [sharedAccountCount, setSharedAccountCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;
      try {
        setLoading(true);
        const isClient = user.role === UserRole.CLIENT;

        const [dashboardData, active, archived, sessions, tasks, clients] =
          await Promise.all([
            api.getDashboardData(user),
            api.getCases(user, false),
            api.getCases(user, true),
            api.getSessions(user),
            isClient ? Promise.resolve([] as Task[]) : api.getTasks(user),
            isClient ? Promise.resolve([]) : api.getClients(),
          ]);

        setData(dashboardData);
        setActiveCases(active);
        setArchivedCases(archived);
        setAllSessions(sessions);
        setAllTasks(tasks);
        setClientsCount(clients.length);

        const hasToken = Boolean(getSessionToken());
        if (isOwner && hasToken) {
          const [invites, accRes] = await Promise.all([
            listInviteCodes().catch(() => []),
            listOwnerAccounts().catch(() => null),
          ]);
          setInviteCount(invites.length);
          setAccountsSummary(accRes?.summary || null);
        } else if (!isOwner && hasToken) {
          const shared = await getMySharedAccounts().catch(() => []);
          setSharedAccountCount(shared.length);
        }
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user, isOwner]);

  const taskStats = useMemo(() => {
    const total = allTasks.length;
    const completed = allTasks.filter((t) => t.isDone).length;
    const pending = total - completed;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, rate };
  }, [allTasks]);

  const upcomingSessionsCount = useMemo(
    () => allSessions.filter((s) => new Date(s.dateTime) > new Date()).length,
    [allSessions]
  );

  if (!user) return null;

  const isClient = user.role === UserRole.CLIENT;
  const displayFirstName = (user.firstName || user.name.split(' ')[0] || '').trim();
  const greeting = isOwner
    ? 'مرحباً بعودتك يا مستشار!'
    : displayFirstName
    ? `مرحباً بعودتك يا ${displayFirstName}!`
    : 'مرحباً بعودتك!';

  const totalCases = activeCases.length + archivedCases.length;

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold text-[#003366]">{greeting}</h1>
          <p className="text-gray-500 mt-1">
            {isOwner
              ? 'إليك نظرة شاملة على إحصاءات مكتبك القانوني اليوم.'
              : isClient
              ? 'إليك ملخص قضاياك وجلساتك القادمة.'
              : 'إليك ملخص الإحصاءات والمهام المخصصة لصلاحياتك اليوم.'}
          </p>
        </div>

        {isOwner && (
          <Link
            to="/accounts"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-xs sm:text-sm font-bold shadow-md transition shrink-0"
          >
            <Wallet className="w-4 h-4 text-[#ffab00]" />
            <span>حسابات الموكلين</span>
          </Link>
        )}

        {!isOwner && sharedAccountCount > 0 && (
          <Link
            to="/my-account"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#ca8a04] hover:bg-[#b47b03] text-[#001a33] text-xs sm:text-sm font-bold shadow-md transition shrink-0"
          >
            <Wallet className="w-4 h-4" />
            <span>حسابي المالي (للاطلاع)</span>
          </Link>
        )}
      </div>

      {/* Statistics Section (Role-scoped) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">الإحصاءات</h2>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#003366]/10 text-[#003366]">
            {isOwner ? 'إحصاءات شاملة للمكتب' : isClient ? 'إحصاءات قضاياك' : 'حسب صلاحياتك'}
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <LoadingSkeleton />
            <LoadingSkeleton />
            <LoadingSkeleton />
            <LoadingSkeleton />
          </div>
        ) : isClient ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile
              label="إجمالي قضاياك"
              value={totalCases}
              icon={<Briefcase className="w-5 h-5 text-[#003366]" />}
              accentClass="border-blue-200"
              to="/cases"
            />
            <StatTile
              label="قضاياك الجارية"
              value={activeCases.length}
              icon={<Clock className="w-5 h-5 text-emerald-600" />}
              accentClass="border-emerald-200"
              to="/cases"
            />
            <StatTile
              label="قضاياك المؤرشفة"
              value={archivedCases.length}
              icon={<FolderArchive className="w-5 h-5 text-slate-500" />}
              accentClass="border-slate-200"
              to="/archive"
            />
            <StatTile
              label="جلساتك القادمة"
              value={upcomingSessionsCount}
              icon={<CalendarDays className="w-5 h-5 text-purple-600" />}
              accentClass="border-purple-200"
              to="/calendar"
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatTile
                label="القضايا الجارية"
                value={activeCases.length}
                sub={`${archivedCases.length} مؤرشفة • ${totalCases} إجمالي`}
                icon={<Briefcase className="w-5 h-5 text-[#003366]" />}
                accentClass="border-blue-200"
                to="/cases"
              />
              <StatTile
                label="الجلسات القادمة"
                value={upcomingSessionsCount}
                sub={`${allSessions.length} إجمالي الجلسات`}
                icon={<CalendarDays className="w-5 h-5 text-purple-600" />}
                accentClass="border-purple-200"
                to="/calendar"
              />
              <StatTile
                label="المهام المنجزة"
                value={taskStats.completed}
                sub={`${taskStats.pending} معلقة • نسبة الإنجاز ${taskStats.rate}%`}
                icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                accentClass="border-emerald-200"
                to="/tasks"
              />
              <StatTile
                label="العملاء المسجلون"
                value={clientsCount}
                icon={<Users className="w-5 h-5 text-teal-600" />}
                accentClass="border-teal-200"
                to="/clients"
              />
            </div>

            {/* Completion bar */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600">معدل إنجاز المهام</span>
                <span className="text-[#003366]">
                  {taskStats.completed} / {taskStats.total} ({taskStats.rate}%)
                </span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-l from-[#003366] to-[#ca8a04] rounded-full transition-all duration-500"
                  style={{ width: `${taskStats.rate}%` }}
                />
              </div>
            </div>

            {/* Owner-only executive stats */}
            {isOwner && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-9 bg-gradient-to-l from-[#003366] to-[#001a33] text-white rounded-2xl p-5 shadow-md border border-[#ca8a04]/40 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wallet className="w-5 h-5 text-[#ffab00]" />
                      <h3 className="text-base font-bold">ملخص حسابات الموكلين (خاص بالمستشار)</h3>
                    </div>
                    <Link
                      to="/accounts"
                      className="text-xs font-bold text-[#ffab00] hover:underline"
                    >
                      إدارة الحسابات &larr;
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    <div className="bg-white/10 rounded-xl p-3 border border-white/10">
                      <p className="text-[11px] text-slate-200">إجمالي الأتعاب</p>
                      <p className="text-lg font-bold text-white mt-0.5">
                        {formatMoney(accountsSummary?.totalAgreedFees || 0, '')}
                      </p>
                    </div>
                    <div className="bg-emerald-500/20 rounded-xl p-3 border border-emerald-400/30">
                      <p className="text-[11px] text-emerald-200">إجمالي المحصّل</p>
                      <p className="text-lg font-bold text-emerald-100 mt-0.5">
                        {formatMoney(accountsSummary?.totalPayments || 0, '')}
                      </p>
                    </div>
                    <div className="bg-amber-500/20 rounded-xl p-3 border border-amber-400/30">
                      <p className="text-[11px] text-amber-200">إجمالي المتبقي</p>
                      <p className="text-lg font-bold text-amber-100 mt-0.5">
                        {formatMoney(accountsSummary?.totalRemaining || 0, '')}
                      </p>
                    </div>
                    <div className="bg-red-500/20 rounded-xl p-3 border border-red-400/30">
                      <p className="text-[11px] text-red-200">المصروفات</p>
                      <p className="text-lg font-bold text-red-100 mt-0.5">
                        {formatMoney(accountsSummary?.totalExpenses || 0, '')}
                      </p>
                    </div>
                    <div className="bg-teal-500/25 rounded-xl p-3 border border-teal-300/40 col-span-2 sm:col-span-1">
                      <p className="text-[11px] text-teal-100 font-bold">إجمالي صافي الأتعاب</p>
                      <p className="text-lg font-bold text-white mt-0.5">
                        {formatMoney(accountsSummary?.totalNetFees || 0, '')}
                      </p>
                    </div>
                  </div>
                </div>

                <Link
                  to="/invite-codes"
                  className="lg:col-span-3 bg-white rounded-2xl p-5 shadow-sm border border-amber-200 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">أكواد الدخول المصدرة</span>
                    <KeyRound className="w-5 h-5 text-[#ca8a04]" />
                  </div>
                  <div className="mt-3">
                    <p className="text-3xl font-bold text-[#003366]">
                      {inviteCount !== null ? inviteCount : '—'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {accountsSummary?.totalAccounts || 0} حساب مالي مسجل
                    </p>
                  </div>
                </Link>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Activity Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {loading ? (
          <>
            <LoadingSkeleton />
            <LoadingSkeleton />
            <LoadingSkeleton />
          </>
        ) : (
          <>
            <DashboardCard
              title="الجلسات القادمة"
              icon={<SessionIcon className="w-6 h-6 text-primary" />}
              linkTo="/calendar"
            >
              {data?.upcomingSessions.length ? (
                data.upcomingSessions.map((s) => (
                  <div key={s.id} className="text-sm p-2.5 rounded-lg bg-background">
                    <p className="font-semibold text-on-surface">{s.courtName}</p>
                    <p className="text-gray-500 text-xs mt-0.5">
                      {new Date(s.dateTime).toLocaleString('ar-EG')}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-gray-500">لا توجد جلسات قادمة.</p>
              )}
            </DashboardCard>

            {!isClient && (
              <DashboardCard
                title="المهام المعلقة"
                icon={<TaskIcon className="w-6 h-6 text-primary" />}
                linkTo="/tasks"
              >
                {data?.pendingTasks.length ? (
                  data.pendingTasks.map((t) => (
                    <div key={t.id} className="text-sm p-2.5 rounded-lg bg-background">
                      <p className="font-semibold text-on-surface">{t.title}</p>
                      <p className="text-gray-500 text-xs mt-0.5">
                        تاريخ الاستحقاق: {new Date(t.deadline).toLocaleDateString('ar-EG')}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gray-500">لا توجد مهام معلقة.</p>
                )}
              </DashboardCard>
            )}

            <DashboardCard
              title="المستندات الأخيرة"
              icon={<DocumentIcon className="w-6 h-6 text-primary" />}
              showViewAll={false}
            >
              {data?.recentDocuments.length ? (
                data.recentDocuments.map((d) => (
                  <div
                    key={d.id}
                    className="text-sm p-2.5 rounded-lg bg-background flex justify-between items-center"
                  >
                    <Link to={`/cases/${d.caseId}`} className="hover:underline">
                      <p className="font-semibold text-on-surface">{d.name}</p>
                      <p className="text-gray-500 text-xs mt-0.5">
                        تاريخ الرفع: {new Date(d.uploadDate).toLocaleDateString('ar-EG')}
                      </p>
                    </Link>
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:text-primary-dark"
                    >
                      <ExternalLinkIcon className="w-4 h-4" />
                    </a>
                  </div>
                ))
              ) : (
                <p className="text-sm text-gray-500">لا توجد مستندات حديثة.</p>
              )}
            </DashboardCard>
          </>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;
