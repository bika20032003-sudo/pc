import React, { useState, useEffect, useRef, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  X,
  Printer,
  FileText,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Building2,
  Calendar,
  MapPin,
  Scale,
  Camera
} from 'lucide-react';
import { MOI_LOGO_BASE64 } from '../utils/logoBase64';
import { printIndictmentSheet } from '../utils/indictmentSheetTemplate';
import {
  findMatchingForceMember,
  resolveLocalOfficerPhoto,
  fetchRemoteOfficerPhoto,
  saveOfficerPhotoEverywhere,
  compressImageToDataUrl,
  isOfficerPhotoCacheStale
} from '../utils/forcePhotoHelper';

export default function IndictmentSheetModal({
  member = {},
  penalty = null,
  forceMembers = [],
  onClose
}) {
  if (!member && !penalty) return null;

  const matchedMember = useMemo(
    () => findMatchingForceMember({ member, penalty, forceMembers }),
    [member, penalty, forceMembers]
  );

  // Resolved Identifiers
  const accusedName = penalty?.FullName || matchedMember?.name || member?.name || '---';
  const militaryId =
    penalty?.MilitaryNumber ||
    matchedMember?.military_number ||
    penalty?.JobNumber ||
    matchedMember?.financial_number ||
    matchedMember?.job_number ||
    member?.financial_number ||
    member?.job_number ||
    matchedMember?.national_id ||
    member?.national_id ||
    '---';
  const officerRank = matchedMember?.rank || matchedMember?.job_title || member?.rank || penalty?.EmployeeCategory || matchedMember?.type || member?.type || 'غير محدد';
  const defaultWorkEntity =
    penalty?.DepartmentName ||
    penalty?.department ||
    matchedMember?.department ||
    member?.department ||
    'مديرية أمن أوباري';
  const resolvedMemberId = matchedMember?.id || member?.id || null;

  const [officerPhoto, setOfficerPhoto] = useState(() =>
    resolveLocalOfficerPhoto({ member, matchedMember, penalty })
  );
  const photoInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    const serverHasPhoto = matchedMember?.has_photo === undefined && member?.has_photo === undefined
      ? true
      : Boolean(matchedMember?.has_photo || matchedMember?.photo || member?.has_photo || member?.photo);
    const verStamp = matchedMember?.updated_at || member?.updated_at || '';
    const stale = resolvedMemberId ? isOfficerPhotoCacheStale(resolvedMemberId, verStamp, serverHasPhoto) : false;
    const local = stale
      ? (matchedMember?.photo || member?.photo || '')
      : resolveLocalOfficerPhoto({ member, matchedMember, penalty });
    setOfficerPhoto(local);

    if (resolvedMemberId && serverHasPhoto && (!local || stale)) {
      fetchRemoteOfficerPhoto(resolvedMemberId, verStamp).then((remote) => {
        if (active) {
          setOfficerPhoto(remote || '');
        }
      });
    }
    return () => {
      active = false;
    };
  }, [member, matchedMember, penalty, resolvedMemberId]);

  const handlePhotoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (dataUrl) {
        setOfficerPhoto(dataUrl);
        if (resolvedMemberId) {
          await saveOfficerPhotoEverywhere({ memberId: resolvedMemberId, photoDataUrl: dataUrl });
        }
      }
    } catch (_) { }
  };

  // Form Fields State
  const [incidentDate, setIncidentDate] = useState(
    penalty?.PenaltyDate || penalty?.penalty_date || new Date().toISOString().slice(0, 10)
  );
  const [workEntity, setWorkEntity] = useState(defaultWorkEntity);
  useEffect(() => {
    setWorkEntity(defaultWorkEntity);
  }, [defaultWorkEntity]);
  const [incidentLocation, setIncidentLocation] = useState('أوباري');
  const [charge, setCharge] = useState(
    penalty?.Reason || 'غياب عن العمل'
  );
  const [verdict, setVerdict] = useState(
    penalty?.PenaltyType ? `${penalty.PenaltyType}${penalty.DeductionDays > 0 ? ` (${penalty.DeductionDays} أيام)` : ''}` : 'خصم مالي'
  );
  const [trialDate, setTrialDate] = useState('');
  const [trialLocation, setTrialLocation] = useState('مديرية أمن أوباري');
  const [approverName, setApproverName] = useState('');
  const [approverRank, setApproverRank] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const trialDateInputRef = useRef(null);

  const formatTrialDateDisplay = (dateStr) => {
    if (!dateStr || !dateStr.includes('-')) return dateStr || '..... / ..... / 202 م';
    const [y, m, d] = dateStr.split('-');
    return `${d} / ${m} / ${y} م`;
  };

  // Generate QR Code for verification
  useEffect(() => {
    const qrData = `وزارة الداخلية - مديرية أمن أوباري\nصحيفة اتهام للمحاكمات الموجزة\nالمتهم: ${accusedName}\nالرقم: ${militaryId}\nجهة العمل: ${workEntity}\nالتهمة: ${charge}\nالحكم: ${verdict}\nالتاريخ: ${incidentDate}`;
    QRCode.toDataURL(qrData, { width: 140, margin: 1 })
      .then(url => setQrCodeUrl(url))
      .catch(err => console.error('QR generation error:', err));
  }, [accusedName, militaryId, workEntity, charge, verdict, incidentDate]);

  // Dedicated Print Trigger
  const handlePrint = () => {
    printIndictmentSheet({
      member: {
        ...(matchedMember || member || {}),
        rank: officerRank,
        department: workEntity,
        photo: officerPhoto
      },
      penalty: penalty || {
        FullName: accusedName,
        MilitaryNumber: militaryId,
        DepartmentName: workEntity,
        Reason: charge,
        PenaltyType: verdict,
        PenaltyDate: incidentDate
      },
      qrCodeUrl,
      customFields: {
        workEntity,
        incidentDate,
        incidentLocation,
        charge,
        verdict,
        trialDate: trialDate ? formatTrialDateDisplay(trialDate) : '..... / ..... / 202 م',
        trialLocation,
        approverName,
        approverRank
      }
    });
  };

  return (
    <div
      className="moi-modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(5px)',
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        direction: 'rtl',
        fontFamily: "'Cairo', sans-serif"
      }}
      onClick={onClose}
    >
      <div
        className="moi-modal-container"
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '920px',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1.5px solid #cbd5e1',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header Bar */}
        <div
          style={{
            background: 'linear-gradient(135deg, #1e3a8a 0%, #0a192f 100%)',
            color: '#ffffff',
            padding: '14px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '2px solid #d4af37'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.2)',
                border: '1px solid #ef4444',
                color: '#f87171',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Scale size={20} />
            </div>
            <div>
              <div style={{ fontSize: '16px', fontWeight: 900 }}>
                صحيفة اتهام للمحاكمات الموجزة
              </div>
              <div style={{ fontSize: '11.5px', color: '#93c5fd', fontWeight: 600 }}>
                المتهم: {accusedName} | الرقم: {militaryId} | مديرية أمن أوباري
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              style={{
                background: isEditing ? '#f59e0b' : 'rgba(255, 255, 255, 0.12)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                padding: '6px 14px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.2s'
              }}
            >
              <Edit3 size={14} />
              <span>{isEditing ? 'معاينة الصحيفة' : 'تعديل البيانات'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              style={{
                background: 'linear-gradient(135deg, #b91c1c 0%, #dc2626 100%)',
                color: '#ffffff',
                border: 'none',
                padding: '6px 16px',
                borderRadius: '8px',
                fontSize: '12.5px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 8px rgba(185, 28, 28, 0.4)'
              }}
            >
              <Printer size={15} />
              <span>طباعة الصحيفة (A4)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'rgba(255, 255, 255, 0.1)',
                border: 'none',
                color: '#ffffff',
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              title="إغلاق"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div style={{ overflowY: 'auto', padding: '24px', flex: 1, background: '#f8fafc' }}>
          
          {/* Optional Editing Drawer */}
          {isEditing && (
            <div
              style={{
                background: '#ffffff',
                border: '1.5px solid #bfdbfe',
                borderRadius: '12px',
                padding: '16px 20px',
                marginBottom: '20px',
                boxShadow: '0 2px 8px rgba(30, 58, 138, 0.06)'
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#1e3a8a', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Edit3 size={15} />
                <span>تخصيص بنود ومحاكمة صحيفة الاتهام:</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>جهة العمل</label>
                  <input
                    type="text"
                    value={workEntity}
                    onChange={(e) => setWorkEntity(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>مكان الواقعة</label>
                  <input
                    type="text"
                    value={incidentLocation}
                    onChange={(e) => setIncidentLocation(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>تاريخ الواقعة</label>
                  <input
                    type="date"
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>التهمة والمادة القانونية</label>
                  <input
                    type="text"
                    value={charge}
                    onChange={(e) => setCharge(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>الحكم / الإجراء</label>
                  <input
                    type="text"
                    value={verdict}
                    onChange={(e) => setVerdict(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>تاريخ المحاكمة</label>
                  <input
                    type="date"
                    value={trialDate}
                    onChange={(e) => setTrialDate(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>مكان المحاكمة</label>
                  <input
                    type="text"
                    value={trialLocation}
                    onChange={(e) => setTrialLocation(e.target.value)}
                    placeholder="...................."
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>اسم معتمد المحاكمة (اختياري)</label>
                  <input
                    type="text"
                    value={approverName}
                    onChange={(e) => setApproverName(e.target.value)}
                    placeholder="يترك فارغاً للنقط ..........."
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>رتبة معتمد المحاكمة (اختياري)</label>
                  <input
                    type="text"
                    value={approverRank}
                    onChange={(e) => setApproverRank(e.target.value)}
                    placeholder="يترك فارغاً للنقط ..........."
                    style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700 }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Authentic Document Canvas matching 100% Screenshot */}
          <div
            className="indictment-sheet-page orientation-landscape"
            style={{
              background: '#ffffff',
              border: '2px solid #94a3b8',
              borderRadius: '8px',
              padding: '24px 30px',
              boxShadow: '0 4px 15px rgba(0, 0, 0, 0.05)',
              color: '#0f172a',
              width: '100%',
              boxSizing: 'border-box'
            }}
          >
            {/* Top Sovereign Header (Strict Fixed Table - Zero Overlap) */}
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', marginBottom: '8px', direction: 'rtl', border: 'none' }}>
              <colgroup>
                <col style={{ width: '31%' }} />
                <col style={{ width: '38%' }} />
                <col style={{ width: '31%' }} />
              </colgroup>
              <tbody>
                <tr>
                  {/* Right (Col 1 in RTL): Ministry Title with Logo */}
                  <td style={{ textAlign: 'right', verticalAlign: 'middle', padding: '0 4px', border: 'none', overflow: 'hidden' }}>
                    <table style={{ borderCollapse: 'collapse', border: 'none', margin: 0, direction: 'rtl' }}>
                      <tbody>
                        <tr>
                          <td style={{ verticalAlign: 'middle', paddingLeft: '10px', border: 'none' }}>
                            <img
                              src={MOI_LOGO_BASE64}
                              alt="شعار وزارة الداخلية"
                              style={{ width: '56px', height: '56px', objectFit: 'contain', display: 'block' }}
                            />
                          </td>
                          <td style={{ verticalAlign: 'middle', border: 'none', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ fontSize: '15px', fontWeight: 900, color: '#1e3a8a', lineHeight: 1.35, letterSpacing: '0.2px' }}>وزارة الــداخــلــيــة</div>
                            <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>مديرية أمن أوباري</div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>

                  {/* Center (Col 2 in RTL): Red Bordered Title Box */}
                  <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: '0 4px', border: 'none' }}>
                    <div
                      style={{
                        display: 'inline-block',
                        border: '2.5px solid #b91c1c',
                        borderRadius: '10px',
                        padding: '7px 22px',
                        background: '#ffffff',
                        boxShadow: '0 1px 4px rgba(185, 28, 28, 0.08)'
                      }}
                    >
                      <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 900, color: '#b91c1c', letterSpacing: '0.5px', whiteSpace: 'nowrap', lineHeight: 1.25 }}>
                        صحـيـفـة اتـهـام لـلـمـحـاكـمـات الـمـوجـزة
                      </h2>
                    </div>
                  </td>

                  {/* Left (Col 3 in RTL): Photo Box & QR Code */}
                  <td style={{ textAlign: 'left', verticalAlign: 'middle', padding: '0 4px', border: 'none' }}>
                    <table style={{ borderCollapse: 'collapse', border: 'none', marginRight: 'auto', marginLeft: 0, direction: 'ltr' }}>
                      <tbody>
                        <tr>
                          {/* Photo Box (Auto-loaded from Force Profile + clickable to upload/sync) */}
                          <td style={{ verticalAlign: 'middle', paddingRight: '12px', border: 'none' }}>
                            <input
                              ref={photoInputRef}
                              type="file"
                              accept="image/*"
                              style={{ display: 'none' }}
                              onChange={handlePhotoFileChange}
                            />
                            <div
                              onClick={() => photoInputRef.current?.click()}
                              title={officerPhoto ? 'تم جلب الصورة تلقائياً من الملف الشخصي — انقر لتغيير الصورة' : 'لا توجد صورة في الملف الشخصي — انقر لإدراج صورة وحفظها'}
                              style={{
                                width: '76px',
                                height: '96px',
                                border: '1.5px solid #d97706',
                                borderRadius: '6px',
                                background: '#fafafa',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden',
                                cursor: 'pointer',
                                position: 'relative'
                              }}
                            >
                              {officerPhoto ? (
                                <img src={officerPhoto} alt={accusedName} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              ) : (
                                <>
                                  <Camera size={18} color="#d97706" style={{ marginBottom: '4px' }} />
                                  <span style={{ color: '#64748b', fontSize: '12px', fontWeight: 800 }}>صورة</span>
                                  <span style={{ color: '#94a3b8', fontSize: '9.5px', fontWeight: 700, marginTop: '2px' }}>اضغط للإرفاق</span>
                                </>
                              )}
                            </div>
                          </td>

                          {/* QR Code */}
                          <td style={{ verticalAlign: 'middle', border: 'none' }}>
                            {qrCodeUrl ? (
                              <div style={{ width: '72px', height: '72px', padding: '2px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <img src={qrCodeUrl} alt="QR Code" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                              </div>
                            ) : (
                              <div style={{ width: '72px', height: '72px', border: '1px dashed #cbd5e1', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: '#94a3b8' }}>
                                QR
                              </div>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Double Divider Line */}
            <div style={{ borderTop: '3px double #000000', margin: '10px 0 20px 0' }} />

            {/* Main Charge Table */}
            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1.5px solid #000000', marginBottom: '45px', tableLayout: 'fixed' }}>
              <thead>
                <tr style={{ background: '#cbd5e1', color: '#0f172a' }}>
                  <th style={{ border: '1.5px solid #000000', padding: '9px 4px', fontSize: '13px', fontWeight: 900, textAlign: 'center', width: '10%' }}>الرقم</th>
                  <th style={{ border: '1.5px solid #000000', padding: '9px 4px', fontSize: '13px', fontWeight: 900, textAlign: 'center', width: '12%' }}>الرتبة / الصفة</th>
                  <th style={{ border: '1.5px solid #000000', padding: '9px 6px', fontSize: '14px', fontWeight: 900, textAlign: 'center', width: '20%' }}>اسم المتهم</th>
                  <th style={{ border: '1.5px solid #000000', padding: '9px 4px', fontSize: '13px', fontWeight: 900, textAlign: 'center', width: '14%' }}>جهة العمل</th>
                  <th style={{ border: '1.5px solid #000000', padding: '9px 4px', fontSize: '13px', fontWeight: 900, textAlign: 'center', width: '15%' }}>تاريخ ومكان الواقعة</th>
                  <th style={{ border: '1.5px solid #000000', padding: '9px 6px', fontSize: '13px', fontWeight: 900, textAlign: 'center', width: '16%' }}>التهمة والمادة القانونية</th>
                  <th style={{ border: '1.5px solid #000000', padding: '9px 4px', fontSize: '13px', fontWeight: 900, textAlign: 'center', width: '13%' }}>الحكم / الإجراء</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ border: '1.5px solid #000000', padding: '20px 6px', textAlign: 'center', fontSize: '14px', fontWeight: 900, fontFamily: 'monospace' }}>
                    {militaryId}
                  </td>
                  <td style={{ border: '1.5px solid #000000', padding: '20px 6px', textAlign: 'center', fontSize: '13px', fontWeight: 800 }}>
                    {officerRank}
                  </td>
                  <td style={{ border: '1.5px solid #000000', padding: '20px 8px', textAlign: 'center', fontSize: '15.5px', fontWeight: 900, color: '#dc2626' }}>
                    {accusedName}
                  </td>
                  <td style={{ border: '1.5px solid #000000', padding: '20px 6px', textAlign: 'center', fontSize: '12.5px', fontWeight: 800, color: '#1e3a8a' }}>
                    {workEntity}
                  </td>
                  <td style={{ border: '1.5px solid #000000', padding: '20px 6px', textAlign: 'center', fontSize: '13px', fontWeight: 700 }}>
                    {incidentLocation} - {incidentDate}
                  </td>
                  <td style={{ border: '1.5px solid #000000', padding: '20px 8px', textAlign: 'center', fontSize: '13px', fontWeight: 800, color: '#334155' }}>
                    {charge}
                  </td>
                  <td style={{ border: '1.5px solid #000000', padding: '20px 6px', textAlign: 'center', fontSize: '13.5px', fontWeight: 900, color: '#0f172a' }}>
                    {verdict}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Bottom Row: Signatures on Right + Trial Schedule on Left */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '25px', tableLayout: 'fixed', border: 'none' }}>
              <tbody>
                <tr>
                  {/* Right (First TD in RTL): اعتماد المحاكمة */}
                  <td style={{ verticalAlign: 'bottom', width: '50%', textAlign: 'right', paddingRight: '15px', border: 'none' }}>
                    <div style={{ display: 'inline-block', textAlign: 'right', lineHeight: '2.1', fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                      <div style={{ fontSize: '15px', fontWeight: 900, color: '#000000', textDecoration: 'underline', marginBottom: '2px' }}>
                        اعتماد المحاكمة
                      </div>
                      <div>الاسم : {approverName || '........................................'}</div>
                      <div>الرتبة : {approverRank || '........................................'}</div>
                      <div>التوقيع : ........................................</div>
                    </div>
                  </td>

                  {/* Left (Second TD in RTL): Trial Schedule Box */}
                  <td style={{ verticalAlign: 'bottom', width: '50%', textAlign: 'left', paddingLeft: '15px', border: 'none' }}>
                    <table style={{ borderCollapse: 'collapse', border: '1.5px solid #000000', width: '300px', fontSize: '12.5px', marginRight: 'auto', marginLeft: 0 }}>
                      <tbody>
                        <tr>
                          <td style={{ border: '1.5px solid #000000', padding: '7px 10px', background: '#f8fafc', fontWeight: 800, width: '42%', textAlign: 'center' }}>
                            تاريخ المحاكمة
                          </td>
                          <td
                            onClick={() => {
                              if (trialDateInputRef.current) {
                                try {
                                  trialDateInputRef.current.showPicker();
                                } catch {
                                  trialDateInputRef.current.focus();
                                  trialDateInputRef.current.click();
                                }
                              }
                            }}
                            style={{ border: '1.5px solid #000000', padding: '7px 10px', textAlign: 'center', fontWeight: 700, cursor: 'pointer', position: 'relative' }}
                            title="انقر لاختيار تاريخ المحاكمة من التقويم"
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                              <span style={{ direction: 'ltr', fontWeight: 800, color: trialDate ? '#0f172a' : '#64748b' }}>
                                {trialDate ? formatTrialDateDisplay(trialDate) : '..... / ..... / 202 م'}
                              </span>
                              <Calendar size={14} color="#1e3a8a" />
                              <input
                                ref={trialDateInputRef}
                                type="date"
                                value={trialDate}
                                onChange={(e) => setTrialDate(e.target.value)}
                                style={{
                                  position: 'absolute',
                                  opacity: 0,
                                  width: '100%',
                                  height: '100%',
                                  inset: 0,
                                  cursor: 'pointer'
                                }}
                              />
                            </div>
                          </td>
                        </tr>
                        <tr>
                          <td style={{ border: '1.5px solid #000000', padding: '7px 10px', background: '#f8fafc', fontWeight: 800, textAlign: 'center' }}>
                            مكان المحاكمة
                          </td>
                          <td style={{ border: '1.5px solid #000000', padding: '7px 10px', textAlign: 'center', fontWeight: 700 }}>
                            {trialLocation}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>

          </div>
        </div>

        {/* Modal Bottom Actions */}
        <div
          style={{
            padding: '12px 24px',
            background: '#ffffff',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 700 }}>
            معتمدة رسمياً وفق نموذج صحائف الاتهام للمحاكمات الموجزة - وزارة الداخلية دولة ليبيا
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={handlePrint}
              style={{
                background: '#b91c1c',
                color: '#ffffff',
                border: 'none',
                padding: '8px 18px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Printer size={15} />
              <span>طباعة المستند الرسمي</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                padding: '8px 18px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              إغلاق
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
