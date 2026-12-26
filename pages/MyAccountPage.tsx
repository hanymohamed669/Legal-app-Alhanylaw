import React, { useEffect, useState } from 'react';
import { Eye, Lock, ShieldAlert, Wallet } from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import {
  formatMoney,
  getMySharedAccounts,
  normalizeDisplayOptions,
} from '../services/accounts';
import { ClientAccount, CustomField } from '../types';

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

const renderCustomFields = (fields?: CustomField[]) => {
  if (!fields || fields.length === 0) return null;
  return (
    <div className="mt-1.5 pt-1.5 border-t border-dashed border-slate-200 space-y-0.5">
      {fields.map((f) => (
        <div key={f.id} className="text-[11px] text-slate-600">
          <span className="font-bold text-[#003366]">{f.label}:</span> {f.value || '—'}
        </div>
      ))}
    </div>
  );
};

const MyAccountPage: React.FC = () => {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<ClientAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isBlurred, setIsBlurred] = useState(false);
  const [warningToast, setWarningToast] = useState<string | null>(null);

  const showWarning = (msg: string) => {
    setWarningToast(msg);
    setTimeout(() => setWarningToast((curr) => (curr === msg ? null : curr)), 3000);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    getMySharedAccounts()
      .then((items) => {
        if (active) setAccounts(items);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'تعذر تحميل كشف الحساب.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Deterrent protections against copying, printing, and screenshot shortcuts
  useEffect(() => {
    document.body.classList.add('protected-account-view');

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      showWarning('هذا الكشف محمي ومخصص للاطلاع فقط.');
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      e.preventDefault();
      showWarning('غير مسموح بنسخ محتوى كشف الحساب.');
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (
        e.key === 'PrintScreen' ||
        (ctrlOrMeta && (key === 'p' || key === 's' || key === 'c' || key === 'x' || key === 'u')) ||
        (ctrlOrMeta && e.shiftKey && (key === 's' || key === 'i' || key === 'j'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (navigator.clipboard && e.key === 'PrintScreen') {
          navigator.clipboard.writeText('').catch(() => {});
        }
        setIsBlurred(true);
        setTimeout(() => setIsBlurred(false), 1800);
        showWarning('غير مسموح بالطباعة أو الحفظ أو التقاط الشاشة — هذا الكشف للاطلاع فقط.');
      }
    };

    const handleBlur = () => setIsBlurred(true);
    const handleFocus = () => setIsBlurred(false);
    const handleVisibility = () => setIsBlurred(document.hidden);

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.body.classList.remove('protected-account-view');
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const watermarkText = `${user?.name || 'موكل'} • ${user?.email || ''} • للاطلاع فقط ALHANYLAW`;

  return (
    <>
      <div className="print-block-notice">
        غير مسموح بطباعة أو حفظ هذا الكشف المالي — هذا الحساب متاح للاطلاع والقراءة فقط داخل التطبيق.
      </div>

      <div className="protected-screen-only protected-content relative max-w-5xl mx-auto space-y-6">
        {warningToast && (
          <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-red-700 text-white px-5 py-3 rounded-xl shadow-2xl text-xs sm:text-sm font-bold">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{warningToast}</span>
          </div>
        )}

        {isBlurred && (
          <div className="fixed inset-0 z-40 bg-[#001a33]/90 backdrop-blur-lg flex items-center justify-center p-6 text-center text-white">
            <div className="space-y-3 max-w-sm">
              <Lock className="w-12 h-12 text-[#ffab00] mx-auto" />
              <h2 className="text-xl font-bold">تم إخفاء المحتوى مؤقتاً للحماية</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                عُد إلى نافذة التطبيق لمتابعة الاطلاع على كشف الحساب الخاص بك.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#003366] flex items-center gap-2.5">
              <Wallet className="w-7 h-7 text-[#ca8a04]" />
              <span>حسابي المالي</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              معروض للاطلاع والقراءة فقط — غير قابل للتعديل أو الطباعة أو النسخ أو التحميل.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
            <Eye className="w-4 h-4 text-amber-600" />
            <span>محمي • للاطلاع فقط</span>
          </span>
        </div>

        {error && (
          <div className="bg-red-50 border-r-4 border-red-500 rounded-l-xl p-4 text-sm font-bold text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl shadow-md p-10 text-center text-sm text-slate-500">
            جاري تحميل حسابك المالي...
          </div>
        ) : accounts.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-md p-10 text-center space-y-3 border border-slate-200">
            <Lock className="w-12 h-12 text-slate-300 mx-auto" />
            <h2 className="text-lg font-bold text-slate-700">لا يوجد كشف حساب معروض حالياً</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              لا يظهر كشف الحساب هنا إلا بعد أن يقوم المستشار بإتاحته لك يدوياً.
            </p>
          </div>
        ) : (
          accounts.map((acc) => {
            const opts = normalizeDisplayOptions(acc.clientVisibilitySettings);
            const serverTotals = acc.computedTotals || {};
            const currency = acc.currency || 'ج.م';

            const kpiItems: { label: string; value: number; className: string; labelClass: string; valueClass: string }[] = [];
            if (opts.showAgreedFees && typeof serverTotals.totalAgreedFees === 'number') {
              kpiItems.push({
                label: 'إجمالي الأتعاب',
                value: serverTotals.totalAgreedFees,
                className: 'bg-blue-50/90 border-blue-200',
                labelClass: 'text-slate-600',
                valueClass: 'text-[#003366]',
              });
            }
            if (opts.showPayments && typeof serverTotals.totalPayments === 'number') {
              kpiItems.push({
                label: 'إجمالي المدفوع',
                value: serverTotals.totalPayments,
                className: 'bg-emerald-50/90 border-emerald-200',
                labelClass: 'text-emerald-700',
                valueClass: 'text-emerald-700',
              });
            }
            if (opts.showRemaining && typeof serverTotals.remainingBalance === 'number') {
              kpiItems.push({
                label: 'المتبقي غير المسدد',
                value: serverTotals.remainingBalance,
                className: 'bg-amber-50/90 border-amber-200',
                labelClass: 'text-amber-700',
                valueClass: 'text-amber-700',
              });
            }
            if (opts.showExpenses && typeof serverTotals.totalExpenses === 'number') {
              kpiItems.push({
                label: 'إجمالي المصروفات',
                value: serverTotals.totalExpenses,
                className: 'bg-red-50/90 border-red-200',
                labelClass: 'text-red-700',
                valueClass: 'text-red-700',
              });
            }
            if (opts.showNetFees && typeof serverTotals.netFees === 'number') {
              const positive = serverTotals.netFees >= 0;
              kpiItems.push({
                label: 'صافي الأتعاب',
                value: serverTotals.netFees,
                className: positive ? 'bg-teal-50/90 border-teal-200' : 'bg-rose-50/90 border-rose-200',
                labelClass: positive ? 'text-teal-700' : 'text-rose-700',
                valueClass: positive ? 'text-teal-800' : 'text-rose-800',
              });
            }

            return (
              <div
                key={acc.id}
                className={`relative bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden transition duration-200 ${
                  isBlurred ? 'blur-lg' : ''
                }`}
              >
                {/* Repeating diagonal watermark overlay */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 z-10 overflow-hidden opacity-[0.07]"
                >
                  <div className="w-[200%] h-[200%] -top-1/2 -left-1/2 relative flex flex-wrap items-center justify-around gap-12 -rotate-24">
                    {Array.from({ length: 24 }).map((_, i) => (
                      <span
                        key={i}
                        className="text-xs sm:text-sm font-bold text-[#003366] whitespace-nowrap"
                      >
                        {watermarkText}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Header */}
                <div className="bg-gradient-to-l from-[#003366] to-[#001a33] text-white px-6 py-5 border-b-4 border-[#ca8a04]">
                  <h2 className="text-xl font-bold">{acc.clientName}</h2>
                  {acc.caseTitle && <p className="text-sm text-[#ffab00] mt-0.5">{acc.caseTitle}</p>}
                  <p className="text-xs text-slate-300 mt-1">
                    آخر تحديث: {formatDateAr(acc.updatedAt)}
                  </p>
                </div>

                <div className="relative z-20 p-5 sm:p-6 space-y-6">
                  {kpiItems.length > 0 && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {kpiItems.map((k) => (
                        <div key={k.label} className={`rounded-xl p-3.5 border ${k.className}`}>
                          <p className={`text-[11px] font-bold ${k.labelClass}`}>{k.label}</p>
                          <p className={`text-lg font-bold mt-1 ${k.valueClass}`}>
                            {formatMoney(k.value, currency)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {opts.showPayments && (
                    <div>
                      <h3 className="text-sm font-bold text-emerald-800 mb-2">المدفوعات المسددة</h3>
                      {acc.payments.length === 0 ? (
                        <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">لا توجد مدفوعات مسجلة.</p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                          <table className="min-w-full divide-y divide-slate-100 text-right text-sm">
                            <thead className="bg-slate-50">
                              <tr>
                                <th className="px-4 py-2.5 text-xs font-bold text-slate-600">المبلغ</th>
                                <th className="px-4 py-2.5 text-xs font-bold text-slate-600">التاريخ</th>
                                <th className="px-4 py-2.5 text-xs font-bold text-slate-600">البيان / تفاصيل</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {acc.payments.map((p) => (
                                <tr key={p.id}>
                                  <td className="px-4 py-2.5 font-bold text-emerald-700 whitespace-nowrap">
                                    {formatMoney(p.amount, currency)}
                                  </td>
                                  <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                                    {formatDateAr(p.date)}
                                  </td>
                                  <td className="px-4 py-2.5 text-slate-700">
                                    <div>{p.note || '—'}</div>
                                    {opts.showCustomFields && renderCustomFields(p.customFields)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {opts.showDueItems && acc.dueItems.length > 0 && (
                    <div>
                      <h3 className="text-sm font-bold text-amber-800 mb-2">المبالغ المتبقية / المستحقة بالتاريخ</h3>
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="min-w-full divide-y divide-slate-100 text-right text-sm">
                          <thead className="bg-amber-50/70">
                            <tr>
                              <th className="px-4 py-2.5 text-xs font-bold text-amber-900">المبلغ</th>
                              <th className="px-4 py-2.5 text-xs font-bold text-amber-900">التاريخ</th>
                              <th className="px-4 py-2.5 text-xs font-bold text-amber-900">البيان / تفاصيل</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {acc.dueItems.map((d) => (
                              <tr key={d.id}>
                                <td className="px-4 py-2.5 font-bold text-amber-700 whitespace-nowrap">
                                  {formatMoney(d.amount, currency)}
                                </td>
                                <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                                  {formatDateAr(d.date)}
                                </td>
                                <td className="px-4 py-2.5 text-slate-700">
                                  <div>{d.note || '—'}</div>
                                  {opts.showCustomFields && renderCustomFields(d.customFields)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {opts.showExpenses && (
                    <div>
                      <h3 className="text-sm font-bold text-red-800 mb-2">المصروفات ووجه الصرف</h3>
                      {acc.expenses.length === 0 ? (
                        <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">لا توجد مصروفات مسجلة.</p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                          <table className="min-w-full divide-y divide-slate-100 text-right text-sm">
                            <thead className="bg-red-50/70">
                              <tr>
                                <th className="px-4 py-2.5 text-xs font-bold text-red-900">المبلغ</th>
                                <th className="px-4 py-2.5 text-xs font-bold text-red-900">التاريخ</th>
                                <th className="px-4 py-2.5 text-xs font-bold text-red-900">وجه الصرف / تفاصيل</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {acc.expenses.map((exp) => (
                                <tr key={exp.id}>
                                  <td className="px-4 py-2.5 font-bold text-red-700 whitespace-nowrap">
                                    {formatMoney(exp.amount, currency)}
                                  </td>
                                  <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                                    {formatDateAr(exp.date)}
                                  </td>
                                  <td className="px-4 py-2.5 text-slate-700">
                                    <div>{exp.purpose}</div>
                                    {opts.showCustomFields && renderCustomFields(exp.customFields)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {opts.showNotes && acc.notes && (
                    <div className="bg-slate-50 border-r-4 border-[#ca8a04] rounded-l-xl p-3.5 text-xs text-slate-700">
                      <strong>ملاحظات:</strong> {acc.notes}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
};

export default MyAccountPage;
