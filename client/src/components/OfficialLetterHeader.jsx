import React from 'react';
import { MOI_LOGO_BASE64 } from '../utils/logoBase64';

function extractYear(dateStr, refStr) {
  const m1 = String(dateStr || '').match(/(20\d{2})/);
  if (m1) return m1[1];
  const m2 = String(refStr || '').match(/(20\d{2})/);
  if (m2) return m2[1];
  return String(new Date().getFullYear());
}

/**
 * الترويسة الرسمية المعتمدة لطباعة الرسائل فقط (النماذج والرسائل + البريد الصادر)
 */
export default function OfficialLetterHeader({
  headerMoiAr = 'وزارة الداخلية',
  headerMoiEn = 'Ministry of Interior',
  headerDirAr = 'مديرية أمن أوباري',
  headerDirEn = 'Ubari security Directorate',
  subject = '',
  reference = '',
  recordNumber = '',
  date = '',
  qrUrl = '',
  showEmblem = true,
  showQr = true
}) {
  const yearVal = extractYear(date, reference);

  return (
    <div className="a4-letter-header-wrap" style={{ width: '100%', marginBottom: '12px', boxSizing: 'border-box', direction: 'rtl', fontFamily: "'Cairo', sans-serif" }}>
      {/* Row 1: Right Emblem | Center Bilingual Gold-Tint Bars | Left Framed QR */}
      <header
        className="a4-letter-header"
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          gap: '10px',
          marginBottom: '6px',
          boxSizing: 'border-box'
        }}
      >
        {/* Right: Ministry Emblem */}
        <div style={{ width: '86px', flexShrink: 0, textAlign: 'center' }}>
          {showEmblem && (
            <img
              src={MOI_LOGO_BASE64}
              alt="شعار وزارة الداخلية"
              className="emblem-img"
              style={{ width: '82px', height: '82px', objectFit: 'contain', display: 'block', margin: '0 auto' }}
            />
          )}
        </div>

        {/* Center: Two Stacked Cream-Yellow Bilingual Bars with Sharp Drop Shadow */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '7px', minWidth: 0, maxWidth: '100%' }}>
          <div
            style={{
              background: '#fef3c7',
              backgroundImage: 'linear-gradient(180deg, #fefce8 0%, #fef08a 100%)',
              border: '1px solid #d6c584',
              boxShadow: '2px 2px 0px rgba(0, 0, 0, 0.42)',
              padding: '4px 14px',
              width: 'fit-content',
              maxWidth: '100%',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact'
            }}
          >
            <span style={{ fontSize: '16.5px', fontWeight: 900, color: '#000000' }}>
              {headerMoiAr || 'وزارة الداخلية'}
            </span>
            <span style={{ fontSize: '14.5px', fontWeight: 800, color: '#000000', fontFamily: 'Arial, sans-serif', direction: 'ltr' }}>
              {headerMoiEn || 'Ministry of Interior'}
            </span>
          </div>

          <div
            style={{
              background: '#fef3c7',
              backgroundImage: 'linear-gradient(180deg, #fefce8 0%, #fef08a 100%)',
              border: '1px solid #d6c584',
              boxShadow: '2px 2px 0px rgba(0, 0, 0, 0.42)',
              padding: '4px 14px',
              width: 'fit-content',
              maxWidth: '100%',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact'
            }}
          >
            <span style={{ fontSize: '16px', fontWeight: 900, color: '#000000' }}>
              {headerDirAr || 'مديرية أمن أوباري'}
            </span>
            <span style={{ fontSize: '14px', fontWeight: 800, color: '#000000', fontFamily: 'Arial, sans-serif', direction: 'ltr' }}>
              {headerDirEn || 'Ubari security Directorate'}
            </span>
          </div>
        </div>

        {/* Left: Framed QR Code */}
        <div style={{ width: '80px', flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
          {showQr && (
            <div
              className="qr-code-box"
              style={{
                width: '76px',
                height: '76px',
                border: '1.5px solid #000000',
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '2px',
                boxSizing: 'border-box'
              }}
            >
              {qrUrl ? (
                <img src={qrUrl} alt="رمز التحقق QR" className="qr-img" style={{ width: '70px', height: '70px', display: 'block' }} />
              ) : (
                <div className="qr-placeholder" />
              )}
            </div>
          )}
        </div>
      </header>

      {/* Row 2: Subject Line (بخصوص | Subject in blue | Record number under QR) */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '5px 4px',
          borderBottom: '1px dashed #475569',
          boxSizing: 'border-box'
        }}
      >
        <span style={{ fontSize: '14px', fontWeight: 900, color: '#000000', whiteSpace: 'nowrap' }}>
          بخصوص
        </span>
        <span style={{ flex: 1, textAlign: 'center', fontSize: '13.5px', fontWeight: 700, color: '#1d4ed8', lineHeight: 1.45 }}>
          {subject || '....................................................................................................'}
        </span>
        <span style={{ minWidth: '80px', textAlign: 'center', fontSize: '13.5px', fontWeight: 800, color: '#000000', direction: 'ltr' }}>
          {recordNumber || ''}
        </span>
      </div>

      {/* Row 3: Reference / Record / Year / Date Strip with Solid Bold Bottom Border */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '6px 4px 7px 4px',
          borderBottom: '2px solid #000000',
          fontSize: '13.5px',
          fontWeight: 800,
          color: '#000000',
          boxSizing: 'border-box'
        }}
      >
        <span>
          الإشاري/ <span dir="ltr" style={{ unicodeBidi: 'plaintext', marginRight: '4px' }}>{reference || '—'}</span>
        </span>
        <span>
          القيد/ <span dir="ltr" style={{ unicodeBidi: 'plaintext', marginRight: '4px' }}>{recordNumber || '—'}</span>
        </span>
        <span>
          لسنة/ <span dir="ltr" style={{ unicodeBidi: 'plaintext', marginRight: '4px' }}>{yearVal}</span>
        </span>
        <span>
          الموافق/ <span dir="ltr" style={{ unicodeBidi: 'plaintext', marginRight: '6px' }}>{date || ''}</span>
        </span>
      </div>
    </div>
  );
}
