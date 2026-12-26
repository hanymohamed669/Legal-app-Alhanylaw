import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { AccountDisplayOptions, ClientAccount, CustomField } from '../types';
import { computeAccountTotals, formatMoney, normalizeDisplayOptions } from '../services/accounts';

const escapeHtml = (raw: string): string =>
  String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatStatementDate = (iso?: string): string => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
};

const renderCustomFieldsHtml = (fields: CustomField[] | undefined, show: boolean): string => {
  if (!show || !fields || fields.length === 0) return '';
  const badges = fields
    .map(
      (f) =>
        `<div style="font-size:10px;color:#334155;margin-top:3px;"><strong style="color:#003366;">${escapeHtml(
          f.label
        )}:</strong> ${escapeHtml(f.value || '—')}</div>`
    )
    .join('');
  return `<div style="margin-top:4px;padding-top:4px;border-top:1px dashed #cbd5e1;">${badges}</div>`;
};

const buildStatementBodyHtml = (
  account: ClientAccount,
  displayOptions?: Partial<AccountDisplayOptions>
): string => {
  const opts = normalizeDisplayOptions(displayOptions);
  const totals = computeAccountTotals(account);
  const currency = account.currency || 'ج.م';
  const generatedDate = formatStatementDate(new Date().toISOString());

  const kpiCells: string[] = [];
  if (opts.showAgreedFees) {
    kpiCells.push(`
      <td style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:12px;text-align:center;">
        <div style="font-size:11px;color:#1e3a8a;font-weight:700;">إجمالي الأتعاب</div>
        <div style="font-size:14px;color:#003366;font-weight:800;margin-top:4px;">${escapeHtml(
          formatMoney(totals.totalAgreedFees, currency)
        )}</div>
      </td>`);
  }
  if (opts.showPayments) {
    kpiCells.push(`
      <td style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:12px;text-align:center;">
        <div style="font-size:11px;color:#065f46;font-weight:700;">إجمالي المدفوع</div>
        <div style="font-size:14px;color:#047857;font-weight:800;margin-top:4px;">${escapeHtml(
          formatMoney(totals.totalPayments, currency)
        )}</div>
      </td>`);
  }
  if (opts.showRemaining) {
    kpiCells.push(`
      <td style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px;text-align:center;">
        <div style="font-size:11px;color:#92400e;font-weight:700;">المتبقي غير المسدد</div>
        <div style="font-size:14px;color:#b45309;font-weight:800;margin-top:4px;">${escapeHtml(
          formatMoney(totals.remainingBalance, currency)
        )}</div>
      </td>`);
  }
  if (opts.showExpenses) {
    kpiCells.push(`
      <td style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:12px;text-align:center;">
        <div style="font-size:11px;color:#991b1b;font-weight:700;">إجمالي المصروفات</div>
        <div style="font-size:14px;color:#b91c1c;font-weight:800;margin-top:4px;">${escapeHtml(
          formatMoney(totals.totalExpenses, currency)
        )}</div>
      </td>`);
  }
  if (opts.showNetFees) {
    const netBg = totals.netFees >= 0 ? '#f0fdfa' : '#fff1f2';
    const netBorder = totals.netFees >= 0 ? '#99f6e4' : '#fecdd3';
    const netColor = totals.netFees >= 0 ? '#0f766e' : '#be123c';
    kpiCells.push(`
      <td style="background:${netBg};border:1px solid ${netBorder};border-radius:10px;padding:12px;text-align:center;">
        <div style="font-size:11px;color:${netColor};font-weight:700;">صافي الأتعاب</div>
        <div style="font-size:14px;color:${netColor};font-weight:800;margin-top:4px;">${escapeHtml(
          formatMoney(totals.netFees, currency)
        )}</div>
      </td>`);
  }

  const paymentRows =
    account.payments.length > 0
      ? account.payments
          .map(
            (p, idx) => `
          <tr>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:center;">${idx + 1}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;color:#065f46;white-space:nowrap;">${escapeHtml(
              formatMoney(p.amount, currency)
            )}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;white-space:nowrap;">${escapeHtml(
              formatStatementDate(p.date)
            )}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;">
              <div>${escapeHtml(p.note || '—')}</div>
              ${renderCustomFieldsHtml(p.customFields, opts.showCustomFields)}
            </td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="padding:12px;border:1px solid #cbd5e1;text-align:center;color:#64748b;">لا توجد مدفوعات مسجلة حتى الآن.</td></tr>`;

  const dueRows =
    account.dueItems.length > 0
      ? account.dueItems
          .map(
            (d, idx) => `
          <tr>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:center;">${idx + 1}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;color:#92400e;white-space:nowrap;">${escapeHtml(
              formatMoney(d.amount, currency)
            )}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;white-space:nowrap;">${escapeHtml(
              formatStatementDate(d.date)
            )}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;">
              <div>${escapeHtml(d.note || '—')}</div>
              ${renderCustomFieldsHtml(d.customFields, opts.showCustomFields)}
            </td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="padding:12px;border:1px solid #cbd5e1;text-align:center;color:#64748b;">لا توجد مبالغ مستحقة مجدولة مسجلة.</td></tr>`;

  const expenseRows =
    account.expenses.length > 0
      ? account.expenses
          .map(
            (e, idx) => `
          <tr>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:center;">${idx + 1}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;color:#991b1b;white-space:nowrap;">${escapeHtml(
              formatMoney(e.amount, currency)
            )}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;white-space:nowrap;">${escapeHtml(
              formatStatementDate(e.date)
            )}</td>
            <td style="padding:8px 10px;border:1px solid #cbd5e1;">
              <div>${escapeHtml(e.purpose)}</div>
              ${renderCustomFieldsHtml(e.customFields, opts.showCustomFields)}
            </td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="padding:12px;border:1px solid #cbd5e1;text-align:center;color:#64748b;">لا توجد مصروفات مسجلة حتى الآن.</td></tr>`;

  return `
    <div dir="rtl" style="font-family:'Cairo',sans-serif;color:#0f172a;background:#ffffff;padding:28px;width:794px;box-sizing:border-box;">
      <div style="background:#003366;color:#ffffff;padding:20px 24px;border-radius:12px;border-bottom:4px solid #ca8a04;display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <div>
          <div style="font-size:22px;font-weight:800;letter-spacing:0.5px;">كشف حساب موكل</div>
          <div style="font-size:12px;color:#fcd34d;margin-top:4px;font-family:'Playfair Display',serif;letter-spacing:2px;">ALHANYLAW • LEGAL MANAGEMENT</div>
        </div>
        <div style="text-align:left;font-size:12px;color:#e2e8f0;">
          <div>تاريخ الإصدار</div>
          <div style="font-weight:700;color:#ffffff;margin-top:2px;">${escapeHtml(generatedDate)}</div>
        </div>
      </div>

      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px 18px;margin-bottom:18px;font-size:13px;">
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="padding:4px 0;width:50%;"><strong>اسم الموكل:</strong> ${escapeHtml(account.clientName)}</td>
            <td style="padding:4px 0;width:50%;"><strong>البريد الإلكتروني:</strong> <span dir="ltr">${escapeHtml(account.clientEmail || 'غير محدد')}</span></td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>موضوع القضية / الملف:</strong> ${escapeHtml(account.caseTitle || '—')}</td>
            <td style="padding:4px 0;"><strong>رقم الهاتف:</strong> <span dir="ltr">${escapeHtml(account.phone || '—')}</span></td>
          </tr>
        </table>
      </div>

      ${
        kpiCells.length > 0
          ? `<table style="width:100%;border-collapse:separate;border-spacing:6px 0;margin-bottom:20px;margin-left:-6px;margin-right:-6px;">
              <tr>${kpiCells.join('')}</tr>
            </table>`
          : ''
      }

      ${
        opts.showPayments
          ? `<div style="margin-bottom:18px;">
              <div style="font-size:14px;font-weight:800;color:#003366;margin-bottom:6px;">المدفوعات المسددة</div>
              <table style="width:100%;border-collapse:collapse;font-size:12px;">
                <thead>
                  <tr style="background:#e2e8f0;color:#0f172a;">
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;width:44px;">#</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">المبلغ المدفوع</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">التاريخ</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">ملاحظة / تفاصيل</th>
                  </tr>
                </thead>
                <tbody>${paymentRows}</tbody>
              </table>
            </div>`
          : ''
      }

      ${
        opts.showDueItems
          ? `<div style="margin-bottom:18px;">
              <div style="font-size:14px;font-weight:800;color:#92400e;margin-bottom:6px;">المبالغ المتبقية / المستحقة بالتاريخ</div>
              <table style="width:100%;border-collapse:collapse;font-size:12px;">
                <thead>
                  <tr style="background:#fef3c7;color:#78350f;">
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;width:44px;">#</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">المبلغ المتبقي</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">التاريخ</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">البيان / تفاصيل</th>
                  </tr>
                </thead>
                <tbody>${dueRows}</tbody>
              </table>
            </div>`
          : ''
      }

      ${
        opts.showExpenses
          ? `<div style="margin-bottom:18px;">
              <div style="font-size:14px;font-weight:800;color:#991b1b;margin-bottom:6px;">المصروفات ووجه الصرف</div>
              <table style="width:100%;border-collapse:collapse;font-size:12px;">
                <thead>
                  <tr style="background:#fee2e2;color:#7f1d1d;">
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;width:44px;">#</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">المبلغ المصروف</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">التاريخ</th>
                    <th style="padding:8px 10px;border:1px solid #cbd5e1;">وجه الصرف / تفاصيل</th>
                  </tr>
                </thead>
                <tbody>${expenseRows}</tbody>
              </table>
            </div>`
          : ''
      }

      ${
        opts.showNotes && account.notes
          ? `<div style="background:#f8fafc;border:1px solid #cbd5e1;border-right:4px solid #ca8a04;border-radius:8px;padding:10px 14px;font-size:12px;margin-bottom:18px;">
              <strong>ملاحظات عامة:</strong> ${escapeHtml(account.notes)}
            </div>`
          : ''
      }

      <div style="border-top:1px solid #cbd5e1;padding-top:12px;margin-top:20px;text-align:center;font-size:11px;color:#64748b;">
        صادر عن مكتب المستشار للمحاماة والاستشارات القانونية — ALHANYLAW • هذا الكشف سري ومخصص للموكل فقط
      </div>
    </div>
  `;
};

const safeFilenamePart = (value: string): string =>
  value
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 50) || 'client';

export const downloadAccountPdf = async (
  account: ClientAccount,
  displayOptions?: Partial<AccountDisplayOptions>
): Promise<string> => {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.top = '-10000px';
  host.style.left = '0';
  host.style.zIndex = '-1';
  host.style.width = '794px';
  host.style.background = '#ffffff';
  host.innerHTML = buildStatementBodyHtml(account, displayOptions);
  document.body.appendChild(host);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const canvas = await html2canvas(host.firstElementChild as HTMLElement, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pdfWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pdfHeight;

    while (heightLeft > 0) {
      position -= pdfHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;
    }

    const fileName = `كشف-حساب-${safeFilenamePart(account.clientName)}.pdf`;
    pdf.save(fileName);
    return fileName;
  } finally {
    document.body.removeChild(host);
  }
};

export const printAccountStatement = (
  account: ClientAccount,
  displayOptions?: Partial<AccountDisplayOptions>
): void => {
  const fullHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>كشف حساب - ${escapeHtml(account.clientName)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Playfair+Display:wght@700&display=swap" rel="stylesheet">
  <style>
    @page { size: A4; margin: 10mm; }
    body { margin: 0; padding: 0; background: #fff; font-family: 'Cairo', sans-serif; direction: rtl; }
  </style>
</head>
<body>${buildStatementBodyHtml(account, displayOptions)}</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.srcdoc = fullHtml;

  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 1500);
      }
    }, 300);
  };

  document.body.appendChild(iframe);
};

export const buildEmailStatementBody = (
  account: ClientAccount,
  displayOptions?: Partial<AccountDisplayOptions>
): string => {
  const opts = normalizeDisplayOptions(displayOptions);
  const totals = computeAccountTotals(account);
  const currency = account.currency || 'ج.م';

  const formatFieldsText = (fields?: CustomField[]) => {
    if (!opts.showCustomFields || !fields || fields.length === 0) return '';
    return ` [${fields.map((f) => `${f.label}: ${f.value}`).join(' | ')}]`;
  };

  const lines: string[] = [
    `تحية طيبة أستاذ/ة ${account.clientName}،`,
    '',
    `مرفق لحضرتكم كشف الحساب المالي الخاص بملفكم لدى مكتب ALHANYLAW:`,
    account.caseTitle ? `الموضوع / القضية: ${account.caseTitle}` : '',
    opts.showAgreedFees ? `إجمالي الأتعاب المتفق عليها: ${formatMoney(totals.totalAgreedFees, currency)}` : '',
    opts.showPayments ? `إجمالي المدفوع: ${formatMoney(totals.totalPayments, currency)}` : '',
    opts.showRemaining ? `المتبقي غير المسدد: ${formatMoney(totals.remainingBalance, currency)}` : '',
    opts.showExpenses ? `إجمالي المصروفات: ${formatMoney(totals.totalExpenses, currency)}` : '',
    opts.showNetFees ? `صافي الأتعاب (المدفوع - المصروفات): ${formatMoney(totals.netFees, currency)}` : '',
    '',
    opts.showPayments && account.payments.length > 0 ? 'المدفوعات:' : '',
    ...(opts.showPayments
      ? account.payments.map(
          (p) => `- ${formatMoney(p.amount, currency)} | ${p.date}${p.note ? ` | ${p.note}` : ''}${formatFieldsText(p.customFields)}`
        )
      : []),
    opts.showDueItems && account.dueItems.length > 0 ? '\nالمبالغ المتبقية بالتاريخ:' : '',
    ...(opts.showDueItems
      ? account.dueItems.map(
          (d) => `- ${formatMoney(d.amount, currency)} | ${d.date}${d.note ? ` | ${d.note}` : ''}${formatFieldsText(d.customFields)}`
        )
      : []),
    opts.showExpenses && account.expenses.length > 0 ? '\nالمصروفات ووجه الصرف:' : '',
    ...(opts.showExpenses
      ? account.expenses.map(
          (e) => `- ${formatMoney(e.amount, currency)} | ${e.date} | ${e.purpose}${formatFieldsText(e.customFields)}`
        )
      : []),
    opts.showNotes && account.notes ? `\nملاحظات: ${account.notes}` : '',
    '',
    'مع خالص التحية والتقدير،',
    'مكتب المستشار للمحاماة والاستشارات القانونية — ALHANYLAW',
  ];

  return lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n');
};
