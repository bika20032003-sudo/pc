import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  escapeHtml,
  isSafeRasterImageDataUrl,
  isSafeAttachmentDataUrl,
  sanitizePrintableUrl,
  sanitizeCssStyleText,
  sanitizePrintableHtml
} from '../../client/src/utils/htmlSanitizer.js';
import {
  inferAttachmentMime,
  dataUrlToBlobUrl
} from '../../client/src/utils/attachmentStorage.js';
import { createOfficialLetterHtml } from '../../client/src/utils/officialLetterTemplate.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

test('escapeHtml escapes HTML meta-characters safely', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
  const escaped = escapeHtml(`<script>alert("x" & 'y')</script>\``);
  assert.ok(!escaped.includes('<script>'));
  assert.ok(escaped.includes('&lt;script&gt;'));
  assert.ok(escaped.includes('&amp;'));
  assert.ok(escaped.includes('&quot;'));
});

test('isSafeRasterImageDataUrl allows raster images and rejects SVG/HTML/JS URLs', () => {
  assert.equal(isSafeRasterImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeRasterImageDataUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isSafeRasterImageDataUrl('data:image/webp;base64,UklGRg=='), true);
  assert.equal(isSafeRasterImageDataUrl('data:image/gif;base64,R0lGODlh'), true);

  assert.equal(isSafeRasterImageDataUrl('data:image/svg+xml;base64,PHN2Zy8+'), false);
  assert.equal(isSafeRasterImageDataUrl('data:image/svg+xml;utf8,<svg onload=alert(1)>'), false);
  assert.equal(isSafeRasterImageDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), false);
  assert.equal(isSafeRasterImageDataUrl('javascript:alert(1)'), false);
});

test('isSafeAttachmentDataUrl blocks active SVG/HTML/JS payloads while allowing safe attachments', () => {
  assert.equal(isSafeAttachmentDataUrl('data:application/pdf;base64,JVBERi0='), true);
  assert.equal(isSafeAttachmentDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeAttachmentDataUrl('data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,UEsDBBQ='), true);

  assert.equal(isSafeAttachmentDataUrl('data:image/svg+xml;base64,PHN2Zy8+'), false);
  assert.equal(isSafeAttachmentDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), false);
  assert.equal(isSafeAttachmentDataUrl('data:application/javascript;base64,YWxlcnQoMSk='), false);
  assert.equal(isSafeAttachmentDataUrl('javascript:alert(1)'), false);
});

test('sanitizePrintableUrl blocks dangerous schemes and preserves safe URLs', () => {
  assert.equal(sanitizePrintableUrl('javascript:alert(1)', 'href'), '');
  assert.equal(sanitizePrintableUrl('  JaVaScRiPt:alert(1)', 'src'), '');
  assert.equal(sanitizePrintableUrl('vbscript:msgbox(1)', 'href'), '');
  assert.equal(sanitizePrintableUrl('data:text/html,<script>alert(1)</script>', 'src'), '');
  assert.equal(sanitizePrintableUrl('data:image/svg+xml;base64,PHN2Zy8+', 'src'), '');

  assert.equal(sanitizePrintableUrl('data:image/png;base64,iVBORw0KGgo=', 'src'), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(sanitizePrintableUrl('./assets/logo.png', 'src'), './assets/logo.png');
});

test('sanitizeCssStyleText and sanitizePrintableHtml strip active XSS vectors', () => {
  const safeStyle = sanitizeCssStyleText('color: red; background-image: url(javascript:alert(1)); width: expression(alert(1))');
  assert.ok(!/javascript:|expression\s*\(/i.test(safeStyle));

  const dirtyHtml = [
    '<p style="color:#111;width:expression(alert(1))" onclick="alert(1)">نص رسمي آمن</p>',
    '<script>alert("xss")</script>',
    '<iframe src="https://evil.example"></iframe>',
    '<svg onload="alert(1)"><circle r="10"/></svg>',
    '<img src="x" onerror="alert(1)" />',
    '<a href="javascript:alert(1)">رابط</a>',
    '<table><tr><td>بند 1</td></tr></table>'
  ].join('');

  const cleaned = sanitizePrintableHtml(dirtyHtml);
  assert.ok(cleaned.includes('نص رسمي آمن'));
  assert.ok(cleaned.includes('<table>'));
  assert.ok(cleaned.includes('بند 1'));
  assert.ok(!/<script\b/i.test(cleaned));
  assert.ok(!/<iframe\b/i.test(cleaned));
  assert.ok(!/<svg\b/i.test(cleaned));
  assert.ok(!/\bon(?:error|load|click)\s*=/i.test(cleaned));
  assert.ok(!/javascript:/i.test(cleaned));
  assert.ok(!/expression\s*\(/i.test(cleaned));
});

test('createOfficialLetterHtml neutralizes XSS in metadata, QR URL, bodyText, and bodyHtml', () => {
  const html = createOfficialLetterHtml({
    reference: '101/<script>alert("ref")</script>',
    recordNumber: '202"<img src=x onerror=alert(1)>',
    date: '2026-12-17<script>',
    codeNo: 'C-1<b>',
    department: '<script>alert("dept")</script>',
    recipientTitle: 'السيد <img src=x onerror=alert("rcpt")>',
    subject: 'الموضوع <script>alert("subj")</script>',
    replyToReference: 'R-1<svg onload=alert(1)>',
    replyDate: '2026-12-10<script>',
    greeting: 'تحية طيبة<img src=x onerror=alert(1)>',
    bodyText: 'نص <script>alert("bt")</script>',
    bodyHtml: '<p>فقرة آمنة</p><script>alert("bh")</script><img src="x" onerror="alert(9)" />',
    closing: 'والسلام<script>',
    signerName: 'اللواء <script>alert("sig")</script>',
    signerTitle: 'مدير الأمن<svg onload=alert(2)>',
    deptOfficerName: 'رئيس القسم<script>',
    deptOfficerTitle: 'عقيد<img src=x onerror=alert(3)>',
    ccList: ['صورة إلى <script>alert("cc")</script>'],
    editor: 'محرر<script>',
    printer: 'طابع<script>',
    phone: '0910000000<script>',
    email: 'a@b.ly<script>',
    qrCodeUrl: 'javascript:alert("qr")'
  });

  assert.ok(html.includes('فقرة آمنة'));
  assert.ok(html.includes('&lt;script&gt;alert(&quot;subj&quot;)&lt;/script&gt;'));
  assert.ok(html.includes('202&quot;&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<script>alert('));
  assert.ok(!/<img\b[^>]*src\s*=\s*["']?x/i.test(html));
  assert.ok(!/<svg\b/i.test(html));
  assert.ok(!/<[^>]+\bon(?:error|load|click)\s*=/i.test(html));
  assert.ok(!html.includes('javascript:alert("qr")'));
});

test('attachmentStorage blocks SVG/HTML MIME types in inferAttachmentMime and dataUrlToBlobUrl', () => {
  assert.equal(inferAttachmentMime({ name: 'evil.svg', type: 'image/svg+xml' }), '');
  assert.equal(inferAttachmentMime({ name: 'evil.svg', type: 'image/*' }), '');
  assert.equal(inferAttachmentMime({ name: 'page.html', type: 'text/html' }), '');
  assert.equal(inferAttachmentMime({ name: 'doc.pdf', type: '' }), 'application/pdf');
  assert.equal(inferAttachmentMime({ name: 'photo.png', type: '' }), 'image/png');
  assert.equal(
    inferAttachmentMime({ name: 'letter.docx', type: '' }),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );

  const originalCreateObjectURL = globalThis.URL?.createObjectURL;
  let blobCount = 0;
  if (globalThis.URL) {
    globalThis.URL.createObjectURL = () => `blob:test-${++blobCount}`;
  }

  try {
    assert.equal(dataUrlToBlobUrl('data:image/svg+xml;base64,PHN2Zy8+'), '');
    assert.equal(dataUrlToBlobUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), '');
    const pngBlob = dataUrlToBlobUrl('data:image/png;base64,iVBORw0KGgo=');
    const pdfBlob = dataUrlToBlobUrl('data:application/pdf;base64,JVBERi0=');
    assert.ok(pngBlob.startsWith('blob:'));
    assert.ok(pdfBlob.startsWith('blob:'));
  } finally {
    if (globalThis.URL) {
      if (originalCreateObjectURL) {
        globalThis.URL.createObjectURL = originalCreateObjectURL;
      } else {
        delete globalThis.URL.createObjectURL;
      }
    }
  }
});

test('Print helpers and attachment UI components use sanitizers and safe URL checks', () => {
  const printHelper = fs.readFileSync(path.join(repoRoot, 'client/src/utils/printHelper.js'), 'utf8');
  assert.match(printHelper, /sanitizePrintableHtml/);
  assert.match(printHelper, /escapeHtml/);
  assert.match(printHelper, /setAttribute\(\s*['"]sandbox['"]\s*,\s*['"]allow-same-origin allow-modals['"]\s*\)/);
  assert.ok(!/allow-scripts/.test(printHelper));

  const monitoring = fs.readFileSync(path.join(repoRoot, 'client/src/components/MonitoringSection.jsx'), 'utf8');
  assert.match(monitoring, /escapeHtml/);

  const officerCard = fs.readFileSync(path.join(repoRoot, 'client/src/components/OfficerCardModal.jsx'), 'utf8');
  assert.match(officerCard, /escapeHtml/);
  assert.match(officerCard, /sanitizePrintableUrl/);

  const decisions = fs.readFileSync(path.join(repoRoot, 'client/src/components/DecisionsSection.jsx'), 'utf8');
  assert.match(decisions, /isSafeRasterImageDataUrl/);
  assert.ok(!/startsWith\(\s*['"]data:image\/['"]\s*\)/.test(decisions));

  const mail = fs.readFileSync(path.join(repoRoot, 'client/src/components/MailSection.jsx'), 'utf8');
  assert.match(mail, /inferAttachmentMime/);
  assert.match(mail, /normalizeDataUrlMime/);
  assert.match(mail, /isSafeAttachmentDataUrl/);
});
