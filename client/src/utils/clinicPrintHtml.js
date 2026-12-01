function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const CLINIC_BLANK_ROWS_COUNT = 10;

export function buildEmptyClinicRow(index = 0) {
  return {
    row_order: index + 1,
    force_member_id: null,
    patient_number: '',
    rank_title: '',
    full_name: '',
    is_at_work: '',
    is_guilty: '',
    illness: '',
    doctor_notes: ''
  };
}

export function normalizeFormRows(patients = [], minRows = CLINIC_BLANK_ROWS_COUNT) {
  const list = Array.isArray(patients)
    ? patients.map((p, idx) => ({
        row_order: idx + 1,
        force_member_id: p?.force_member_id ? Number(p.force_member_id) : null,
        patient_number: String(p?.patient_number ?? ''),
        rank_title: String(p?.rank_title ?? ''),
        full_name: String(p?.full_name ?? ''),
        is_at_work: String(p?.is_at_work ?? ''),
        is_guilty: String(p?.is_guilty ?? ''),
        illness: String(p?.illness ?? ''),
        doctor_notes: String(p?.doctor_notes ?? '')
      }))
    : [];

  while (list.length < minRows) {
    list.push(buildEmptyClinicRow(list.length));
  }
  return list;
}

/**
 * يبني نموذج ورقة العيادة الرسمي (ن ش / 128) للطباعة الأفقية A4 Landscape
 * مطابق تماماً للنموذج الورقي المعتمد بوزارة الداخلية
 */
export function buildClinicForm128PrintHtml(sheet = {}) {
  const rows = normalizeFormRows(sheet.patients, CLINIC_BLANK_ROWS_COUNT);
  const unitName = escapeHtml(sheet.unit_name || '');
  const dateDay = escapeHtml(sheet.date_day || '');
  const dateMonth = escapeHtml(sheet.date_month || '');
  const dateYear = escapeHtml(sheet.date_year || '');
  const dutyOfficer = escapeHtml(sheet.duty_officer_signature || '');
  const receiveHour = escapeHtml(sheet.certificate_receive_hour || '');
  const doctorSig = escapeHtml(sheet.doctor_signature || '');

  const rowsHtml = rows
    .map(
      (r) => `
        <tr>
          <td class="c-num">${escapeHtml(r.patient_number)}</td>
          <td class="c-rank">${escapeHtml(r.rank_title)}</td>
          <td class="c-name">${escapeHtml(r.full_name)}</td>
          <td class="c-work">${escapeHtml(r.is_at_work)}</td>
          <td class="c-guilty">${escapeHtml(r.is_guilty)}</td>
          <td class="c-illness">${escapeHtml(r.illness)}</td>
          <td class="c-notes">${escapeHtml(r.doctor_notes)}</td>
        </tr>`
    )
    .join('');

  return `
    <div class="orientation-landscape clinic-128-print-sheet" dir="rtl">
      <style>
        @page {
          size: A4 landscape;
          margin: 8mm 10mm;
        }
        .clinic-128-print-sheet {
          width: 100%;
          max-width: 277mm;
          margin: 0 auto;
          background: #ffffff;
          color: #000000;
          font-family: 'Amiri', 'Noto Naskh Arabic', 'Cairo', serif;
          direction: rtl;
          box-sizing: border-box;
          padding: 4mm 5mm;
        }
        .clinic-top-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 2px;
        }
        .clinic-form-code {
          font-family: 'Cairo', Arial, sans-serif;
          font-size: 13px;
          font-weight: 800;
          color: #000000;
          min-width: 90px;
          text-align: right;
        }
        .clinic-ministry-center {
          text-align: center;
          flex: 1;
        }
        .clinic-ministry-title {
          font-family: 'Scheherazade New', 'Amiri', serif;
          font-size: 32px;
          font-weight: 700;
          line-height: 1.15;
          color: #000000;
          margin: 0;
        }
        .clinic-sheet-subtitle {
          font-family: 'Cairo', 'Amiri', serif;
          font-size: 23px;
          font-weight: 900;
          color: #000000;
          margin: 4px 0 8px;
          letter-spacing: 0.4px;
        }
        .clinic-meta-line {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 18px;
          margin-bottom: 10px;
          font-family: 'Cairo', 'Amiri', sans-serif;
          font-size: 14px;
          font-weight: 700;
        }
        .clinic-unit-dotted {
          flex: 1;
          border-bottom: 1.5px dotted #000000;
          min-height: 22px;
          padding: 0 8px 2px;
          font-size: 14px;
          font-weight: 700;
          color: #000000;
        }
        .clinic-date-block {
          display: inline-flex;
          align-items: baseline;
          gap: 6px;
          white-space: nowrap;
          font-size: 14px;
          font-weight: 800;
        }
        .clinic-date-slot {
          display: inline-block;
          min-width: 24px;
          text-align: center;
          font-weight: 700;
        }
        .clinic-year-ltr {
          direction: ltr;
          unicode-bidi: isolate;
          display: inline-flex;
          align-items: baseline;
          font-weight: 800;
        }
        .clinic-128-table {
          width: 100%;
          border-collapse: collapse;
          border: 1.8px solid #000000;
          table-layout: fixed;
          font-family: 'Cairo', Arial, sans-serif;
        }
        .clinic-128-table th,
        .clinic-128-table td {
          border: 1.25px solid #000000;
          padding: 5px 7px;
          color: #000000;
          vertical-align: middle;
          word-break: break-word;
        }
        .clinic-128-table thead th {
          font-size: 13.5px;
          font-weight: 800;
          text-align: center;
          height: 36px;
          background: #ffffff;
        }
        .clinic-128-table tbody td {
          font-size: 12.5px;
          font-weight: 600;
          height: 34px;
          text-align: center;
        }
        .clinic-128-table tbody td.c-name,
        .clinic-128-table tbody td.c-illness,
        .clinic-128-table tbody td.c-notes {
          text-align: right;
        }
        .clinic-footer-line {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 14px;
          margin-top: 16px;
          font-family: 'Cairo', 'Amiri', sans-serif;
          font-size: 12.5px;
          font-weight: 800;
          color: #000000;
        }
        .clinic-footer-item {
          display: flex;
          align-items: baseline;
          gap: 6px;
          flex: 1;
          white-space: nowrap;
        }
        .clinic-footer-fill {
          flex: 1;
          border-bottom: 1.5px dotted #000000;
          min-height: 18px;
          padding: 0 4px 1px;
          font-weight: 700;
          text-align: center;
        }
      </style>

      <div class="clinic-top-row">
        <div class="clinic-form-code">ن ش / 128</div>
        <div class="clinic-ministry-center">
          <div class="clinic-ministry-title">وِزَارَةُ الدَّاخِلِيَّة</div>
          <div class="clinic-sheet-subtitle">ورقـــــة عيـــــــادة</div>
        </div>
        <div style="min-width: 90px;"></div>
      </div>

      <div class="clinic-meta-line">
        <div class="clinic-unit-dotted">${unitName}</div>
        <div class="clinic-date-block">
          <span>التاريخ:</span>
          <span class="clinic-date-slot">${dateDay}</span>
          <span>/</span>
          <span class="clinic-date-slot">${dateMonth}</span>
          <span>/</span>
          <span class="clinic-year-ltr">20${dateYear}</span>
        </div>
      </div>

      <table class="clinic-128-table">
        <thead>
          <tr>
            <th style="width: 6.5%;">الرقم</th>
            <th style="width: 9.5%;">الرتبة</th>
            <th style="width: 21%;">الإسم بالكامل</th>
            <th style="width: 11%;">إذا كان بالعمل</th>
            <th style="width: 11%;">إذا كان مذنباً</th>
            <th style="width: 16%;">المرض</th>
            <th style="width: 25%;">ملاحظات الطبيب وإختصاصاته</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="clinic-footer-line">
        <div class="clinic-footer-item" style="flex: 1.1;">
          <span>توقيع المسؤول أو ضابط الخفر /</span>
          <span class="clinic-footer-fill">${dutyOfficer}</span>
        </div>
        <div class="clinic-footer-item" style="flex: 1.1;">
          <span>ساعة استلام الشهادة من المركز /</span>
          <span class="clinic-footer-fill">${receiveHour}</span>
        </div>
        <div class="clinic-footer-item" style="flex: 0.85;">
          <span>توقيع الطبيب /</span>
          <span class="clinic-footer-fill">${doctorSig}</span>
        </div>
      </div>
    </div>
  `;
}
