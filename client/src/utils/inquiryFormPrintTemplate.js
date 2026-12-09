import { MOI_LOGO_BASE64 } from './logoBase64.js';
import { printDocumentInIframe } from './printHelper.js';

function escapeHtml(val) {
  if (val === undefined || val === null) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanVal(val, isBlank) {
  if (isBlank) return '';
  const str = String(val ?? '').trim();
  if (!str || str === '-') return '';
  return escapeHtml(str);
}

function renderBoxField(label, value, colSpan = 1, dir = 'rtl', align = 'right') {
  const pillAlign = dir === 'ltr' ? 'left' : align;
  return `
    <td colspan="${colSpan}" style="padding: 3px 4px; vertical-align: middle;">
      <div style="display: flex; align-items: center; gap: 6px; width: 100%;">
        <span style="font-size: 9.5px; font-weight: 800; color: #1e293b; white-space: nowrap; flex-shrink: 0;">
          ${escapeHtml(label)}
        </span>
        <div style="
          flex: 1;
          min-height: 20px;
          background: #f3f4f6;
          border: 1px solid #cbd5e1;
          border-radius: 5px;
          padding: 2px 7px;
          font-size: 9.8px;
          font-weight: 700;
          color: #0f172a;
          direction: ${dir};
          text-align: ${pillAlign};
          display: flex;
          align-items: center;
          ${dir === 'ltr' ? 'font-family: monospace;' : ''}
          overflow: hidden;
        ">${value || '&nbsp;'}</div>
      </div>
    </td>
  `;
}

function renderCheckboxItem(label, checked) {
  return `
    <span style="display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; white-space: nowrap;">
      <span style="font-size: 9.5px; font-weight: 700; color: #1e293b;">${escapeHtml(label)}</span>
      <span style="
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 11px;
        height: 11px;
        border: 1.3px solid ${checked ? '#0f172a' : '#64748b'};
        border-radius: 2px;
        background: ${checked ? '#e2e8f0' : '#ffffff'};
        font-size: 8.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1;
      ">${checked ? '✓' : ''}</span>
    </span>
  `;
}

function renderSectionBar(title) {
  return `
    <div style="
      background: #cbd5e1;
      border: 1px solid #94a3b8;
      border-radius: 4px;
      text-align: center;
      font-size: 11px;
      font-weight: 900;
      color: #0f172a;
      padding: 2.5px 8px;
      margin: 6px 0 4px 0;
      letter-spacing: 0.2px;
    ">${escapeHtml(title)}</div>
  `;
}

/**
 * Generates clean single-page A4 HTML for
 * "استمارة حصر البيانات الشخصية والوظيفية لأعضاء هيئة الشرطة"
 * matching the official Directorate layout, supporting both 'filled' and 'blank' modes.
 */
export function buildInquirySurveyFormHtml({ mode = 'filled', member = {}, formData = {} } = {}) {
  const isBlank = mode === 'blank';
  const merged = isBlank ? {} : { ...member, ...formData };

  const photoSrc = !isBlank ? (merged.photo || '') : '';
  const marital = !isBlank ? String(merged.marital_status || '').trim() : '';
  const typeVal = !isBlank ? String(merged.type || '').trim() : '';
  const diseasesVal = !isBlank ? String(merged.diseases || '').trim() : '';
  const jobStatusVal = !isBlank ? String(merged.job_status || '').trim() : '';

  const isHealthy = !isBlank && (!diseasesVal || diseasesVal.includes('سليم') || diseasesVal.includes('لائق'));
  const hasChronic = !isBlank && Boolean(diseasesVal) && !isHealthy;

  const isOnDuty = !isBlank && (!jobStatusVal || jobStatusVal.includes('على رأس'));
  const isOnLeave = !isBlank && jobStatusVal.includes('إجازة');
  const isSuspended = !isBlank && (jobStatusVal.includes('موقوف') || jobStatusVal.includes('إيقاف') || jobStatusVal.includes('معلق'));

  const todayFormatted = new Date().toLocaleDateString('ar-LY');

  return `
    <style>
      @page {
        size: A4 portrait;
        margin: 6mm 8mm;
      }
      @media print {
        body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
        }
      }
    </style>
    <div style="
      width: 100%;
      max-width: 780px;
      margin: 0 auto;
      padding: 8px 10px;
      background: #ffffff;
      color: #0f172a;
      font-family: 'Cairo', Arial, sans-serif;
      direction: rtl;
      border: 1.5px solid #cbd5e1;
      border-radius: 6px;
      box-sizing: border-box;
    ">
      <!-- Top Official Header matching Reference Layout -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px;">
        <tr>
          <td style="width: 24%; text-align: right; vertical-align: middle;">
            <div style="display: inline-flex; align-items: center; gap: 7px;">
              <img
                src="${MOI_LOGO_BASE64}"
                alt="شعار وزارة الداخلية"
                style="width: 52px; height: 52px; object-fit: contain;"
              />
              <div style="line-height: 1.25;">
                <div style="font-size: 11px; font-weight: 900; color: #1e3a8a;">وزارة الداخلية</div>
                <div style="font-size: 10.5px; font-weight: 800; color: #0f172a;">مديرية أمن أوباري</div>
              </div>
            </div>
          </td>
          <td style="width: 52%; text-align: center; vertical-align: middle;">
            <div style="font-size: 13.5px; font-weight: 900; color: #0f172a; line-height: 1.35;">
              استمارة حصر البيانات الشخصية والوظيفية لأعضاء هيئة الشرطة
            </div>
            <div style="font-size: 9px; font-weight: 700; color: #475569; margin-top: 2px;">
              ${isBlank ? 'نموذج ورقي فارغ للتعبئة اليدوية' : 'بيانات معتمدة محدثة عبر بوابة الاستعلام والاستيفاء'}
            </div>
          </td>
          <td style="width: 24%; text-align: left; vertical-align: middle;">
            <div style="display: inline-flex; align-items: center; gap: 7px; justify-content: flex-end;">
              <div style="text-align: left; line-height: 1.25;">
                <div style="font-size: 10.5px; font-weight: 800; color: #0f172a;">مديرية أمن أوباري</div>
                <div style="font-size: 8.5px; font-weight: 700; color: #64748b;">شؤون القوة والأفراد</div>
              </div>
              <div style="
                width: 44px;
                height: 52px;
                border: 1px solid #94a3b8;
                border-radius: 5px;
                background: #f8fafc;
                overflow: hidden;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 7.5px;
                font-weight: 700;
                color: #64748b;
                text-align: center;
              ">
                ${photoSrc ? `<img src="${escapeHtml(photoSrc)}" alt="صورة" style="width: 100%; height: 100%; object-fit: cover;" />` : 'صورة<br/>شخصية'}
              </div>
            </div>
          </td>
        </tr>
      </table>

      <!-- Section 1: البيانات الشخصية والتعريفية -->
      ${renderSectionBar('البيانات الشخصية والتعريفية')}
      <div style="border: 1px solid #cbd5e1; border-radius: 5px; padding: 3px 5px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
          <tr>
            ${renderBoxField('الاسم الكامل:', cleanVal(merged.name, isBlank), 2)}
            <td colspan="2" style="padding: 3px 4px; vertical-align: middle;">
              <div style="display: flex; align-items: center; justify-content: space-between; background: #f3f4f6; border: 1px solid #cbd5e1; border-radius: 5px; padding: 2px 7px; min-height: 20px;">
                <span style="font-size: 9.5px; font-weight: 800; color: #1e293b;">الكادر / الصفة:</span>
                <span>
                  ${renderCheckboxItem('شرطي', !isBlank && typeVal !== 'مدني')}
                  ${renderCheckboxItem('مدني', !isBlank && typeVal === 'مدني')}
                </span>
              </div>
            </td>
          </tr>
          <tr>
            ${renderBoxField('مكان الميلاد:', cleanVal(merged.birth_place, isBlank), 1)}
            ${renderBoxField('تاريخ الميلاد:', cleanVal(merged.birth_date, isBlank), 1, 'ltr')}
            <td colspan="2" style="padding: 3px 4px; vertical-align: middle;">
              <div style="display: flex; align-items: center; justify-content: space-between; background: #f3f4f6; border: 1px solid #cbd5e1; border-radius: 5px; padding: 2px 7px; min-height: 20px;">
                <span style="font-size: 9.5px; font-weight: 800; color: #1e293b;">الحالة الاجتماعية:</span>
                <span>
                  ${renderCheckboxItem('متزوج', marital === 'متزوج')}
                  ${renderCheckboxItem('أعزب', marital === 'أعزب')}
                  ${renderCheckboxItem('مطلق', marital === 'مطلق')}
                  ${renderCheckboxItem('أرمل', marital === 'أرمل')}
                </span>
              </div>
            </td>
          </tr>
          <tr>
            ${renderBoxField('عدد الأبناء:', cleanVal(merged.children_count, isBlank), 1, 'ltr', 'center')}
            ${renderBoxField('القبيلة / المدينة:', cleanVal(merged.tribe_city, isBlank), 1)}
            ${renderBoxField('محل الإقامة:', cleanVal(merged.residence, isBlank), 2)}
          </tr>
          <tr>
            ${renderBoxField('اسم الأم ثلاثياً:', cleanVal(merged.mother_name, isBlank), 2)}
            ${renderBoxField('اسم الزوجة:', cleanVal(merged.wife_name, isBlank), 2)}
          </tr>
          <tr>
            ${renderBoxField('المستوى الدراسي:', cleanVal(merged.education_level, isBlank), 2)}
            ${renderBoxField('اللغات التي يجيدها:', cleanVal(merged.languages, isBlank), 2)}
          </tr>
          <tr>
            ${renderBoxField('رقم الهاتف:', cleanVal(merged.phone, isBlank), 1, 'ltr')}
            ${renderBoxField('هاتف الطوارئ:', cleanVal(merged.emergency_contact || merged.notes, isBlank), 1, 'ltr')}
            ${renderBoxField('البريد الإلكتروني:', cleanVal(merged.email, isBlank), 2, 'ltr')}
          </tr>
        </table>
      </div>

      <!-- Section 2: بيانات الأحوال المدنية والوثائق -->
      ${renderSectionBar('بيانات الأحوال المدنية والوثائق')}
      <div style="border: 1px solid #cbd5e1; border-radius: 5px; padding: 3px 5px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
          <tr>
            ${renderBoxField('الرقم الوطني / الإداري:', cleanVal(merged.national_id, isBlank), 2, 'ltr')}
            ${renderBoxField('رقم كتيب العائلة:', cleanVal(merged.family_book, isBlank), 2, 'ltr')}
          </tr>
          <tr>
            ${renderBoxField('رقم القيد:', cleanVal(merged.family_record || merged.record_number, isBlank), 1, 'ltr')}
            ${renderBoxField('رقم ورقة العائلة:', cleanVal(merged.family_paper, isBlank), 1, 'ltr')}
            ${renderBoxField('رقم الجواز:', cleanVal(merged.passport_number, isBlank), 2, 'ltr')}
          </tr>
        </table>
      </div>

      <!-- Section 3: البيانات الصحية والقياسات -->
      ${renderSectionBar('البيانات الصحية والقياسات')}
      <div style="border: 1px solid #cbd5e1; border-radius: 5px; padding: 3px 5px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
          <tr>
            ${renderBoxField('فصيلة الدم:', cleanVal(merged.blood_type, isBlank), 1, 'ltr', 'center')}
            <td colspan="2" style="padding: 3px 4px; vertical-align: middle;">
              <div style="display: flex; align-items: center; justify-content: space-between; background: #f3f4f6; border: 1px solid #cbd5e1; border-radius: 5px; padding: 2px 7px; min-height: 20px;">
                <span style="font-size: 9.5px; font-weight: 800; color: #1e293b;">الحالة الصحية:</span>
                <span>
                  ${renderCheckboxItem('سليم ولائق صحياً', isHealthy)}
                  ${renderCheckboxItem(hasChronic ? `أخرى (${escapeHtml(diseasesVal)})` : 'أمراض مزمنة / أخرى', hasChronic)}
                </span>
              </div>
            </td>
            ${renderBoxField('الطول / الوزن:', !isBlank && (merged.height || merged.weight) ? `${escapeHtml(merged.height || '-')} سم / ${escapeHtml(merged.weight || '-')} كجم` : '', 1, 'ltr', 'center')}
          </tr>
          <tr>
            ${renderBoxField('رقم البدلة:', cleanVal(merged.suit_number, isBlank), 1, 'ltr', 'center')}
            ${renderBoxField('مقاس القميص:', cleanVal(merged.shirt_size, isBlank), 1, 'ltr', 'center')}
            ${renderBoxField('مقاس غطاء الرأس:', cleanVal(merged.headwear_size, isBlank), 1, 'ltr', 'center')}
            ${renderBoxField('رقم الحذاء:', cleanVal(merged.shoe_size, isBlank), 1, 'ltr', 'center')}
          </tr>
        </table>
      </div>

      <!-- Section 4: البيانات الوظيفية -->
      ${renderSectionBar('البيانات الوظيفية')}
      <div style="border: 1px solid #cbd5e1; border-radius: 5px; padding: 3px 5px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
          <tr>
            ${renderBoxField('الرقم الوظيفي:', cleanVal(merged.job_number || merged.financial_number, isBlank), 1, 'ltr')}
            ${renderBoxField('الوظيفة / الرتبة:', cleanVal(merged.job_title || merged.rank, isBlank), 1)}
            ${renderBoxField('القسم / جهة العمل:', cleanVal(merged.department, isBlank), 2)}
          </tr>
          <tr>
            <td colspan="2" style="padding: 3px 4px; vertical-align: middle;">
              <div style="display: flex; align-items: center; justify-content: space-between; background: #f3f4f6; border: 1px solid #cbd5e1; border-radius: 5px; padding: 2px 7px; min-height: 20px;">
                <span style="font-size: 9.5px; font-weight: 800; color: #1e293b;">الوضع الوظيفي:</span>
                <span>
                  ${renderCheckboxItem('على رأس العمل', isOnDuty)}
                  ${renderCheckboxItem('إجازة', isOnLeave)}
                  ${renderCheckboxItem('موقوف', isSuspended)}
                </span>
              </div>
            </td>
            ${renderBoxField('قرار التعيين:', cleanVal(merged.appointment_decision, isBlank), 1)}
            ${renderBoxField('تاريخ التعيين:', cleanVal(merged.appointment_date, isBlank), 1, 'ltr')}
          </tr>
          <tr>
            ${renderBoxField('تاريخ المباشرة:', cleanVal(merged.start_date, isBlank), 1, 'ltr')}
            ${renderBoxField('قرار آخر ترقية:', cleanVal(merged.last_promotion_decision, isBlank), 2)}
            ${renderBoxField('تاريخ الترقية:', cleanVal(merged.last_promotion_date, isBlank), 1, 'ltr')}
          </tr>
        </table>
      </div>

      <!-- Section 5: البيانات المالية والمصرفية -->
      ${renderSectionBar('البيانات المالية')}
      <div style="border: 1px solid #cbd5e1; border-radius: 5px; padding: 3px 5px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
          <tr>
            ${renderBoxField('الرقم المالي:', cleanVal(merged.financial_number || merged.job_number, isBlank), 1, 'ltr')}
            ${renderBoxField('المرتب الأساسي:', cleanVal(merged.basic_salary, isBlank), 1, 'ltr')}
            ${renderBoxField('اسم المصرف:', cleanVal(merged.bank_name, isBlank), 2)}
          </tr>
          <tr>
            ${renderBoxField('فرع المصرف:', cleanVal(merged.bank_branch, isBlank), 2)}
            ${renderBoxField('رقم الحساب المصرفي:', cleanVal(merged.account_number, isBlank), 2, 'ltr')}
          </tr>
        </table>
      </div>

      <!-- Footer Signatures & Official Stamp Row -->
      <table style="width: 100%; border-collapse: collapse; margin-top: 8px; border-top: 1px dashed #cbd5e1; padding-top: 6px;">
        <tr>
          <td style="width: 34%; text-align: center; padding-top: 6px;">
            <div style="font-size: 9.5px; font-weight: 800; color: #1e293b;">توقيع المنتسب المعني</div>
            <div style="font-size: 9px; color: #64748b; margin-top: 14px;">............................................</div>
          </td>
          <td style="width: 33%; text-align: center; padding-top: 6px;">
            <div style="font-size: 9.5px; font-weight: 800; color: #1e293b;">اعتماد شؤون القوة والأفراد</div>
            <div style="font-size: 9px; color: #64748b; margin-top: 14px;">............................................</div>
          </td>
          <td style="width: 33%; text-align: center; padding-top: 6px;">
            <div style="font-size: 9.5px; font-weight: 800; color: #1e293b;">ختم مديرية أمن أوباري</div>
            <div style="font-size: 9px; color: #64748b; margin-top: 14px;">( ................................ )</div>
          </td>
        </tr>
      </table>

      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 5px; font-size: 8.5px; color: #64748b; font-weight: 700;">
        <span>إصدار 2026 - نموذج معتمد | مديرية أمن أوباري</span>
        <span>تاريخ الطباعة: ${escapeHtml(todayFormatted)}</span>
      </div>
    </div>
  `;
}

export function printInquirySurveyForm({ mode = 'filled', member = {}, formData = {} } = {}) {
  const isBlank = mode === 'blank';
  const title = isBlank
    ? 'استمارة حصر البيانات الشخصية والوظيفية (فارغة)'
    : `استمارة حصر البيانات - ${member?.name || 'منتسب'}`;
  const html = buildInquirySurveyFormHtml({ mode, member, formData });
  printDocumentInIframe(html, title);
}
