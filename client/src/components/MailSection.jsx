import React, { useState, useEffect, useMemo, useRef } from 'react';
import QRCode from 'qrcode';
import {
  Mail,
  Send,
  Inbox,
  Printer,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  FileCheck,
  Eye,
  Edit,
  Trash2,
  Calendar,
  Building2,
  User,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  Download,
  Share2,
  Paperclip,
  Check,
  Shield,
  Phone,
  RefreshCw,
  Save,
  Bold,
  Italic,
  Underline,
  AlignRight,
  AlignCenter,
  AlignJustify,
  Type,
  Sparkles,
  RotateCcw,
  Columns
} from 'lucide-react';
import ForceNameAutocomplete from './ForceNameAutocomplete';
import initialReferredMail from '../data/referred_mail_data.json';
import { printDocumentInIframe } from '../utils/printHelper';
import { MOI_LOGO_BASE64 } from '../utils/logoBase64';
import { createOfficialLetterHtml } from '../utils/officialLetterTemplate';
import { isSafeAttachmentDataUrl } from '../utils/htmlSanitizer';
import { inferAttachmentMime, normalizeDataUrlMime } from '../utils/attachmentStorage';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { useResumeSync } from '../utils/useResumeSync';
import { getCurrentActorName } from '../utils/clientAudit';
import { normalizeArabicText } from '../utils/arabicUtils';
import { useBulkSelection, executeBulkDelete, BulkSelectionBar } from './BulkSelectionBar';
import { OFFICIAL_EDITOR_FONTS, OFFICIAL_CONTACT_DEFAULTS, resolveOfficialPhone, resolveOfficialEmail } from '../utils/editorFonts';
import RichBodyWithTablesEditor from './RichBodyWithTablesEditor';
import LetterBodyRenderer from './LetterBodyRenderer';
import OfficialLetterHeader from './OfficialLetterHeader';

// Default initial Outgoing Mail matching Image 1 & Image 3
const INITIAL_OUTGOING_MAIL = [
  {
    id: 1,
    code_no: '2026-002',
    record_number: '1',
    reference: '12/2026',
    reply_to_reference: '1.2/2026',
    reply_date: '10/10/2026',
    recipient: 'آمر المنطقة العسكرية الجنوبية',
    recipient_title: 'إلى السيد / آمر المنطقة العسكرية الجنوبية',
    date: '11/10/2026',
    subject: 'التنسيق الأمني وتسيير الدوريات بالمنطقة الجنوبية وتأمين مداخل مدينة أوباري',
    delivery_method: 'إلكتروني (منظومة/إيميل)',
    sender_employee: 'عبدالصمد',
    editor_employee: 'عبدالصمد',
    print_employee: 'عبدالصمد',
    status: 'delivered', // 'delivered' = تم التسليم (مغلق), 'pending' = قيد الإرسال, 'action_required'
    attachment_name: 'مذكرة_تنسيق_رسمية.pdf',
    greeting_1: 'بعد التحيـــــة والســــلام ،،،',
    greeting_2: 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد',
    prayer_line: 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',
    letter_body: 'إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة.',
    show_stamp: true,
    show_signature: true,
    show_qr: true,
    cc_list: [
      'السيد / وكيل وزارة الداخلية',
      'معالي / وزير الداخلية',
      'آمر المنطقة العسكرية الجنوبية',
      'المساعد للشؤون الأمنية',
      'الغرفة الأمنية المشتركة',
      'الإدارة العامة للتفتيش والمتابعة'
    ],
    signer_name: 'لواء / موسى سعد محمد البدين',
    signer_title: 'مدير مديرية أمن أوباري',
    phone: OFFICIAL_CONTACT_DEFAULTS.phone,
    email: OFFICIAL_CONTACT_DEFAULTS.email,
    created_at: '2026-10-11T10:30:00'
  },
  {
    id: 2,
    code_no: '2026-001',
    record_number: '150',
    reference: '10/2026',
    reply_to_reference: '',
    reply_date: '',
    recipient: 'مدير الإدارة العامة للتفتيش والمتابعة',
    recipient_title: 'إلى السيد / مدير الإدارة العامة للتفتيش والمتابعة',
    date: '08/10/2026',
    subject: 'إحالة التتقرير الشهري لضبطيات الدوريات ومراكز الشرطة بالمديرية',
    delivery_method: 'يدوي / ورقي',
    sender_employee: 'عبدالصمد',
    editor_employee: 'عبدالصمد',
    print_employee: 'عبدالصمد',
    status: 'delivered',
    attachment_name: 'تقرير_شهري_أكتوبر.pdf',
    greeting_1: 'بعد التحيـــــة والســــلام ،،،',
    greeting_2: 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد',
    prayer_line: 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',
    letter_body: 'نحيل إليكم طيه كشف التقرير الأمني الدوري لمديرية أمن أوباري، المتضمن كافة المحاضر والضبطيات ومناوبات الأجهزة الأمنية لشهر أكتوبر 2026م للتفضل بالاطلاع.',
    show_stamp: true,
    show_signature: true,
    show_qr: true,
    cc_list: [
      'السيد / وكيل وزارة الداخلية',
      'المساعد للشؤون الأمنية'
    ],
    signer_name: 'لواء / موسى سعد محمد البدين',
    signer_title: 'مدير مديرية أمن أوباري',
    phone: OFFICIAL_CONTACT_DEFAULTS.phone,
    email: OFFICIAL_CONTACT_DEFAULTS.email,
    created_at: '2026-10-08T09:15:00'
  }
];

// Default initial Incoming Mail matching Image 2
const INITIAL_INCOMING_MAIL = [
  {
    id: 1,
    incoming_reference: '1.2/2026',
    linked_reference: '12/2026',
    source_entity: 'آمر المنطقة العسكرية الجنوبية',
    date: '10/10/2026',
    time: '11:45',
    subject: 'طلب تنسيق مشترك بخصوص تأمين النقاط والمراكز الحيوية',
    receive_method: 'مناولة باليد (مراسل)',
    receiver_employee: 'عبدالصمد',
    status: 'replied', // 'in_progress' = تحت الإجراء, 'replied' = تم الرد والمتابعة, 'archived'
    attachment_name: 'كتاب_عسكري_وارد_1_2.pdf',
    created_at: '2026-10-10T11:45:00'
  },
  {
    id: 2,
    incoming_reference: '77/م.و/2026',
    linked_reference: '',
    source_entity: 'مكتب وكيل وزارة الداخلية للشؤون الفنية',
    date: '05/10/2026',
    time: '09:30',
    subject: 'تعليمات عاجلة بشأن جاهزية الاتصالات اللاسلكية والغرف المشتركة',
    receive_method: 'بريد إلكتروني رسمي',
    receiver_employee: 'عبدالصمد',
    status: 'in_progress',
    attachment_name: 'تعليمات_وكيل_الوزارة.pdf',
    created_at: '2026-10-05T09:30:00'
  }
];

// Security entities quick suggestions list
const ENTITY_SUGGESTIONS = [
  'السيد / آمر المنطقة العسكرية الجنوبية',
  'معالي / وزير الداخلية',
  'السيد / وكيل وزارة الداخلية',
  'المساعد للشؤون الأمنية - مديرية أمن أوباري',
  'الغرفة الأمنية المشتركة بالجنوب',
  'الإدارة العامة للتفتيش والمتابعة',
  'مركز شرطة أوباري المدينة',
  'مركز شرطة بنت بيه',
  'مركز شرطة الغريفة',
  'إدارة شؤون المرور والتراخيص أوباري',
  'غرفة السيطرة والاتصالات اللاسلكية',
  'فرع البحث الجنائي أوباري',
  'مصلحة الجوازات والجنسية أوباري'
];

const OUTGOING_STATUS_META = {
  delivered: { label: 'تم التسليم (مغلق)', shortLabel: 'تم التسليم', pillClass: 'active', color: '#16a34a' },
  pending: { label: 'قيد الإرسال والمتابعة', shortLabel: 'قيد المتابعة', pillClass: 'suspended', color: '#d97706' },
  action_required: { label: 'محال لاتخاذ إجراء', shortLabel: 'محال للإجراء', pillClass: 'suspended', color: '#dc2626' }
};

const INCOMING_STATUS_META = {
  in_progress: { label: 'تحت الإجراء والمتابعة', shortLabel: 'تحت الإجراء', pillClass: 'suspended', color: '#d97706' },
  replied: { label: 'تم الرد والمتابعة', shortLabel: 'تم الرد', pillClass: 'active', color: '#16a34a' },
  referred: { label: 'محال لسيادة اللواء', shortLabel: 'محال للجهة', pillClass: 'active', color: '#1e3a8a' },
  archived: { label: 'محفوظ بالأرشيف', shortLabel: 'محفوظ بالأرشيف', pillClass: 'active', color: '#475569' }
};

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

function normalizeIncomingItem(item) {
  if (!item) return item;
  const incomingRef = item.incoming_reference || item.reference || '';
  const linkedRef = item.linked_reference !== undefined ? item.linked_reference : (item.reply_to_reference || '');
  const method = item.receive_method || item.delivery_method || 'مناولة باليد (مراسل)';
  return {
    ...item,
    incoming_reference: incomingRef,
    reference: item.reference || incomingRef,
    linked_reference: linkedRef,
    reply_to_reference: item.reply_to_reference !== undefined ? item.reply_to_reference : linkedRef,
    receive_method: method,
    delivery_method: item.delivery_method || method,
    has_attachment: Boolean(item.has_attachment || (item.attachment_data && String(item.attachment_data).length > 0))
  };
}

function normalizeOutgoingItem(item) {
  if (!item) return item;
  return {
    ...item,
    sender_employee: item.sender_employee || item.editor_employee || '',
    has_attachment: Boolean(item.has_attachment || (item.attachment_data && String(item.attachment_data).length > 0))
  };
}

function computeNextOutgoingNumbers(list) {
  const year = new Date().getFullYear();
  let maxCode = 0;
  let maxRec = 0;
  (Array.isArray(list) ? list : []).forEach((item) => {
    const codeStr = String(item?.code_no || '');
    const codeMatch = codeStr.match(/(\d+)\s*$/);
    if (codeMatch) maxCode = Math.max(maxCode, parseInt(codeMatch[1], 10) || 0);
    const recNum = parseInt(String(item?.record_number || ''), 10);
    if (!Number.isNaN(recNum)) maxRec = Math.max(maxRec, recNum);
  });
  const nextCodeNum = maxCode + 1;
  const nextRecordNum = maxRec + 1;
  return {
    code_no: `${year}-${String(nextCodeNum).padStart(3, '0')}`,
    record_number: String(nextRecordNum),
    reference: `${nextRecordNum}/${year}`
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return reject(new Error('حجم المرفق يتجاوز الحد المسموح (5 ميجابايت)'));
    }
    const inferredMime = inferAttachmentMime(file);
    if (!inferredMime) {
      return reject(new Error('نوع الملف غير آمن أو غير مدعوم؛ يُسمح فقط بملفات PDF والصور المعتمدة ومستندات Word'));
    }
    const reader = new FileReader();
    reader.onload = () => {
      const normalized = normalizeDataUrlMime(String(reader.result || ''), inferredMime);
      if (!isSafeAttachmentDataUrl(normalized)) {
        return reject(new Error('صيغة الملف غير مدعومة؛ يُسمح بملفات PDF والصور (JPG/PNG/WebP/GIF) ومستندات Word'));
      }
      resolve({ name: file.name, data: normalized });
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المرفق'));
    reader.readAsDataURL(file);
  });
}

export default function MailSection({ user, forceMembers = [] }) {
  const actorName = getCurrentActorName(user);
  // Navigation Tabs: 'outgoing', 'incoming', 'all_logs', 'letter_designer'
  const [activeTab, setActiveTab] = useState('outgoing');
  const [isLoading, setIsLoading] = useState(false);

  // Outgoing Mail State
  const [outgoingList, setOutgoingList] = useState(() => {
    const saved = localStorage.getItem('ubari_outgoing_mail');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(normalizeOutgoingItem);
      } catch (e) {}
    }
    return INITIAL_OUTGOING_MAIL.map(normalizeOutgoingItem);
  });

  // Referred Mail State (مديرية أمن أوباري)
  const [referredList, setReferredList] = useState(() => {
    const saved = localStorage.getItem('ubari_referred_mail');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return Array.isArray(initialReferredMail) ? initialReferredMail : [];
  });

  // Incoming Mail State
  const [incomingList, setIncomingList] = useState(() => {
    const saved = localStorage.getItem('ubari_incoming_mail');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(normalizeIncomingItem);
      } catch (e) {}
    }
    return INITIAL_INCOMING_MAIL.map(normalizeIncomingItem);
  });

  // Fetch real mail records from backend SQLite
  const loadMailFromServer = async () => {
    const res = await apiFetch('/api/mail');
    if (!res.ok) throw new Error('Network error');
    const data = await res.json();
    if (!data.success || !Array.isArray(data.mail)) return false;

    const out = data.mail
      .filter(m => m.type === 'outgoing' || m.type === 'official_letter')
      .map(normalizeOutgoingItem);
    const inc = data.mail
      .filter(m => m.type === 'incoming')
      .map(normalizeIncomingItem);
    const ref = data.mail
      .filter(m => m.type === 'referred')
      .map(m => ({
        ...m,
        ReferralID: m.id,
        MailNumber: m.reference || m.code_no || m.record_number || `${m.id}`,
        Subject: m.subject || 'بدون موضوع',
        TargetDept: m.target_dept || m.recipient || 'الشؤون العامة',
        DirectorNotes: m.director_notes || m.notes || 'للإجراء اللازم',
        ReferralDate: m.date || m.created_at,
        Status: m.status || 'تحت الإجراء'
      }));

    setOutgoingList(out);
    localStorage.setItem('ubari_outgoing_mail', JSON.stringify(out));
    setIncomingList(inc);
    localStorage.setItem('ubari_incoming_mail', JSON.stringify(inc));
    setReferredList(ref);
    localStorage.setItem('ubari_referred_mail', JSON.stringify(ref));
    return { out, inc, ref };
  };

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      try {
        setIsLoading(true);
        const loaded = await loadMailFromServer();
        if (isMounted && loaded?.out && !editingOutgoingId) {
          const nextNums = computeNextOutgoingNumbers(loaded.out);
          setOutgoingForm(prev => (prev.subject || prev.recipient ? prev : { ...prev, ...nextNums }));
        }
      } catch (err) {
        console.warn('API sync warning (falling back to cache):', err.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    init();
    return () => { isMounted = false; };
  }, []);

  useResumeSync(() => {
    loadMailFromServer().catch(() => {});
  }, 30000);

  const [editingOutgoingId, setEditingOutgoingId] = useState(null);
  const [editingIncomingId, setEditingIncomingId] = useState(null);
  const [replyingIncomingId, setReplyingIncomingId] = useState(null);
  const [referModalItem, setReferModalItem] = useState(null);
  const [referDept, setReferDept] = useState('قسم الشؤون الإدارية');
  const [referNotes, setReferNotes] = useState('للاطلاع واتخاذ ما يلزم من إجراءات وفق الاختصاص');

  // Outgoing Form State matching Image 1
  const initialSeq = computeNextOutgoingNumbers(outgoingList);
  const [outgoingForm, setOutgoingForm] = useState({
    code_no: initialSeq.code_no,
    record_number: initialSeq.record_number,
    reference: initialSeq.reference,
    reply_to_reference: '',
    reply_date: '',
    recipient: '',
    date: new Date().toLocaleDateString('en-GB'),
    subject: '',
    letter_body: 'إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة.',
    delivery_method: 'إلكتروني (منظومة/إيميل)',
    sender_employee: actorName,
    status: 'delivered',
    attachment_name: '',
    attachment_data: ''
  });

  // Incoming Form State matching Image 2
  const [incomingForm, setIncomingForm] = useState({
    incoming_reference: '',
    linked_reference: '',
    source_entity: '',
    date: new Date().toLocaleDateString('en-GB'),
    time: new Date().toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' }),
    subject: '',
    receive_method: 'مناولة باليد (مراسل)',
    receiver_employee: actorName,
    status: 'in_progress',
    attachment_name: '',
    attachment_data: ''
  });

  // Active Letter for Preview & Print
  const [previewLetter, setPreviewLetter] = useState({
    ...INITIAL_OUTGOING_MAIL[0],
    reply_to_reference: '',
    reply_date: '',
    font_family: "'Cairo', sans-serif",
    font_size: '16px',
    line_height: '1.9',
    text_align: 'right',
    font_weight: 'normal',
    font_style: 'normal',
    text_decoration: 'none',
    text_color: '#000000',
    greeting_1: 'بعد التحيـــــة والســــلام ،،،',
    greeting_2: 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد',
    prayer_line: 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',
    show_stamp: true,
    show_signature: true,
    show_qr: true
  });
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [previewIncomingItem, setPreviewIncomingItem] = useState(null);
  const [showIncomingModal, setShowIncomingModal] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [notificationMsg, setNotificationMsg] = useState('');

  // Letter Designer View State
  const [designerEditorViewMode, setDesignerEditorViewMode] = useState('split'); // 'split', 'editor', 'preview'
  const [activeDesignerSubtab, setActiveDesignerSubtab] = useState('body'); // 'body', 'meta', 'signature_cc'
  const [newCcEntity, setNewCcEntity] = useState('');

  // Register Print Modal State (Print all outgoing or incoming register)
  const [showRegisterPrintModal, setShowRegisterPrintModal] = useState(false);
  const [registerPrintType, setRegisterPrintType] = useState('outgoing'); // 'outgoing' or 'incoming'

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Recipient autocomplete suggestions visibility
  const [showRecipientSuggestions, setShowRecipientSuggestions] = useState(false);
  const [showSourceSuggestions, setShowSourceSuggestions] = useState(false);

  // Generate QR code whenever preview letter changes
  useEffect(() => {
    if (previewLetter) {
      const qrPayload = `وزارة الداخلية - مديرية أمن أوباري\nرمز القيد: ${previewLetter.record_number}\nالكود: ${previewLetter.code_no}\nالإشاري: ${previewLetter.reference}\nالموافق: ${previewLetter.date}\nالموضوع: ${previewLetter.subject}\nالمحرر: ${previewLetter.editor_employee || actorName}\nتحقق: https://moi.gov.ly/verify?code=${previewLetter.code_no}`;
      QRCode.toDataURL(qrPayload, {
        width: 145,
        margin: 1,
        color: { dark: '#0a192f', light: '#ffffff' }
      })
        .then(url => setQrCodeDataUrl(url))
        .catch(err => console.error('QR code generation error:', err));
    }
  }, [previewLetter, actorName]);

  // Save Outgoing Mail Handler (Create or Update) - Real SQLite API with offline cache
  const handleSaveOutgoing = async (e) => {
    if (e) e.preventDefault();
    if (!outgoingForm.subject || !outgoingForm.recipient) {
      alert('يرجى كتابة الموضوع والجهة الموجه إليها بدقة');
      return null;
    }

    const existingItem = editingOutgoingId ? outgoingList.find(o => o.id === editingOutgoingId) : null;
    const nextId = outgoingList.length > 0 ? Math.max(...outgoingList.map(o => o.id || 0)) + 1 : 1;
    let newRecord = normalizeOutgoingItem({
      ...(existingItem || {}),
      ...outgoingForm,
      id: editingOutgoingId || nextId,
      type: 'outgoing',
      recipient_title: outgoingForm.recipient.startsWith('إلى') ? outgoingForm.recipient : `إلى السيد / ${outgoingForm.recipient}`,
      editor_employee: outgoingForm.sender_employee || actorName,
      print_employee: actorName,
      signer_name: existingItem?.signer_name || 'لواء / موسى سعد محمد البدين',
      signer_title: existingItem?.signer_title || 'مدير مديرية أمن أوباري',
      greeting_1: existingItem?.greeting_1 || 'بعد التحيـــــة والســــلام ،،،',
      greeting_2: existingItem?.greeting_2 || 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد',
      prayer_line: existingItem?.prayer_line || 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',
      letter_body: outgoingForm.letter_body || 'إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة.',
      show_stamp: true,
      show_signature: true,
      show_qr: true,
      cc_list: existingItem?.cc_list || [
        'السيد / وكيل وزارة الداخلية',
        'معالي / وزير الداخلية',
        'آمر المنطقة العسكرية الجنوبية',
        'المساعد للشؤون الأمنية',
        'الغرفة الأمنية المشتركة',
        'الإدارة العامة للتفتيش والمتابعة'
      ],
      phone: existingItem?.phone || OFFICIAL_CONTACT_DEFAULTS.phone,
      email: existingItem?.email || OFFICIAL_CONTACT_DEFAULTS.email,
      created_at: existingItem?.created_at || new Date().toISOString()
    });

    const isEditing = Boolean(editingOutgoingId);
    const mut = await executeApiMutation(isEditing ? `/api/mail/${editingOutgoingId}` : '/api/mail', {
      method: isEditing ? 'PUT' : 'POST',
      body: JSON.stringify(newRecord)
    });
    if (!mut.offline && !mut.ok) {
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر حفظ البريد الصادر في قاعدة البيانات'}`);
      setTimeout(() => setNotificationMsg(''), 4500);
      return null;
    }
    if (!mut.offline && mut.json?.success && mut.json.mail) {
      newRecord = normalizeOutgoingItem({ ...newRecord, ...mut.json.mail });
    }

    const updatedList = isEditing
      ? outgoingList.map(o => (o.id === newRecord.id ? newRecord : o))
      : [newRecord, ...outgoingList.filter(o => o.id !== newRecord.id)];
    setOutgoingList(updatedList);
    localStorage.setItem('ubari_outgoing_mail', JSON.stringify(updatedList));

    // If replying to an incoming item, automatically link and mark incoming as replied in SQLite
    if (!isEditing && replyingIncomingId) {
      const targetInc = incomingList.find(i => i.id === replyingIncomingId);
      if (targetInc) {
        const linkedPatch = {
          status: 'replied',
          linked_reference: newRecord.reference || '',
          reply_to_reference: newRecord.reference || ''
        };
        await executeApiMutation(`/api/mail/${targetInc.id}`, {
          method: 'PUT',
          body: JSON.stringify(linkedPatch)
        });
        const updatedInc = incomingList.map(i => (
          i.id === targetInc.id ? normalizeIncomingItem({ ...i, ...linkedPatch }) : i
        ));
        setIncomingList(updatedInc);
        localStorage.setItem('ubari_incoming_mail', JSON.stringify(updatedInc));
      }
      setReplyingIncomingId(null);
    }

    setEditingOutgoingId(null);
    const nextNums = computeNextOutgoingNumbers(updatedList);
    setOutgoingForm({
      ...nextNums,
      reply_to_reference: '',
      reply_date: '',
      recipient: '',
      date: new Date().toLocaleDateString('en-GB'),
      subject: '',
      letter_body: 'إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة.',
      delivery_method: 'إلكتروني (منظومة/إيميل)',
      sender_employee: actorName,
      status: 'delivered',
      attachment_name: '',
      attachment_data: ''
    });

    setNotificationMsg(
      isEditing
        ? `تم تحديث قيد البريد الصادر (${newRecord.record_number || newRecord.reference}) بنجاح في قاعدة البيانات`
        : `تم تقييد وحفظ البريد الصادر برقم قيد (${newRecord.record_number || newRecord.reference}) بنجاح في قاعدة البيانات`
    );
    setTimeout(() => setNotificationMsg(''), 4500);

    setPreviewLetter(newRecord);
    return newRecord;
  };

  // Save Incoming Mail Handler (Create or Update) - Real SQLite API with offline cache
  const handleSaveIncoming = async (e) => {
    if (e) e.preventDefault();
    if (!incomingForm.incoming_reference || !incomingForm.subject || !incomingForm.source_entity) {
      alert('يرجى إدخال الرقم الإشاري، الجهة الوارد منها، وموضوع البريد');
      return;
    }

    const existingItem = editingIncomingId ? incomingList.find(i => i.id === editingIncomingId) : null;
    const nextId = incomingList.length > 0 ? Math.max(...incomingList.map(i => i.id || 0)) + 1 : 1;
    let newRecord = normalizeIncomingItem({
      ...(existingItem || {}),
      ...incomingForm,
      id: editingIncomingId || nextId,
      type: 'incoming',
      reference: incomingForm.incoming_reference,
      reply_to_reference: incomingForm.linked_reference || '',
      delivery_method: incomingForm.receive_method || 'مناولة باليد (مراسل)',
      recipient: 'مديرية أمن أوباري',
      created_at: existingItem?.created_at || new Date().toISOString()
    });

    const isEditing = Boolean(editingIncomingId);
    const mut = await executeApiMutation(isEditing ? `/api/mail/${editingIncomingId}` : '/api/mail', {
      method: isEditing ? 'PUT' : 'POST',
      body: JSON.stringify(newRecord)
    });
    if (!mut.offline && !mut.ok) {
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر توثيق البريد الوارد في قاعدة البيانات'}`);
      setTimeout(() => setNotificationMsg(''), 4500);
      return;
    }
    if (!mut.offline && mut.json?.success && mut.json.mail) {
      newRecord = normalizeIncomingItem({ ...newRecord, ...mut.json.mail });
    }

    const updatedList = isEditing
      ? incomingList.map(i => (i.id === newRecord.id ? newRecord : i))
      : [newRecord, ...incomingList.filter(i => i.id !== newRecord.id)];
    setIncomingList(updatedList);
    localStorage.setItem('ubari_incoming_mail', JSON.stringify(updatedList));

    setEditingIncomingId(null);
    setIncomingForm({
      incoming_reference: '',
      linked_reference: '',
      source_entity: '',
      date: new Date().toLocaleDateString('en-GB'),
      time: new Date().toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' }),
      subject: '',
      receive_method: 'مناولة باليد (مراسل)',
      receiver_employee: actorName,
      status: 'in_progress',
      attachment_name: '',
      attachment_data: ''
    });

    setNotificationMsg(
      isEditing
        ? `تم تحديث بيانات البريد الوارد (${newRecord.incoming_reference || newRecord.reference}) بنجاح في قاعدة البيانات`
        : `تم توثيق وتقييد البريد الوارد برقم إشاري (${newRecord.incoming_reference || newRecord.reference}) بنجاح`
    );
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  // تحديث حالة المعاملة (صادر / وارد) بشكل حقيقي في قاعدة البيانات
  const handleUpdateMailStatus = async (mailType, item, nextStatus) => {
    const isInc = mailType === 'incoming';
    const prevList = isInc ? incomingList : outgoingList;
    const setter = isInc ? setIncomingList : setOutgoingList;
    const storageKey = isInc ? 'ubari_incoming_mail' : 'ubari_outgoing_mail';
    const normalizer = isInc ? normalizeIncomingItem : normalizeOutgoingItem;

    const updated = prevList.map(m => (m.id === item.id ? normalizer({ ...m, status: nextStatus }) : m));
    setter(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));

    const mut = await executeApiMutation(`/api/mail/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus })
    });
    if (!mut.offline && !mut.ok) {
      setter(prevList);
      localStorage.setItem(storageKey, JSON.stringify(prevList));
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر تحديث الحالة في قاعدة البيانات'}`);
      setTimeout(() => setNotificationMsg(''), 4500);
      return;
    }
    const labelMap = isInc ? INCOMING_STATUS_META : OUTGOING_STATUS_META;
    setNotificationMsg(`تم تحديث الحالة إلى "${labelMap[nextStatus]?.shortLabel || nextStatus}" وتوثيقها في قاعدة البيانات`);
    setTimeout(() => setNotificationMsg(''), 3000);
  };

  // تحميل أو معاينة المرفق الحقيقي للمعاملة
  const handleDownloadAttachment = async (item) => {
    if (!item) return;
    let fileData = item.attachment_data || '';
    const fileName = item.attachment_name || `مرفق_${item.reference || item.id}`;
    if (!fileData && item.id) {
      try {
        const res = await apiFetch(`/api/mail/${item.id}`);
        if (res.ok) {
          const json = await res.json();
          if (json?.mail?.attachment_data) fileData = json.mail.attachment_data;
        }
      } catch (e) {}
    }
    if (!fileData) {
      setNotificationMsg(`ℹ️ الملف المرفق (${fileName}) مسجل بالاسم فقط بدون نسخة إلكترونية مرفوعة بعد`);
      setTimeout(() => setNotificationMsg(''), 4000);
      return;
    }
    if (!isSafeAttachmentDataUrl(fileData)) {
      setNotificationMsg('⚠️ تم حظر تنزيل هذا المرفق لأن صيغته غير مدرجة ضمن الصيغ الآمنة المعتمدة');
      setTimeout(() => setNotificationMsg(''), 4500);
      return;
    }
    const link = document.createElement('a');
    link.href = fileData;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // تحميل سجل وارد في النموذج للتعديل
  const handleEditIncoming = (item) => {
    const norm = normalizeIncomingItem(item);
    setEditingIncomingId(norm.id);
    setIncomingForm({
      incoming_reference: norm.incoming_reference || '',
      linked_reference: norm.linked_reference || '',
      source_entity: norm.source_entity || '',
      date: norm.date || new Date().toLocaleDateString('en-GB'),
      time: norm.time || '',
      subject: norm.subject || '',
      receive_method: norm.receive_method || 'مناولة باليد (مراسل)',
      receiver_employee: norm.receiver_employee || actorName,
      status: norm.status || 'in_progress',
      attachment_name: norm.attachment_name || '',
      attachment_data: norm.attachment_data || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // تحميل سجل صادر في النموذج للتعديل السريع
  const handleEditOutgoing = (item) => {
    const norm = normalizeOutgoingItem(item);
    setEditingOutgoingId(norm.id);
    setReplyingIncomingId(null);
    setOutgoingForm({
      code_no: norm.code_no || '',
      record_number: norm.record_number || '',
      reference: norm.reference || '',
      reply_to_reference: norm.reply_to_reference || '',
      reply_date: norm.reply_date || '',
      recipient: norm.recipient || '',
      date: norm.date || new Date().toLocaleDateString('en-GB'),
      subject: norm.subject || '',
      letter_body: norm.letter_body || '',
      delivery_method: norm.delivery_method || 'إلكتروني (منظومة/إيميل)',
      sender_employee: norm.sender_employee || actorName,
      status: norm.status || 'delivered',
      attachment_name: norm.attachment_name || '',
      attachment_data: norm.attachment_data || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // إعداد رد صادر مباشر مرتبط بالبريد الوارد
  const handleReplyToIncoming = (item) => {
    const norm = normalizeIncomingItem(item);
    const nextNums = computeNextOutgoingNumbers(outgoingList);
    setEditingOutgoingId(null);
    setReplyingIncomingId(norm.id);
    setOutgoingForm({
      ...nextNums,
      reply_to_reference: norm.incoming_reference || '',
      reply_date: norm.date || '',
      recipient: norm.source_entity || '',
      date: new Date().toLocaleDateString('en-GB'),
      subject: `رد على كتابكم الإشاري (${norm.incoming_reference || '---'}) بشأن: ${norm.subject || ''}`,
      letter_body: `إشارةً إلى كتابكم ذي الرقم الإشاري (${norm.incoming_reference || '---'}) المؤرخ في (${norm.date || '---'}) بشأن (${norm.subject || ''})، نفيدكم من حيث الاختصاص بالتفضل بالعلم واتخاذ ما يلزم.`,
      delivery_method: 'إلكتروني (منظومة/إيميل)',
      sender_employee: actorName,
      status: 'delivered',
      attachment_name: '',
      attachment_data: ''
    });
    setShowIncomingModal(false);
    setActiveTab('outgoing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setNotificationMsg(`تم تجهيز مسودة رد صادر مرتبطة بالوارد (${norm.incoming_reference}) - عند الحفظ سيتم ربط السجلين وتحديث حالة الوارد تلقائياً`);
    setTimeout(() => setNotificationMsg(''), 5500);
  };

  // إحالة المعاملة لقسم/جهة مع التوثيق في البريد المحال وتحديث الحالة
  const handleConfirmReferral = async (e) => {
    e.preventDefault();
    if (!referModalItem) return;
    const isInc = referModalItem.type === 'incoming' || Boolean(referModalItem.incoming_reference);
    const mailNum = referModalItem.incoming_reference || referModalItem.reference || referModalItem.code_no || `${referModalItem.id}`;
    const payload = {
      type: 'referred',
      reference: mailNum,
      code_no: mailNum,
      subject: referModalItem.subject || 'معاملة محالة',
      recipient: referDept,
      target_dept: referDept,
      director_notes: referNotes,
      date: new Date().toLocaleDateString('en-GB'),
      status: 'تحت الإجراء',
      sender_employee: actorName,
      editor_employee: actorName
    };

    const mut = await executeApiMutation('/api/mail', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!mut.offline && !mut.ok) {
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر إحالة المعاملة في قاعدة البيانات'}`);
      setTimeout(() => setNotificationMsg(''), 4500);
      return;
    }

    const created = mut.json?.mail || { ...payload, id: Date.now() };
    const newRefEntry = {
      ...created,
      ReferralID: created.id,
      MailNumber: created.reference || mailNum,
      Subject: created.subject,
      TargetDept: referDept,
      DirectorNotes: referNotes,
      ReferralDate: created.date || new Date().toISOString(),
      Status: created.status || 'تحت الإجراء'
    };
    const nextRef = [newRefEntry, ...referredList];
    setReferredList(nextRef);
    localStorage.setItem('ubari_referred_mail', JSON.stringify(nextRef));

    if (isInc && referModalItem.id) {
      await handleUpdateMailStatus('incoming', referModalItem, 'referred');
    } else if (!isInc && referModalItem.id) {
      await handleUpdateMailStatus('outgoing', referModalItem, 'action_required');
    }

    setReferModalItem(null);
    setShowIncomingModal(false);
    setNotificationMsg(`تمت إحالة المعاملة (${mailNum}) إلى (${referDept}) وتوثيقها في البريد المحال`);
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  // Delete Outgoing Mail Item - Real Deletion from SQLite & State
  const handleDeleteOutgoing = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا السجل الصادر نهائياً من قاعدة البيانات والمنظومة؟')) return;
    const mut = await executeApiMutation(`/api/mail/${id}`, { method: 'DELETE' });
    if (!mut.offline && !mut.ok && mut.status !== 404) {
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر حذف السجل الصادر من قاعدة البيانات'}`);
      setTimeout(() => setNotificationMsg(''), 4500);
      return;
    }
    const updated = outgoingList.filter(o => o.id !== id);
    setOutgoingList(updated);
    localStorage.setItem('ubari_outgoing_mail', JSON.stringify(updated));
    setNotificationMsg(mut.offline ? 'تم حذف السجل الصادر محلياً' : 'تم حذف السجل الصادر بنجاح من قاعدة البيانات المركزية');
    setTimeout(() => setNotificationMsg(''), 4000);
  };

  // Delete Incoming Mail Item - Real Deletion from SQLite & State
  const handleDeleteIncoming = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا السجل الوارد نهائياً من قاعدة البيانات؟')) return;
    const mut = await executeApiMutation(`/api/mail/${id}`, { method: 'DELETE' });
    if (!mut.offline && !mut.ok && mut.status !== 404) {
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر حذف السجل الوارد من قاعدة البيانات'}`);
      setTimeout(() => setNotificationMsg(''), 4500);
      return;
    }
    const updated = incomingList.filter(i => i.id !== id);
    setIncomingList(updated);
    localStorage.setItem('ubari_incoming_mail', JSON.stringify(updated));
    setNotificationMsg(mut.offline ? 'تم حذف السجل الوارد محلياً' : 'تم حذف السجل الوارد بنجاح من قاعدة البيانات');
    setTimeout(() => setNotificationMsg(''), 4000);
  };

  // Delete Referred Mail Item - Real Deletion from SQLite & State
  const handleDeleteReferred = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه المعاملة المحالة نهائياً؟')) return;
    const mut = await executeApiMutation(`/api/mail/${id}`, { method: 'DELETE' });
    if (!mut.offline && !mut.ok && mut.status !== 404) {
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر حذف المعاملة المحالة من قاعدة البيانات'}`);
      setTimeout(() => setNotificationMsg(''), 4500);
      return;
    }
    const updated = referredList.filter(r => (r.id !== id && r.ReferralID !== id));
    setReferredList(updated);
    localStorage.setItem('ubari_referred_mail', JSON.stringify(updated));
    setNotificationMsg(mut.offline ? 'تم حذف المعاملة المحالة محلياً' : 'تم حذف المعاملة المحالة بنجاح من قاعدة البيانات');
    setTimeout(() => setNotificationMsg(''), 4000);
  };

  const outgoingSelection = useBulkSelection();
  const incomingSelection = useBulkSelection();
  const referredSelection = useBulkSelection();

  const runMailBulkDelete = async (selection, listSetter, storageKey, currentList, label, idMatcher) => {
    const ids = selection.selectedIds;
    if (!ids.length) return;
    if (!window.confirm(`هل أنت متأكد من حذف عدد (${ids.length}) ${label} نهائياً من قاعدة البيانات؟`)) return;
    selection.setIsBulkDeleting(true);
    const { deletedIds, failed, offlineMode } = await executeBulkDelete({
      ids,
      getUrl: (id) => `/api/mail/${id}`
    });
    selection.setIsBulkDeleting(false);
    if (deletedIds.length > 0) {
      const deletedSet = new Set(deletedIds);
      const updated = currentList.filter((item) => !idMatcher(item, deletedSet));
      listSetter(updated);
      localStorage.setItem(storageKey, JSON.stringify(updated));
      selection.clearSelection();
    }
    if (failed.length > 0) {
      setNotificationMsg(`⚠️ تم حذف ${deletedIds.length} وتعذر حذف ${failed.length}: ${failed[0].message}`);
    } else {
      setNotificationMsg(
        offlineMode
          ? `تم حذف (${deletedIds.length}) ${label} محلياً`
          : `تم حذف (${deletedIds.length}) ${label} بنجاح من قاعدة البيانات المركزية`
      );
    }
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  // Save Letter Edits to Outgoing List & SQLite Database
  const handleSaveLetterEdits = async () => {
    if (!previewLetter) return;
    if (previewLetter.id) {
      const mut = await executeApiMutation(`/api/mail/${previewLetter.id}`, {
        method: 'PUT',
        body: JSON.stringify(previewLetter)
      });
      if (!mut.offline && !mut.ok) {
        setNotificationMsg(`⚠️ ${mut.message || 'تعذر تحديث بيانات الرسالة في قاعدة البيانات'}`);
        setTimeout(() => setNotificationMsg(''), 4500);
        return;
      }
    }

    const existingIndex = outgoingList.findIndex(o => o.id === previewLetter.id);
    let updatedList;
    if (existingIndex >= 0) {
      updatedList = [...outgoingList];
      updatedList[existingIndex] = { ...previewLetter, updated_at: new Date().toISOString() };
    } else {
      updatedList = [{ ...previewLetter, updated_at: new Date().toISOString() }, ...outgoingList];
    }
    setOutgoingList(updatedList);
    localStorage.setItem('ubari_outgoing_mail', JSON.stringify(updatedList));

    setNotificationMsg(`تم حفظ وتحديث بيانات الرسالة الرسمية برقم (${previewLetter.reference || previewLetter.code_no}) بنجاح في قاعدة البيانات`);
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  // معاينة قيد البريد الوارد الرسمي
  const handlePreviewIncoming = (item) => {
    setPreviewIncomingItem(item);
    setShowIncomingModal(true);
  };

  // طباعة إفادة استلام وقيد بريد وارد رسمي معتمد
  const handlePrintIncoming = (item) => {
    const today = new Date().toLocaleDateString('ar-LY');
    const html = `
      <div style="font-family: 'Cairo', Arial, sans-serif; direction: rtl; padding: 20px 26px; max-width: 740px; margin: 0 auto; color: #0f172a;">
        <!-- الشريط الرسمي بألوان العلم الليبي -->
        <div style="height: 5px; width: 100%; display: flex; border-radius: 2px; overflow: hidden; margin-bottom: 12px;">
          <div style="flex: 1; background: #e11d48;"></div>
          <div style="flex: 2; background: #000000;"></div>
          <div style="flex: 1; background: #16a34a;"></div>
        </div>

        <table style="width: 100%; border-collapse: collapse; border-bottom: 2.5px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 16px;">
          <tr>
            <td style="text-align: right; vertical-align: middle; width: 40%;">
              <div style="font-size: 14.5px; font-weight: 900; color: #1e3a8a;">دولة ليبيــــا • وزارة الداخليــــة</div>
              <div style="font-size: 16px; font-weight: 900; color: #0f172a;">مديرية أمن أوباري</div>
              <div style="font-size: 11px; font-weight: 700; color: #475569;">قسم الشؤون الإدارية • محفوظات وسجل البريد الوارد</div>
            </td>
            <td style="text-align: center; vertical-align: middle; width: 20%;">
              <img src="${MOI_LOGO_BASE64}" alt="شعار وزارة الداخلية" style="width: 72px; height: 72px; object-fit: contain; margin: 0 auto; display: block;" />
            </td>
            <td style="text-align: left; direction: ltr; vertical-align: middle; width: 40%;">
              <div style="font-size: 11px; font-weight: 800; color: #1e3a8a;">State of Libya • Ministry of Interior</div>
              <div style="font-size: 10px; font-weight: 700; color: #0f172a;">Ubari Security Directorate</div>
              <div style="font-size: 9px; color: #64748b;">Incoming Mail Receipt Voucher</div>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-bottom: 16px;">
          <div style="display: inline-block; background: #1e3a8a; color: #ffffff; padding: 5px 22px; border-radius: 6px; font-size: 16px; font-weight: 900;">
            إفادة قيد واستلام بريد وارد رسمي
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 4px; font-weight: 800;">
            رقم القيد المركزي: <span style="color: #1e3a8a; font-family: monospace;">INC-${item.id}-${new Date().getFullYear()}</span>
            &nbsp;|&nbsp; تاريخ الاستخراج: ${today}
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #cbd5e1; font-size: 12.5px; margin-bottom: 18px;">
          <tr style="background: #f8fafc;">
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; width: 24%; font-weight: 800;">الرقم الإشاري الوارد:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 900; font-family: monospace; color: #1e3a8a;">${item.incoming_reference || item.reference || '---'}</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; width: 24%; font-weight: 800;">المراسلة المرتبطة:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 800; font-family: monospace;">${item.linked_reference || item.reply_to_reference || 'غير مرتبطة'}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; font-weight: 800;">الجهة الوارد منها:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 900; color: #0f172a;" colspan="3">${item.source_entity}</td>
          </tr>
          <tr style="background: #f8fafc;">
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; font-weight: 800;">موضوع المراسلة:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 900; color: #1e3a8a;" colspan="3">${item.subject}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; font-weight: 800;">تاريخ وساعة الورود:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 800;">${item.date} ${item.time || ''}</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; font-weight: 800;">طريقة الاستلام:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 800; color: #0284c7;">${item.receive_method || item.delivery_method || 'يدوي'}</td>
          </tr>
          <tr style="background: #f8fafc;">
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; font-weight: 800;">الموظف المستلم:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 900;">${item.receiver_employee || actorName}</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; color: #475569; font-weight: 800;">حالة المعاملة:</td>
            <td style="padding: 9px 12px; border: 1px solid #cbd5e1; font-weight: 900; color: ${INCOMING_STATUS_META[item.status]?.color || '#d97706'};">
              ${INCOMING_STATUS_META[item.status]?.label || 'تحت الإجراء والمتابعة'}
            </td>
          </tr>
        </table>

        <!-- إحالة وتوجيه مدير الأمن -->
        <div style="border: 1.5px dashed #1e3a8a; border-radius: 8px; padding: 12px 16px; margin-bottom: 22px; background: #f8fafc;">
          <div style="font-weight: 900; color: #1e3a8a; font-size: 13px; margin-bottom: 6px;">
            توجيه وتأشيرة السيد مدير أمن أوباري:
          </div>
          <div style="font-size: 12px; line-height: 1.8; color: #334155;">
            تحال المراسلة أعلاه إلى: <strong>قسم الشؤون الإدارية / جهة الاختصاص</strong> للاطلاع واتخاذ ما يلزم من إجراءات وتدابير أمنية وفق صحيح القانون والتعليمات المنظمة.
          </div>
        </div>

        <!-- التوقيعات والختم -->
        <table style="width: 100%; border-collapse: collapse; text-align: center; margin-top: 30px;">
          <tr>
            <td style="width: 33%; vertical-align: top;">
              <div style="font-weight: 800; font-size: 12.5px; color: #1e3a8a; margin-bottom: 40px;">مسؤول البريد والمحفوظات</div>
              <div style="font-weight: 800; font-size: 12px; border-top: 1px dashed #94a3b8; padding-top: 5px;">${item.receiver_employee || actorName}</div>
            </td>
            <td style="width: 34%; vertical-align: middle;">
              <div style="width: 70px; height: 70px; border-radius: 50%; border: 2px dashed #1e3a8a; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 7.5px; font-weight: 900; color: #1e3a8a; margin: 0 auto; line-height: 1.25;">
                <span>وزارة الداخلية</span>
                <span style="font-size: 8px; font-weight: 900;">مديرية أمن أوباري</span>
                <span style="color: #b91c1c; font-size: 6.5px;">سجل الوارد</span>
              </div>
            </td>
            <td style="width: 33%; vertical-align: top;">
              <div style="font-weight: 800; font-size: 12.5px; color: #1e3a8a; margin-bottom: 40px;">يعتمد مدير مديرية أمن أوباري</div>
              <div style="font-weight: 800; font-size: 12px; border-top: 1px dashed #94a3b8; padding-top: 5px; color: #1e3a8a;">لواء / موسى سعد محمد</div>
            </td>
          </tr>
        </table>
      </div>
    `;
    printDocumentInIframe(html, `إفادة_بريد_وارد_${item.incoming_reference || item.id}`);
  };

  // Insert Quick Phrase into Letter Body
  const insertPhraseIntoLetterBody = (phrase) => {
    setPreviewLetter(prev => {
      const current = prev.letter_body || '';
      const separator = current && !current.endsWith('\n') ? '\n\n' : '';
      return {
        ...prev,
        letter_body: current + separator + phrase
      };
    });
  };

  // Add Dynamic CC item
  const handleAddCcItem = () => {
    const trimmed = newCcEntity.trim();
    if (!trimmed) return;
    const currentList = Array.isArray(previewLetter.cc_list) ? previewLetter.cc_list : [];
    setPreviewLetter(prev => ({
      ...prev,
      cc_list: [...currentList, trimmed]
    }));
    setNewCcEntity('');
  };

  // Remove Dynamic CC item
  const handleRemoveCcItem = (indexToRemove) => {
    const currentList = Array.isArray(previewLetter.cc_list) ? previewLetter.cc_list : [];
    setPreviewLetter(prev => ({
      ...prev,
      cc_list: currentList.filter((_, idx) => idx !== indexToRemove)
    }));
  };

  // Open Letter Preview Modal matching Image 3 (إظهار الرسالة القديمة المعتمدة مع المحرر)
  const handleOpenLetterPreview = (letterItem) => {
    setPreviewLetter({
      font_family: "'Cairo', sans-serif",
      font_size: '16px',
      line_height: '1.9',
      text_align: 'right',
      font_weight: 'normal',
      font_style: 'normal',
      text_decoration: 'none',
      text_color: '#000000',
      greeting_1: 'بعد التحيـــــة والســــلام ،،،',
      greeting_2: 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد',
      prayer_line: 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',
      show_stamp: true,
      show_signature: true,
      show_qr: true,
      ...letterItem
    });
    setDesignerEditorViewMode('split');
    setShowLetterModal(true);
  };

  // Switch to Designer tab with specific letter loaded
  const handleOpenInDesigner = (letterItem) => {
    setPreviewLetter({
      font_family: "'Cairo', sans-serif",
      font_size: '16px',
      line_height: '1.9',
      text_align: 'right',
      font_weight: 'normal',
      font_style: 'normal',
      text_decoration: 'none',
      text_color: '#000000',
      greeting_1: 'بعد التحيـــــة والســــلام ،،،',
      greeting_2: 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد',
      prayer_line: 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',
      show_stamp: true,
      show_signature: true,
      show_qr: true,
      ...letterItem
    });
    setDesignerEditorViewMode('split');
    setActiveTab('letter_designer');
    if (showLetterModal) setShowLetterModal(false);
  };

  // بناء كائن رسالة متكامل من بيانات الفورم الحالية
  const buildLetterFromOutgoingForm = () => {
    return {
      ...outgoingForm,
      id: Date.now(),
      type: 'outgoing',
      recipient_title: outgoingForm.recipient.startsWith('إلى') ? outgoingForm.recipient : `إلى السيد / ${outgoingForm.recipient}`,
      editor_employee: outgoingForm.sender_employee || actorName,
      print_employee: actorName,
      signer_name: 'لواء / موسى سعد محمد البدين',
      signer_title: 'مدير مديرية أمن أوباري',
      greeting_1: 'بعد التحيـــــة والســــلام ،،،',
      greeting_2: 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد',
      prayer_line: 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',
      letter_body: outgoingForm.letter_body || 'إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة.',
      show_stamp: true,
      show_signature: true,
      show_qr: true,
      font_family: "'Cairo', sans-serif",
      font_size: '16px',
      line_height: '1.9',
      text_align: 'right',
      font_weight: 'normal',
      cc_list: [
        'السيد / وكيل وزارة الداخلية',
        'معالي / وزير الداخلية',
        'آمر المنطقة العسكرية الجنوبية',
        'المساعد للشؤون الأمنية',
        'الغرفة الأمنية المشتركة',
        'الإدارة العامة للتفتيش والمتابعة'
      ],
      phone: OFFICIAL_CONTACT_DEFAULTS.phone,
      email: OFFICIAL_CONTACT_DEFAULTS.email
    };
  };

  // معاينة الرسالة والمحرر مباشرة من الفورم
  const handlePreviewFromForm = () => {
    if (!outgoingForm.subject || !outgoingForm.recipient) {
      alert('يرجى إدخال الموضوع والجهة الموجه إليها أولاً لعرض المعاينة');
      return;
    }
    const letter = buildLetterFromOutgoingForm();
    handleOpenLetterPreview(letter);
  };

  // حفظ وطباعة فورية من الفورم وإصلاح بيانات النموذج بدون أي تلف
  const handleSaveAndPrintFromForm = async (e) => {
    if (e) e.preventDefault();
    if (!outgoingForm.subject || !outgoingForm.recipient) {
      alert('يرجى كتابة الموضوع والجهة الموجه إليها بدقة قبل الطباعة');
      return;
    }

    const saved = await handleSaveOutgoing();
    if (saved) {
      setPreviewLetter(saved);
      setShowLetterModal(true);
      setTimeout(() => {
        const el = document.getElementById('official-letter-to-print');
        if (el) {
          printDocumentInIframe(el.outerHTML, `رسالة_رسمية_${saved.code_no || 'صادر'}`);
        }
      }, 350);
    }
  };

  // Print Letter function using isolated Iframe printer to prevent blank pages
  const handlePrintOfficialLetter = () => {
    const el = document.getElementById('official-letter-to-print');
    if (el) {
      printDocumentInIframe(el.outerHTML, `رسالة_رسمية_${previewLetter?.code_no || 'صادر'}`);
    } else {
      window.print();
    }
  };

  // تفريغ حقول نموذج البريد الصادر
  const handleResetOutgoingForm = () => {
    const nextNums = computeNextOutgoingNumbers(outgoingList);
    setEditingOutgoingId(null);
    setReplyingIncomingId(null);
    setOutgoingForm({
      ...nextNums,
      reply_to_reference: '',
      reply_date: '',
      recipient: '',
      date: new Date().toLocaleDateString('en-GB'),
      subject: '',
      letter_body: 'إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة.',
      delivery_method: 'إلكتروني (منظومة/إيميل)',
      sender_employee: actorName,
      status: 'delivered',
      attachment_name: '',
      attachment_data: ''
    });
    setNotificationMsg('تم تفريغ حقول النموذج والبدء بسجل جديد');
    setTimeout(() => setNotificationMsg(''), 3000);
  };

  // تفريغ حقول نموذج البريد الوارد
  const handleResetIncomingForm = () => {
    setEditingIncomingId(null);
    setIncomingForm({
      incoming_reference: '',
      linked_reference: '',
      source_entity: '',
      date: new Date().toLocaleDateString('en-GB'),
      time: new Date().toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' }),
      subject: '',
      receive_method: 'مناولة باليد (مراسل)',
      receiver_employee: actorName,
      status: 'in_progress',
      attachment_name: '',
      attachment_data: ''
    });
  };

  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleRefreshMailData = async () => {
    setIsRefreshing(true);
    try {
      await loadMailFromServer();
      setNotificationMsg('تم تحديث ومزامنة سجلات البريد بنجاح');
    } catch (err) {
      setNotificationMsg('تم تحديث العرض من السجلات المحلية');
    } finally {
      setTimeout(() => {
        setIsRefreshing(false);
        setNotificationMsg('');
      }, 1500);
    }
  };

  const handleExportOutgoingToExcel = () => {
    if (filteredOutgoing.length === 0) {
      alert('لا توجد سجلات بريد صادر لتصديرها');
      return;
    }
    const headers = ['الكود', 'رقم القيد', 'الرقم الإشاري', 'الجهة الموجه إليها', 'الموضوع', 'التاريخ', 'طريقة الإرسال', 'المحرر', 'الحالة'];
    const rows = filteredOutgoing.map(item => [
      `"${item.code_no || ''}"`,
      `"${item.record_number || ''}"`,
      `"${item.reference || ''}"`,
      `"${item.recipient || ''}"`,
      `"${(item.subject || '').replace(/"/g, '""')}"`,
      `"${item.date || ''}"`,
      `"${item.delivery_method || ''}"`,
      `"${item.sender_employee || item.editor_employee || actorName}"`,
      `"${OUTGOING_STATUS_META[item.status]?.label || 'قيد المتابعة'}"`
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `سجل_البريد_الصادر_أوباري_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintOutgoingRegistryReport = () => {
    const today = new Date().toLocaleDateString('ar-LY', { year: 'numeric', month: 'long', day: 'numeric' });
    const html = `
      <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 25px; color: #0a192f;">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px;">
          <div style="text-align: right;">
            <div style="font-size: 13px; font-weight: 800;">دولة ليبيا - وزارة الداخلية</div>
            <div style="font-size: 17px; font-weight: 900; color: #1e3a8a; margin: 3px 0;">مديرية أمن أوبـــــــــــاري</div>
            <div style="font-size: 12px; color: #475569;">مكتب المدير | قسم التوثيق والمحفوظات</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 20px; font-weight: 900; color: #1e3a8a;">كشف سجل قيود البريد الصادر العام</div>
            <div style="font-size: 12px; color: #64748b; margin-top: 4px;">إجمالي القيود المعتمدة: (${filteredOutgoing.length}) قيد</div>
          </div>
          <div style="text-align: left; font-size: 12px;">
            <div><strong>تاريخ الاستخراج:</strong> ${today}</div>
            <div><strong>صفة السجل:</strong> رسمي ومعتمد</div>
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 25px; text-align: right;">
          <thead>
            <tr style="background: #1e3a8a; color: #ffffff;">
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">الكود</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">رقم القيد</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">الرقم الإشاري</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a;">الجهة الموجه إليها</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a;">الموضوع</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">التاريخ</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">طريقة الإرسال</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">الحالة</th>
            </tr>
          </thead>
          <tbody>
            ${filteredOutgoing.map((item, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#f8fafc' : '#ffffff'};">
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center; font-weight: 700; color: #1e3a8a;">${item.code_no || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center; font-weight: 800; color: #dc2626;">${item.record_number || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center; font-weight: 700;">${item.reference || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; font-weight: 700; color: #1e3a8a;">${item.recipient || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1;">${item.subject || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.date || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.delivery_method || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center; font-weight: 700;">${OUTGOING_STATUS_META[item.status]?.shortLabel || 'قيد المتابعة'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div style="display: flex; justify-content: space-between; text-align: center; margin-top: 40px; padding: 0 50px;">
          <div>
            <div style="font-weight: 800; font-size: 13px;">مسؤول السجلات والمحفوظات</div>
            <div style="margin-top: 35px; font-size: 13px; font-weight: 700;">${actorName}</div>
          </div>
          <div>
            <div style="font-weight: 800; font-size: 13px;">مدير مديرية أمن أوباري</div>
            <div style="margin-top: 35px; font-size: 14px; font-weight: 900; color: #1e3a8a;">لواء / موسى سعد محمد البدين</div>
          </div>
        </div>
      </div>
    `;
    printDocumentInIframe(html, 'كشف_سجل_البريد_الصادر');
  };

  const handleExportIncomingToExcel = () => {
    if (filteredIncoming.length === 0) {
      alert('لا توجد سجلات بريد وارد لتصديرها');
      return;
    }
    const headers = ['الرقم الإشاري', 'الرسالة المرتبطة', 'الجهة الوارد منها', 'الموضوع', 'تاريخ الاستلام', 'طريقة الاستلام', 'المستلم', 'حالة الإجراء'];
    const rows = filteredIncoming.map(item => [
      `"${item.incoming_reference || item.reference || ''}"`,
      `"${item.linked_reference || item.reply_to_reference || ''}"`,
      `"${item.source_entity || ''}"`,
      `"${(item.subject || '').replace(/"/g, '""')}"`,
      `"${item.date || ''} ${item.time || ''}"`,
      `"${item.receive_method || item.delivery_method || ''}"`,
      `"${item.receiver_employee || actorName}"`,
      `"${INCOMING_STATUS_META[item.status]?.shortLabel || 'تحت الإجراء'}"`
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `سجل_البريد_الوارد_أوباري_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintIncomingRegistryReport = () => {
    const today = new Date().toLocaleDateString('ar-LY', { year: 'numeric', month: 'long', day: 'numeric' });
    const html = `
      <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 25px; color: #0a192f;">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px;">
          <div style="text-align: right;">
            <div style="font-size: 13px; font-weight: 800;">دولة ليبيا - وزارة الداخلية</div>
            <div style="font-size: 17px; font-weight: 900; color: #1e3a8a; margin: 3px 0;">مديرية أمن أوبـــــــــــاري</div>
            <div style="font-size: 12px; color: #475569;">مكتب المدير | قسم التوثيق والمحفوظات</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 20px; font-weight: 900; color: #1e3a8a;">كشف سجل قيود البريد الوارد العام</div>
            <div style="font-size: 12px; color: #64748b; margin-top: 4px;">إجمالي القيود: (${filteredIncoming.length}) قيد</div>
          </div>
          <div style="text-align: left; font-size: 12px;">
            <div><strong>تاريخ الاستخراج:</strong> ${today}</div>
            <div><strong>صفة السجل:</strong> رسمي ومعتمد</div>
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 25px; text-align: right;">
          <thead>
            <tr style="background: #1e3a8a; color: #ffffff;">
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">الرقم الإشاري</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">الرسالة المرتبطة</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a;">الجهة الوارد منها</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a;">الموضوع</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">تاريخ الاستلام</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">طريقة الاستلام</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">المستلم</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">الحالة</th>
            </tr>
          </thead>
          <tbody>
            ${filteredIncoming.map((item, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#f8fafc' : '#ffffff'};">
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center; font-weight: 700; color: #1e3a8a;">${item.incoming_reference || item.reference || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.linked_reference || item.reply_to_reference || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; font-weight: 700; color: #1e3a8a;">${item.source_entity || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1;">${item.subject || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.date || ''} ${item.time || ''}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.receive_method || item.delivery_method || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.receiver_employee || actorName}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center; font-weight: 700;">${INCOMING_STATUS_META[item.status]?.shortLabel || 'تحت الإجراء'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div style="display: flex; justify-content: space-between; text-align: center; margin-top: 40px; padding: 0 50px;">
          <div>
            <div style="font-weight: 800; font-size: 13px;">مستلم وقيد الوارد</div>
            <div style="margin-top: 35px; font-size: 13px; font-weight: 700;">${actorName}</div>
          </div>
          <div>
            <div style="font-weight: 800; font-size: 13px;">مدير مديرية أمن أوباري</div>
            <div style="margin-top: 35px; font-size: 14px; font-weight: 900; color: #1e3a8a;">لواء / موسى سعد محمد البدين</div>
          </div>
        </div>
      </div>
    `;
    printDocumentInIframe(html, 'كشف_سجل_البريد_الوارد');
  };

  // Filtered Outgoing List (using normalizeArabicText)
  const filteredOutgoing = useMemo(() => {
    const q = searchTerm.trim() ? normalizeArabicText(searchTerm.trim()) : '';
    return outgoingList.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        normalizeArabicText(item.subject || '').includes(q) ||
        normalizeArabicText(item.recipient || '').includes(q) ||
        normalizeArabicText(item.reference || '').includes(q) ||
        normalizeArabicText(item.reply_to_reference || '').includes(q) ||
        normalizeArabicText(item.code_no || '').includes(q) ||
        normalizeArabicText(String(item.record_number || '')).includes(q) ||
        normalizeArabicText(item.sender_employee || '').includes(q)
      );
    });
  }, [outgoingList, searchTerm, statusFilter]);

  // Filtered Incoming List (using normalizeArabicText)
  const filteredIncoming = useMemo(() => {
    const q = searchTerm.trim() ? normalizeArabicText(searchTerm.trim()) : '';
    return incomingList.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        normalizeArabicText(item.subject || '').includes(q) ||
        normalizeArabicText(item.source_entity || '').includes(q) ||
        normalizeArabicText(item.incoming_reference || item.reference || '').includes(q) ||
        normalizeArabicText(item.linked_reference || item.reply_to_reference || '').includes(q) ||
        normalizeArabicText(item.receiver_employee || '').includes(q)
      );
    });
  }, [incomingList, searchTerm, statusFilter]);

  // لوحة محرر الرسائل الرسمية المتكاملة (نصوص، ترويسة، خطوط، أدعية واستفتاحات، توقيع وختم وتوزيع)
  const renderLetterEditorPanel = () => {
    if (!previewLetter) return null;
    return (
      <div className="full-document-editor-panel">
        {/* Subtabs bar */}
        <div className="editor-subtabs-bar">
          <button
            type="button"
            className={`subtab-btn ${activeDesignerSubtab === 'body' ? 'active' : ''}`}
            onClick={() => setActiveDesignerSubtab('body')}
          >
            <Type size={15} />
            <span>نص الرسالة والتنسيق ونوع الخط</span>
          </button>
          <button
            type="button"
            className={`subtab-btn ${activeDesignerSubtab === 'meta' ? 'active' : ''}`}
            onClick={() => setActiveDesignerSubtab('meta')}
          >
            <Building2 size={15} />
            <span>الترويسة والمرجع والمخاطب</span>
          </button>
          <button
            type="button"
            className={`subtab-btn ${activeDesignerSubtab === 'signature_cc' ? 'active' : ''}`}
            onClick={() => setActiveDesignerSubtab('signature_cc')}
          >
            <Shield size={15} />
            <span>التوقيع والختم وجهات التوزيع (CC)</span>
          </button>
        </div>

        <div className="editor-tab-pane">
          {/* SUBTAB 1: BODY & TYPOGRAPHY */}
          {activeDesignerSubtab === 'body' && (
            <div>
              {/* Rich Typography Toolbar */}
              <div className="rich-editor-toolbar">
                {/* Text Style: Bold, Italic, Underline */}
                <div className="toolbar-group">
                  <button
                    type="button"
                    className={`btn-format ${(previewLetter.font_weight === 'bold' || previewLetter.font_weight === '800') ? 'active' : ''}`}
                    onClick={() => setPreviewLetter(prev => ({
                      ...prev,
                      font_weight: (prev.font_weight === 'bold' || prev.font_weight === '800') ? 'normal' : 'bold'
                    }))}
                    title="خط عريض (Bold)"
                  >
                    <Bold size={15} />
                  </button>
                  <button
                    type="button"
                    className={`btn-format ${previewLetter.font_style === 'italic' ? 'active' : ''}`}
                    onClick={() => setPreviewLetter(prev => ({
                      ...prev,
                      font_style: prev.font_style === 'italic' ? 'normal' : 'italic'
                    }))}
                    title="خط مائل (Italic)"
                  >
                    <Italic size={15} />
                  </button>
                  <button
                    type="button"
                    className={`btn-format ${previewLetter.text_decoration === 'underline' ? 'active' : ''}`}
                    onClick={() => setPreviewLetter(prev => ({
                      ...prev,
                      text_decoration: prev.text_decoration === 'underline' ? 'none' : 'underline'
                    }))}
                    title="تسطير تحته خط (Underline)"
                  >
                    <Underline size={15} />
                  </button>
                </div>

                {/* Alignment: Right, Center, Justify */}
                <div className="toolbar-group">
                  <button
                    type="button"
                    className={`btn-format ${(previewLetter.text_align === 'right' || !previewLetter.text_align) ? 'active' : ''}`}
                    onClick={() => setPreviewLetter(prev => ({ ...prev, text_align: 'right' }))}
                    title="محاذاة لليمين"
                  >
                    <AlignRight size={15} />
                  </button>
                  <button
                    type="button"
                    className={`btn-format ${previewLetter.text_align === 'center' ? 'active' : ''}`}
                    onClick={() => setPreviewLetter(prev => ({ ...prev, text_align: 'center' }))}
                    title="محاذاة في الوسط"
                  >
                    <AlignCenter size={15} />
                  </button>
                  <button
                    type="button"
                    className={`btn-format ${previewLetter.text_align === 'justify' ? 'active' : ''}`}
                    onClick={() => setPreviewLetter(prev => ({ ...prev, text_align: 'justify' }))}
                    title="ضبط الكشيدة (Justify)"
                  >
                    <AlignJustify size={15} />
                  </button>
                </div>

                {/* Font Family Selector */}
                <div className="toolbar-group">
                  <label className="toolbar-lbl">نوع الخط:</label>
                  <select
                    className="toolbar-select font-family-select"
                    value={previewLetter.font_family || "'Cairo', sans-serif"}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, font_family: e.target.value }))}
                    style={{ minWidth: '175px', fontWeight: 'bold' }}
                  >
                    {OFFICIAL_EDITOR_FONTS.map((f) => (
                      <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Font Size Selector */}
                <div className="toolbar-group">
                  <label className="toolbar-lbl">حجم الخط:</label>
                  <select
                    className="toolbar-select"
                    value={previewLetter.font_size || '16px'}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, font_size: e.target.value }))}
                  >
                    <option value="14px">14px (صغير)</option>
                    <option value="16px">16px (قياسي رسمي)</option>
                    <option value="17px">17px (متوسط واضح)</option>
                    <option value="18px">18px (متوسط)</option>
                    <option value="20px">20px (كبير)</option>
                    <option value="22px">22px (عريض جداً)</option>
                  </select>
                </div>

                {/* Line Height Selector */}
                <div className="toolbar-group">
                  <label className="toolbar-lbl">تباعد الأسطر:</label>
                  <select
                    className="toolbar-select"
                    value={previewLetter.line_height || '1.9'}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, line_height: e.target.value }))}
                  >
                    <option value="1.6">1.6 (متقارب)</option>
                    <option value="1.8">1.8 (متوسط)</option>
                    <option value="1.9">1.9 (رسمي معتمد)</option>
                    <option value="2.1">2.1 (متباعد وواضح)</option>
                    <option value="2.4">2.4 (عريض التباعد)</option>
                  </select>
                </div>

                {/* Text Color Selector */}
                <div className="toolbar-group">
                  <label className="toolbar-lbl">اللون:</label>
                  <select
                    className="toolbar-select"
                    value={previewLetter.text_color || '#000000'}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, text_color: e.target.value }))}
                  >
                    <option value="#000000">أسود داكن (#000000)</option>
                    <option value="#0a192f">كحلي سيادي (#0a192f)</option>
                    <option value="#1e3a8a">أزرق ملكي (#1e3a8a)</option>
                    <option value="#1e293b">رمادي غامق (#1e293b)</option>
                  </select>
                </div>
              </div>

              {/* Salutations & Greetings Grid (التحيات والاستفتاح النبوي ودعاء الختام - عناصر الرسالة القديمة المعتمدة) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                <div className="editor-input-group">
                  <label className="editor-control-lbl">التحية والافتتاحية الأولى:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.greeting_1 !== undefined ? previewLetter.greeting_1 : (previewLetter.greeting || 'بعد التحيـــــة والســــلام ،،،')}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, greeting_1: e.target.value, greeting: e.target.value }))}
                    placeholder="بعد التحيـــــة والســــلام ،،،"
                  />
                </div>

                <div className="editor-input-group">
                  <label className="editor-control-lbl">دعاء الختام والبركة:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.prayer_line !== undefined ? previewLetter.prayer_line : 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه'}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, prayer_line: e.target.value }))}
                    placeholder="وفقكم الله لما فيه خدمة الوطن والمواطن..."
                  />
                </div>
              </div>

              <div className="editor-input-group" style={{ marginBottom: '10px' }}>
                <label className="editor-control-lbl">الاستفتاح النبوي (التحية الثانية المعتمدة):</label>
                <input
                  type="text"
                  className="editor-text-input"
                  value={previewLetter.greeting_2 !== undefined ? previewLetter.greeting_2 : 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد'}
                  onChange={(e) => setPreviewLetter(prev => ({ ...prev, greeting_2: e.target.value }))}
                  placeholder="الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد"
                />
              </div>

              {/* Quick Official Phrases Chips */}
              <div className="quick-phrases-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <Sparkles size={14} color="#1d4ed8" />
                  <span style={{ fontSize: '11.5px', fontWeight: '800', color: '#1e40af' }}>
                    صيغ رسمية جاهزة للرسائل والمراسلات (انقر للإدراج السريع):
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  <button
                    type="button"
                    className="phrase-chip"
                    onClick={() => insertPhraseIntoLetterBody('إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة.')}
                  >
                    + من حيث الاختصاص واتخاذ اللازم
                  </button>
                  <button
                    type="button"
                    className="phrase-chip"
                    onClick={() => insertPhraseIntoLetterBody('يرجى التكرم بالإيعاز للمختصين طرفكم بموافاتنا بتقرير أمني مفصل وعاجل بالخصوص.')}
                  >
                    + الإيعاز بالموافاة بتقرير مفصل
                  </button>
                  <button
                    type="button"
                    className="phrase-chip"
                    onClick={() => insertPhraseIntoLetterBody('نحيل إليكم طيه الأوراق والمحاضر المتعلقة بالموضوع المذكور أعلاه للتفضل بالاطلاع والإجراء.')}
                  >
                    + نحيل إليكم طيه الأوراق والمحاضر
                  </button>
                  <button
                    type="button"
                    className="phrase-chip"
                    onClick={() => insertPhraseIntoLetterBody('بناءً على تعليمات وتوجيهات السيد اللواء مدير مديرية أمن أوباري بالخصوص.')}
                  >
                    + بناءً على تعليمات السيد اللواء مدير الأمن
                  </button>
                  <button
                    type="button"
                    className="phrase-chip"
                    onClick={() => insertPhraseIntoLetterBody('شاكرين لكم حسن تعاونكم الدائم معنا لما فيه خدمة الوطن والصالح الأمني العام.')}
                  >
                    + شاكرين حسن تعاونكم الدائم
                  </button>
                </div>
              </div>

              {/* Main Letter Body & Tables Editor */}
              <RichBodyWithTablesEditor
                value={previewLetter.letter_body || ''}
                onChange={(nextBody) => setPreviewLetter(prev => ({ ...prev, letter_body: nextBody }))}
                label="متن ونص الرسالة الرسمية (مع دعم الجداول المدمجة):"
                placeholder="اكتب هنا نص الرسالة والتوجيهات الأمنية الرسمية، أو أدرج جدولاً رسمياً من شريط الأدوات أعلاه..."
                textareaStyle={{
                  fontFamily: previewLetter.font_family || "'Cairo', sans-serif",
                  fontSize: previewLetter.font_size || '16px',
                  lineHeight: previewLetter.line_height || '1.9',
                  textAlign: previewLetter.text_align || 'right',
                  fontWeight: previewLetter.font_weight || 'normal',
                  fontStyle: previewLetter.font_style || 'normal',
                  textDecoration: previewLetter.text_decoration || 'none',
                  color: previewLetter.text_color || '#000000'
                }}
              />
            </div>
          )}

          {/* SUBTAB 2: METADATA & RECIPIENT */}
          {activeDesignerSubtab === 'meta' && (
            <div>
              <div className="grid-2-controls" style={{ marginBottom: '12px' }}>
                <div>
                  <label className="editor-control-lbl">المخاطب الرئيسي (الجهة أو الشخص):</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.recipient_title || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, recipient_title: e.target.value }))}
                    placeholder="إلى السيد / آمر المنطقة العسكرية الجنوبية"
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">الموضوع (بخصوص):</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.subject || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, subject: e.target.value }))}
                    placeholder="موضوع الرسالة"
                  />
                </div>
              </div>

              <div className="grid-4-controls" style={{ marginBottom: '12px' }}>
                <div>
                  <label className="editor-control-lbl">الرقم الإشاري:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.reference || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, reference: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">رقم القيد:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.record_number || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, record_number: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">التاريخ (الموافق):</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.date || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">كود الرسالة (Code No):</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.code_no || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, code_no: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid-2-controls" style={{ marginBottom: '12px' }}>
                <div>
                  <label className="editor-control-lbl">إشارة إلى مراسلتكم رقم:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.reply_to_reference || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, reply_to_reference: e.target.value }))}
                    placeholder="مثال: 1.2/2026"
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">بتاريخ:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.reply_date || ''}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, reply_date: e.target.value }))}
                    placeholder="مثال: 10/10/2026"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SUBTAB 3: SIGNER, STAMP & CC DISTRIBUTION LIST */}
          {activeDesignerSubtab === 'signature_cc' && (
            <div>
              {/* Signer rank & name */}
              <div className="grid-2-controls" style={{ marginBottom: '14px' }}>
                <div>
                  <label className="editor-control-lbl">اسم المسؤول الموقّع:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.signer_name || 'لواء / موسى سعد محمد البدين'}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, signer_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">صفة ورتبة الموقّع:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.signer_title || 'مدير مديرية أمن أوباري'}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, signer_title: e.target.value }))}
                  />
                </div>
              </div>

              {/* Official Stamp & Signature Toggles */}
              <div style={{ display: 'flex', gap: '20px', padding: '12px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}>
                  <input
                    type="checkbox"
                    checked={previewLetter.show_stamp !== false}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, show_stamp: e.target.checked }))}
                  />
                  <span>إظهار ختم المديرية الرسمي</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}>
                  <input
                    type="checkbox"
                    checked={previewLetter.show_signature !== false}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, show_signature: e.target.checked }))}
                  />
                  <span>إظهار التوقيع الرسمي</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}>
                  <input
                    type="checkbox"
                    checked={previewLetter.show_qr !== false}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, show_qr: e.target.checked }))}
                  />
                  <span>إظهار باركود التحقق الأمني (QR)</span>
                </label>
              </div>

              {/* Dynamic CC List Management */}
              <div style={{ marginBottom: '16px' }}>
                <label className="editor-control-lbl" style={{ marginBottom: '8px' }}>
                  جهات التوزيع والإحاطة (صورة منه إلى :-):
                </label>
                
                {/* List of current CC entities */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  {(Array.isArray(previewLetter.cc_list) ? previewLetter.cc_list : []).map((ccItem, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 10px',
                        background: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 'bold',
                        color: '#1e293b'
                      }}
                    >
                      <span>{ccItem}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCcItem(idx)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ef4444',
                          cursor: 'pointer',
                          padding: '0 2px',
                          display: 'flex',
                          alignItems: 'center'
                        }}
                        title="حذف هذه الجهة"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add New CC Entity Form */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    className="editor-text-input"
                    placeholder="أدخل اسم الجهة أو المسؤول (مثال: السيد / مدير إدارة البحث الجنائي)..."
                    value={newCcEntity}
                    onChange={(e) => setNewCcEntity(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCcItem();
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={handleAddCcItem}
                    className="btn-toolbar-save"
                    style={{ padding: '7px 16px', fontSize: '12.5px', whiteSpace: 'nowrap' }}
                  >
                    <Plus size={14} />
                    <span>إضافة جهة</span>
                  </button>
                </div>
              </div>

              {/* Footer Details */}
              <div className="grid-4-controls">
                <div>
                  <label className="editor-control-lbl">المحرر:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.editor_employee || actorName}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, editor_employee: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">الطباعة:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={previewLetter.print_employee || actorName}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, print_employee: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">رقم الهاتف:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={resolveOfficialPhone(previewLetter.phone)}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, phone: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="editor-control-lbl">البريد الإلكتروني:</label>
                  <input
                    type="text"
                    className="editor-text-input"
                    value={resolveOfficialEmail(previewLetter.email)}
                    onChange={(e) => setPreviewLetter(prev => ({ ...prev, email: e.target.value }))}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mail-section-container">
      {/* Top Banner & Sub-Tabs Navigation */}
      <div className="mail-header-tabs-bar">
        <div className="mail-title-badge-area">
          <div className="mail-gold-indicator" />
          <div className="mail-title-group">
            <h1>إدارة البريد والمراسلات الرسمية</h1>
            <span>مديرية أمن أوباري | التوثيق الرقمي للصادر والوارد وتصميم الرسائل الرسمية المعتمدة</span>
          </div>
        </div>

        <div className="mail-nav-tabs">
          <button
            type="button"
            className={`mail-tab-btn ${activeTab === 'outgoing' ? 'active' : ''}`}
            onClick={() => { setActiveTab('outgoing'); setStatusFilter('all'); }}
          >
            <Send size={16} />
            <span>سجل البريد الصادر</span>
            <span className="tab-count-pill">{outgoingList.length}</span>
          </button>

          <button
            type="button"
            className={`mail-tab-btn ${activeTab === 'incoming' ? 'active' : ''}`}
            onClick={() => { setActiveTab('incoming'); setStatusFilter('all'); }}
          >
            <Inbox size={16} />
            <span>سجل البريد الوارد</span>
            <span className="tab-count-pill">{incomingList.length}</span>
          </button>

          <button
            type="button"
            className={`mail-tab-btn ${activeTab === 'letter_designer' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('letter_designer');
              if (outgoingList.length > 0) setPreviewLetter(outgoingList[0]);
            }}
          >
            <FileText size={16} />
            <span>محرر ومصمم الرسائل الرسمية</span>
          </button>

          <button
            type="button"
            className={`mail-tab-btn ${activeTab === 'referred' ? 'active' : ''}`}
            onClick={() => setActiveTab('referred')}
          >
            <Share2 size={16} />
            <span>البريد المحال وتأشيرات مدير الأمن</span>
            <span className="tab-count-pill">{referredList.length}</span>
          </button>
        </div>
      </div>

      {/* Floating Notification */}
      {notificationMsg && (
        <div className="moi-success-notification">
          <CheckCircle2 size={18} color="#16a34a" />
          <span>{notificationMsg}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. OUTGOING MAIL TAB (Exact match to Image 1)                            */}
      {/* ========================================================================= */}
      {activeTab === 'outgoing' && (
        <div className="mail-tab-content-wrapper">
          {/* Outgoing Form Card matching Image 1 */}
          <div className="mail-official-card">
            {/* Header row with title and print all button */}
            <div className="mail-card-header-row">
              <div className="mail-section-title-with-bar">
                <span className="orange-vertical-bar" />
                <div className="section-title-text">
                  <h3>سجل البريد الصادر</h3>
                  <div className="official-feather-badge">📯</div>
                </div>
              </div>

              <button
                type="button"
                className="btn-print-full-register"
                onClick={() => {
                  setRegisterPrintType('outgoing');
                  setShowRegisterPrintModal(true);
                }}
              >
                <Printer size={15} />
                <span>طباعة كل السجل الصادر</span>
              </button>
            </div>

            {/* Form matching Image 1 grid */}
            <form onSubmit={handleSaveOutgoing} className="official-mail-form">
              {/* Row 1: Code No, رقم القيد, الرقم الإشاري, رد على */}
              <div className="form-fields-grid-4">
                {/* 1. Code No */}
                <div className="mail-input-group">
                  <label>الكود (Code No):</label>
                  <input
                    type="text"
                    className="mail-input input-blue-border"
                    placeholder="مثال: 001-2026"
                    value={outgoingForm.code_no}
                    onChange={(e) => setOutgoingForm({ ...outgoingForm, code_no: e.target.value })}
                    required
                  />
                </div>

                {/* 2. رقم القيد */}
                <div className="mail-input-group">
                  <label>رقم القيد:</label>
                  <input
                    type="text"
                    className="mail-input input-red-border"
                    placeholder="مثال: 150"
                    value={outgoingForm.record_number}
                    onChange={(e) => setOutgoingForm({ ...outgoingForm, record_number: e.target.value })}
                    required
                  />
                </div>

                {/* 3. الرقم الإشاري */}
                <div className="mail-input-group">
                  <label>الرقم الإشاري:</label>
                  <input
                    type="text"
                    className="mail-input"
                    placeholder="مثال: 12/2026"
                    value={outgoingForm.reference}
                    onChange={(e) => setOutgoingForm({ ...outgoingForm, reference: e.target.value })}
                    required
                  />
                </div>

                {/* 4. رد على (إشاري الوارد) */}
                <div className="mail-input-group">
                  <label>رد على (إشاري الوارد):</label>
                  <input
                    type="text"
                    className="mail-input"
                    placeholder="اختياري: يُترك فارغاً إن لم يكن رداً..."
                    value={outgoingForm.reply_to_reference}
                    onChange={(e) => setOutgoingForm({ ...outgoingForm, reply_to_reference: e.target.value })}
                  />
                </div>
              </div>

              {/* Row 2: الجهة الموجه إليها, الموافق (التاريخ) */}
              <div className="form-fields-grid-2" style={{ marginTop: '16px' }}>
                {/* الجهة الموجه إليها مع بحث ذكي */}
                <div className="mail-input-group position-relative">
                  <label>الجهة الموجه إليها:</label>
                  <input
                    type="text"
                    className="mail-input input-smart-search"
                    placeholder="الجهة الموجه إليها (بحث ذكي...)"
                    value={outgoingForm.recipient}
                    onChange={(e) => {
                      setOutgoingForm({ ...outgoingForm, recipient: e.target.value });
                      setShowRecipientSuggestions(true);
                    }}
                    onFocus={() => setShowRecipientSuggestions(true)}
                    required
                  />
                  {showRecipientSuggestions && (
                    <div className="smart-entity-suggestions">
                      <div className="suggestions-header">الجهات الأمنية والقيادية المقترحة:</div>
                      {ENTITY_SUGGESTIONS.map((item, idx) => (
                        <div
                          key={idx}
                          className="suggestion-row"
                          onClick={() => {
                            setOutgoingForm({ ...outgoingForm, recipient: item });
                            setShowRecipientSuggestions(false);
                          }}
                        >
                          <Building2 size={13} color="#1e3a8a" />
                          <span>{item}</span>
                        </div>
                      ))}
                      <div className="suggestions-footer" onClick={() => setShowRecipientSuggestions(false)}>إغلاق القائمة ✕</div>
                    </div>
                  )}
                </div>

                {/* الموافق (التاريخ) */}
                <div className="mail-input-group">
                  <label>الموافق (التاريخ):</label>
                  <div className="date-input-wrap">
                    <input
                      type="text"
                      className="mail-input"
                      placeholder="فنس/رهش/موي"
                      value={outgoingForm.date}
                      onChange={(e) => setOutgoingForm({ ...outgoingForm, date: e.target.value })}
                      required
                    />
                    <Calendar size={16} className="date-icon-inside" />
                  </div>
                </div>
              </div>

              {/* Row 3: بخصوص (الموضوع) */}
              <div className="mail-input-group" style={{ marginTop: '16px' }}>
                <label>بخصوص (الموضوع):</label>
                <input
                  type="text"
                  className="mail-input mail-subject-input"
                  placeholder="اكتب الموضوع بدقة..."
                  value={outgoingForm.subject}
                  onChange={(e) => setOutgoingForm({ ...outgoingForm, subject: e.target.value })}
                  required
                />
              </div>

              {/* نص الرسالة الرسمية الصادرة (متن الخطاب والتوجيهات) */}
              <div className="mail-input-group" style={{ marginTop: '16px' }}>
                <label>متن وتوجيهات الرسالة الرسمية الصادرة (نص الخطاب):</label>
                <textarea
                  rows={3}
                  className="mail-input"
                  style={{ resize: 'vertical', minHeight: '75px', lineHeight: '1.8' }}
                  placeholder="اكتب هنا متن الرسالة والتوجيهات الأمنية (مثال: إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة)..."
                  value={outgoingForm.letter_body}
                  onChange={(e) => setOutgoingForm({ ...outgoingForm, letter_body: e.target.value })}
                />
              </div>

              {/* Row 4: طريقة الإرسال, الموظف المرسل, حالة التسليم, اختيار ملف */}
              <div className="form-fields-grid-4" style={{ marginTop: '16px', alignItems: 'flex-end' }}>
                {/* طريقة الإرسال */}
                <div className="mail-input-group">
                  <label>طريقة الإرسال:</label>
                  <select
                    className="mail-select"
                    value={outgoingForm.delivery_method}
                    onChange={(e) => setOutgoingForm({ ...outgoingForm, delivery_method: e.target.value })}
                  >
                    <option value="إلكتروني (منظومة/إيميل)">إلكتروني (منظومة/إيميل)</option>
                    <option value="يدوي / ورقي">يدوي / ورقي بموجب كشف</option>
                    <option value="بريد رسمي مسجل">بريد رسمي مسجل</option>
                    <option value="برقية لاسلكية / فاكس">برقية لاسلكية / فاكس</option>
                  </select>
                </div>

                {/* الموظف المرسل */}
                <div className="mail-input-group">
                  <label>الموظف المرسل:</label>
                  <ForceNameAutocomplete
                    value={outgoingForm.sender_employee}
                    onChange={(val) => setOutgoingForm({ ...outgoingForm, sender_employee: val })}
                    onSelect={(m) => setOutgoingForm({ ...outgoingForm, sender_employee: m.name })}
                    forceMembers={forceMembers}
                    placeholder="اكتب أول حرف لعرض الأسماء المطابقة..."
                    required
                  />
                </div>

                {/* حالة التسليم */}
                <div className="mail-input-group">
                  <label>حالة التسليم:</label>
                  <select
                    className="mail-select status-select-green"
                    value={outgoingForm.status}
                    onChange={(e) => setOutgoingForm({ ...outgoingForm, status: e.target.value })}
                  >
                    <option value="delivered">✅ تم التسليم (مغلق)</option>
                    <option value="pending">⏳ قيد الإرسال والمتابعة</option>
                    <option value="action_required">⚡ محال لاتخاذ إجراء</option>
                  </select>
                </div>

                {/* اختيار ملف */}
                <div className="mail-input-group">
                  <label>المرفقات والملفات (رفع فعلي حتى 5MB):</label>
                  <div className="file-attachment-box">
                    <label className="btn-choose-file">
                      <span>اختيار ملف</span>
                      <input
                        type="file"
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const encoded = await readFileAsDataUrl(file);
                            setOutgoingForm(prev => ({
                              ...prev,
                              attachment_name: encoded.name,
                              attachment_data: encoded.data
                            }));
                          } catch (err) {
                            alert(err.message);
                          }
                        }}
                      />
                    </label>
                    <span className="file-chosen-status" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>{outgoingForm.attachment_name || 'لم يتم اختيار أي ملف'}</span>
                      {outgoingForm.attachment_name && (
                        <button
                          type="button"
                          onClick={() => setOutgoingForm(prev => ({ ...prev, attachment_name: '', attachment_data: '' }))}
                          title="إزالة المرفق"
                          style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', padding: 0 }}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {replyingIncomingId && (
                <div style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '8px', background: '#eff6ff', border: '1px solid #93c5fd', color: '#1e40af', fontSize: '12.5px', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>🔗 جاري إعداد رد صادر مرتبط بالبريد الوارد ({outgoingForm.reply_to_reference}) — سيتم تحديث حالة الوارد إلى "تم الرد" تلقائياً عند الحفظ.</span>
                  <button type="button" onClick={() => setReplyingIncomingId(null)} style={{ background: 'none', border: 'none', color: '#1e40af', cursor: 'pointer', fontWeight: 900 }}>إلغاء الربط ✕</button>
                </div>
              )}

              {editingOutgoingId && (
                <div style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', fontSize: '12.5px', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>✏️ وضع تعديل السجل الصادر ({outgoingForm.reference || outgoingForm.code_no})</span>
                  <button type="button" onClick={handleResetOutgoingForm} style={{ background: 'none', border: 'none', color: '#b45309', cursor: 'pointer', fontWeight: 900 }}>إلغاء التعديل ✕</button>
                </div>
              )}

              {/* Submit Buttons (إصلاح وتكامل وتطوير أزرار الفورم عند المعاينة والطباعة والتفريغ) */}
              <div className="mail-form-submit-row" style={{ marginTop: '22px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="submit" className="btn-save-record" title="حفظ وتقييد السجل في قاعدة البيانات المركزية">
                  <Send size={16} />
                  <span>{editingOutgoingId ? 'حفظ التعديلات على الصادر' : 'حفظ وتقييد السجل'}</span>
                </button>

                <button
                  type="button"
                  className="btn-create-official-letter"
                  onClick={handlePreviewFromForm}
                  title="فتح نافذة المعاينة التفاعلية مع المحرر المزدوج A4"
                >
                  <Eye size={16} />
                  <span>معاينة وتحرير الرسالة (المحرر + A4)</span>
                </button>

                <button
                  type="button"
                  className="btn-save-and-print"
                  onClick={handleSaveAndPrintFromForm}
                  title="حفظ السجل في قاعدة البيانات وفتح أمر الطباعة الرسمي فوراً"
                >
                  <Printer size={16} />
                  <span>حفظ وطباعة الرسالة فوراً</span>
                </button>

                <button
                  type="button"
                  className="btn-reset-form"
                  onClick={handleResetOutgoingForm}
                  title="تفريغ حقول النموذج والبدء بسجل جديد"
                >
                  <RotateCcw size={15} />
                  <span>تفريغ الحقول</span>
                </button>
              </div>
            </form>
          </div>

          {/* Outgoing Mail Registry Table */}
          <div className="mail-table-card">
            {/* Top Bar: Title & Operational Actions Toolbar */}
            <div className="mail-table-top-bar">
              <div className="table-title-area">
                <h4>
                  <span>جدول قيود البريد الصادر المعتمد</span>
                  <span className="title-count-pill">{filteredOutgoing.length}</span>
                </h4>
                <span>سجل المراسلات الرسمية الصادرة عن مديرية أمن أوباري</span>
              </div>

              <div className="table-actions-toolbar">
                <button
                  type="button"
                  className="btn-toolbar-table-action btn-print-report"
                  onClick={handlePrintOutgoingRegistryReport}
                  title="طباعة كشف سجل البريد الصادر المعتمد (ورقة رسمية A4)"
                >
                  <Printer size={14} />
                  <span>طباعة الكشف</span>
                </button>
                <button
                  type="button"
                  className="btn-toolbar-table-action btn-export-excel"
                  onClick={handleExportOutgoingToExcel}
                  title="تصدير بيانات السجل كملف Excel / CSV"
                >
                  <Download size={14} />
                  <span>تصدير Excel</span>
                </button>
                <button
                  type="button"
                  className="btn-toolbar-table-action btn-refresh-table"
                  onClick={handleRefreshMailData}
                  title="تحديث ومزامنة بيانات السجل المركزي"
                >
                  <RefreshCw size={14} className={isRefreshing ? 'spin-anim' : ''} />
                  <span>تحديث</span>
                </button>
              </div>
            </div>

            {/* Dedicated Search & Filter Bar (شريط بحث احترافي رحب وواضح بدون ضغط أو تشويه) */}
            <div className="mail-table-search-bar">
              <div className="search-input-wrapper">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  className="mail-search-input"
                  placeholder="ابحث برقم القيد، الرقم الإشاري، الجهة، أو موضوع المراسلة..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="btn-clear-search"
                    onClick={() => setSearchTerm('')}
                    title="مسح البحث"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="search-filters-group">
                <div className="filter-select-wrapper">
                  <Filter size={14} className="filter-icon" />
                  <select
                    className="filter-select-mini"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">كافة الحالات</option>
                    <option value="delivered">✅ تم التسليم (مغلق)</option>
                    <option value="pending">⏳ قيد الإرسال والمتابعة</option>
                    <option value="action_required">⚡ محال لاتخاذ إجراء</option>
                  </select>
                </div>

                <div className="search-results-counter">
                  <span>السجلات: <strong>{filteredOutgoing.length}</strong></span>
                </div>
              </div>
            </div>

            <BulkSelectionBar
              selectedCount={outgoingSelection.selectedCount}
              visibleCount={filteredOutgoing.length}
              allVisibleSelected={outgoingSelection.areAllVisibleSelected(filteredOutgoing.map((o) => o.id))}
              onToggleSelectAll={() => outgoingSelection.toggleAllVisible(filteredOutgoing.map((o) => o.id))}
              onClearSelection={outgoingSelection.clearSelection}
              onDeleteSelected={() => runMailBulkDelete(outgoingSelection, setOutgoingList, 'ubari_outgoing_mail', outgoingList, 'رسائل صادرة', (item, set) => set.has(item.id))}
              isDeleting={outgoingSelection.isBulkDeleting}
              entityLabel="رسالة صادرة"
            />

            <div className="table-responsive-wrapper">
              <table className="mail-official-table">
                <thead>
                  <tr>
                    <th style={{ width: '38px', textAlign: 'center' }} title="تحديد الكل للحذف">
                      <input
                        type="checkbox"
                        checked={outgoingSelection.areAllVisibleSelected(filteredOutgoing.map((o) => o.id))}
                        onChange={() => outgoingSelection.toggleAllVisible(filteredOutgoing.map((o) => o.id))}
                        style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                      />
                    </th>
                    <th>الكود</th>
                    <th>رقم القيد</th>
                    <th>الرقم الإشاري</th>
                    <th>الجهة الموجه إليها</th>
                    <th>الموضوع</th>
                    <th>الموافق</th>
                    <th>طريقة الإرسال</th>
                    <th>المحرر</th>
                    <th>الحالة</th>
                    <th className="th-table-actions">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOutgoing.map((item) => (
                    <tr
                      key={item.id}
                      style={{ backgroundColor: outgoingSelection.isSelected(item.id) ? '#fef2f2' : undefined }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={outgoingSelection.isSelected(item.id)}
                          onChange={() => outgoingSelection.toggleItem(item.id)}
                          aria-label={`تحديد الصادر ${item.code_no || item.id}`}
                          style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                        />
                      </td>
                      <td>
                        <span className="code-badge-blue">{item.code_no}</span>
                      </td>
                      <td>
                        <span className="record-badge-red">{item.record_number}</span>
                      </td>
                      <td style={{ fontWeight: 700, color: '#0a192f', whiteSpace: 'nowrap' }}>{item.reference}</td>
                      <td className="recipient-cell" title={item.recipient} style={{ fontWeight: 700, color: '#1e3a8a' }}>
                        {item.recipient}
                      </td>
                      <td className="subject-cell" title={item.subject}>{item.subject}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{item.date}</td>
                      <td>
                        <span className="method-pill">{item.delivery_method}</span>
                      </td>
                      <td title={item.sender_employee || actorName}>
                        <span className="editor-cell-text">{item.sender_employee || actorName}</span>
                      </td>
                      <td>
                        <select
                          value={item.status || 'delivered'}
                          onChange={(e) => handleUpdateMailStatus('outgoing', item, e.target.value)}
                          title="تغيير حالة البريد الصادر مباشرة"
                          style={{
                            padding: '4px 8px',
                            borderRadius: '14px',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            border: '1px solid #cbd5e1',
                            cursor: 'pointer',
                            background: item.status === 'delivered' ? '#dcfce7' : item.status === 'action_required' ? '#fee2e2' : '#fef3c7',
                            color: item.status === 'delivered' ? '#166534' : item.status === 'action_required' ? '#991b1b' : '#92400e',
                            fontFamily: 'Cairo, sans-serif'
                          }}
                        >
                          <option value="delivered">✅ تم التسليم</option>
                          <option value="pending">⏳ قيد المتابعة</option>
                          <option value="action_required">⚡ محال للإجراء</option>
                        </select>
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div className="table-action-buttons">
                          <button
                            type="button"
                            className="btn-action-preview"
                            title="معاينة وطباعة الرسالة الرسمية"
                            onClick={() => handleOpenLetterPreview(item)}
                          >
                            <Printer size={13} />
                            <span>معاينة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-edit"
                            title="تحرير بيانات القيد وتعديله"
                            onClick={() => handleEditOutgoing(item)}
                          >
                            <Edit size={13} />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-print"
                            title="إحالة إلى قسم أو جهة مختصة"
                            onClick={() => setReferModalItem(item)}
                          >
                            <Share2 size={13} />
                            <span>إحالة</span>
                          </button>
                          {(item.attachment_name || item.has_attachment) && (
                            <button
                              type="button"
                              className="btn-action-preview"
                              title={`تحميل المرفق: ${item.attachment_name || 'ملف'}`}
                              onClick={() => handleDownloadAttachment(item)}
                            >
                              <Paperclip size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-action-delete"
                            title="حذف القيد من السجل"
                            onClick={() => handleDeleteOutgoing(item.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredOutgoing.length === 0 && (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                        لا توجد سجلات بريد صادر مطابقة لمعايير البحث الحالية
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}


      {/* ========================================================================= */}
      {/* 2. INCOMING MAIL TAB (Exact match to Image 2)                            */}
      {/* ========================================================================= */}
      {activeTab === 'incoming' && (
        <div className="mail-tab-content-wrapper">
          {/* Incoming Form Card matching Image 2 */}
          <div className="mail-official-card">
            {/* Header row with title and print all button */}
            <div className="mail-card-header-row">
              <div className="mail-section-title-with-bar">
                <span className="orange-vertical-bar" />
                <div className="section-title-text">
                  <h3>سجل البريد الوارد</h3>
                  <div className="official-feather-badge">📥</div>
                </div>
              </div>

              <button
                type="button"
                className="btn-print-full-register"
                onClick={() => {
                  setRegisterPrintType('incoming');
                  setShowRegisterPrintModal(true);
                }}
              >
                <Printer size={15} />
                <span>طباعة كل السجل الوارد</span>
              </button>
            </div>

            {/* Form matching Image 2 grid */}
            <form onSubmit={handleSaveIncoming} className="official-mail-form">
              {/* Row 1: رقم إشاري, الرقم الإشاري للرسالة المرتبطة (للردود), الجهة الوارد منها, التاريخ / الموافق */}
              <div className="form-fields-grid-4">
                {/* 1. رقم إشاري */}
                <div className="mail-input-group">
                  <label>رقم إشاري:</label>
                  <input
                    type="text"
                    className="mail-input input-blue-border"
                    placeholder="أدخل الرقم..."
                    value={incomingForm.incoming_reference}
                    onChange={(e) => setIncomingForm({ ...incomingForm, incoming_reference: e.target.value })}
                    required
                  />
                </div>

                {/* 2. الرقم الإشاري للرسالة المرتبطة (للردود) */}
                <div className="mail-input-group">
                  <label>الرقم الإشاري للرسالة المرتبطة (للردود):</label>
                  <input
                    type="text"
                    className="mail-input"
                    placeholder="الرقم الإشاري للرسالة المرتبطة (للردود)"
                    value={incomingForm.linked_reference}
                    onChange={(e) => setIncomingForm({ ...incomingForm, linked_reference: e.target.value })}
                  />
                </div>

                {/* 3. الجهة الوارد منها (بحث ذكي...) */}
                <div className="mail-input-group position-relative">
                  <label>الجهة الوارد منها (بحث ذكي...):</label>
                  <input
                    type="text"
                    className="mail-input input-smart-search input-blue-border"
                    placeholder="الجهة الوارد منها (بحث ذكي...)"
                    value={incomingForm.source_entity}
                    onChange={(e) => {
                      setIncomingForm({ ...incomingForm, source_entity: e.target.value });
                      setShowSourceSuggestions(true);
                    }}
                    onFocus={() => setShowSourceSuggestions(true)}
                    required
                  />
                  {showSourceSuggestions && (
                    <div className="smart-entity-suggestions">
                      <div className="suggestions-header">الجهات الرسمية المقترحة:</div>
                      {ENTITY_SUGGESTIONS.map((item, idx) => (
                        <div
                          key={idx}
                          className="suggestion-row"
                          onClick={() => {
                            setIncomingForm({ ...incomingForm, source_entity: item.replace('إلى السيد / ', '').replace('إلى ', '') });
                            setShowSourceSuggestions(false);
                          }}
                        >
                          <Building2 size={13} color="#1e3a8a" />
                          <span>{item.replace('إلى السيد / ', '').replace('إلى ', '')}</span>
                        </div>
                      ))}
                      <div className="suggestions-footer" onClick={() => setShowSourceSuggestions(false)}>إغلاق القائمة ✕</div>
                    </div>
                  )}
                </div>

                {/* 4. التاريخ / الموافق */}
                <div className="mail-input-group">
                  <label>الموافق (التاريخ):</label>
                  <div className="date-input-wrap">
                    <input
                      type="text"
                      className="mail-input"
                      placeholder="فنس/رهش/موي"
                      value={incomingForm.date}
                      onChange={(e) => setIncomingForm({ ...incomingForm, date: e.target.value })}
                      required
                    />
                    <Calendar size={16} className="date-icon-inside" />
                  </div>
                </div>
              </div>

              {/* Row 2: الموضوع */}
              <div className="mail-input-group" style={{ marginTop: '16px' }}>
                <label>الموضوع:</label>
                <input
                  type="text"
                  className="mail-input mail-subject-input"
                  placeholder="الموضوع"
                  value={incomingForm.subject}
                  onChange={(e) => setIncomingForm({ ...incomingForm, subject: e.target.value })}
                  required
                />
              </div>

              {/* Row 3: طريقة الاستلام, اسم الموظف المستلم, التاريخ والوقت, حالة الإجراء */}
              <div className="form-fields-grid-4" style={{ marginTop: '16px', alignItems: 'flex-end' }}>
                {/* طريقة الاستلام */}
                <div className="mail-input-group">
                  <label>طريقة الاستلام:</label>
                  <select
                    className="mail-select"
                    value={incomingForm.receive_method}
                    onChange={(e) => setIncomingForm({ ...incomingForm, receive_method: e.target.value })}
                  >
                    <option value="مناولة باليد (مراسل)">مناولة باليد (مراسل)</option>
                    <option value="بريد إلكتروني رسمي">بريد إلكتروني رسمي</option>
                    <option value="برقية لاسلكية / فاكس">برقية لاسلكية / فاكس</option>
                    <option value="بريد رسمي مسجل">بريد رسمي مسجل</option>
                  </select>
                </div>

                {/* اسم الموظف المستلم */}
                <div className="mail-input-group">
                  <label>اسم الموظف المستلم:</label>
                  <ForceNameAutocomplete
                    value={incomingForm.receiver_employee}
                    onChange={(val) => setIncomingForm({ ...incomingForm, receiver_employee: val })}
                    onSelect={(m) => setIncomingForm({ ...incomingForm, receiver_employee: m.name })}
                    forceMembers={forceMembers}
                    placeholder="اكتب أول حرف لعرض الأسماء المطابقة..."
                    required
                  />
                </div>

                {/* التاريخ والوقت */}
                <div className="mail-input-group">
                  <label>التاريخ والوقت:</label>
                  <div className="date-input-wrap">
                    <input
                      type="text"
                      className="mail-input"
                      placeholder="فنس/رهش/موي --:--"
                      value={`${incomingForm.date} ${incomingForm.time}`}
                      onChange={(e) => {
                        const parts = e.target.value.split(' ');
                        setIncomingForm({ ...incomingForm, date: parts[0] || incomingForm.date, time: parts[1] || incomingForm.time });
                      }}
                    />
                    <Clock size={16} className="date-icon-inside" />
                  </div>
                </div>

                {/* حالة الإجراء */}
                <div className="mail-input-group">
                  <label>حالة الإجراء:</label>
                  <select
                    className="mail-select status-select-amber"
                    value={incomingForm.status}
                    onChange={(e) => setIncomingForm({ ...incomingForm, status: e.target.value })}
                  >
                    <option value="in_progress">⏳ تحت الإجراء</option>
                    <option value="replied">✅ تم الرد والمتابعة</option>
                    <option value="referred">↗️ محال لسيادة اللواء</option>
                    <option value="archived">📁 محفوظ بالأرشيف</option>
                  </select>
                </div>
              </div>

              {/* Row 4: المرفقات */}
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div className="file-attachment-box" style={{ maxWidth: '420px' }}>
                  <label className="btn-choose-file">
                    <span>اختيار ملف (حتى 5MB)</span>
                    <input
                      type="file"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const encoded = await readFileAsDataUrl(file);
                          setIncomingForm(prev => ({
                            ...prev,
                            attachment_name: encoded.name,
                            attachment_data: encoded.data
                          }));
                        } catch (err) {
                          alert(err.message);
                        }
                      }}
                    />
                  </label>
                  <span className="file-chosen-status" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>{incomingForm.attachment_name || 'لم يتم اختيار أي ملف'}</span>
                    {incomingForm.attachment_name && (
                      <button
                        type="button"
                        onClick={() => setIncomingForm(prev => ({ ...prev, attachment_name: '', attachment_data: '' }))}
                        title="إزالة المرفق"
                        style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', padding: 0 }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </span>
                </div>
              </div>

              {editingIncomingId && (
                <div style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', fontSize: '12.5px', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>✏️ وضع تعديل السجل الوارد ({incomingForm.incoming_reference})</span>
                  <button type="button" onClick={handleResetIncomingForm} style={{ background: 'none', border: 'none', color: '#b45309', cursor: 'pointer', fontWeight: 900 }}>إلغاء التعديل ✕</button>
                </div>
              )}

              {/* Submit Button */}
              <div className="mail-form-submit-row" style={{ marginTop: '22px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button type="submit" className="btn-save-record">
                  <Inbox size={16} />
                  <span>{editingIncomingId ? 'حفظ تعديلات الوارد' : 'حفظ وتقييد'}</span>
                </button>
                <button type="button" className="btn-reset-form" onClick={handleResetIncomingForm}>
                  <RotateCcw size={15} />
                  <span>تفريغ الحقول</span>
                </button>
              </div>
            </form>
          </div>

          {/* Incoming Mail Registry Table */}
          <div className="mail-table-card">
            {/* Top Bar: Title & Operational Actions Toolbar */}
            <div className="mail-table-top-bar">
              <div className="table-title-area">
                <h4>
                  <span>جدول قيود البريد الوارد المعتمد</span>
                  <span className="title-count-pill">{filteredIncoming.length}</span>
                </h4>
                <span>سجل المعاملات والكتب الرسمية الواردة إلى مديرية أمن أوباري</span>
              </div>

              <div className="table-actions-toolbar">
                <button
                  type="button"
                  className="btn-toolbar-table-action btn-print-report"
                  onClick={handlePrintIncomingRegistryReport}
                  title="طباعة كشف سجل البريد الوارد المعتمد (ورقة رسمية A4)"
                >
                  <Printer size={14} />
                  <span>طباعة الكشف</span>
                </button>
                <button
                  type="button"
                  className="btn-toolbar-table-action btn-export-excel"
                  onClick={handleExportIncomingToExcel}
                  title="تصدير بيانات السجل كملف Excel / CSV"
                >
                  <Download size={14} />
                  <span>تصدير Excel</span>
                </button>
                <button
                  type="button"
                  className="btn-toolbar-table-action btn-refresh-table"
                  onClick={handleRefreshMailData}
                  title="تحديث ومزامنة بيانات السجل المركزي"
                >
                  <RefreshCw size={14} className={isRefreshing ? 'spin-anim' : ''} />
                  <span>تحديث</span>
                </button>
              </div>
            </div>

            {/* Dedicated Search Bar */}
            <div className="mail-table-search-bar">
              <div className="search-input-wrapper">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  className="mail-search-input"
                  placeholder="ابحث برقم الإشاري، الرسالة المرتبطة، الجهة الوارد منها، أو الموضوع..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="btn-clear-search"
                    onClick={() => setSearchTerm('')}
                    title="مسح البحث"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="search-filters-group">
                <div className="filter-select-wrapper">
                  <Filter size={14} className="filter-icon" />
                  <select
                    className="filter-select-mini"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">كافة الحالات</option>
                    <option value="in_progress">⏳ تحت الإجراء</option>
                    <option value="replied">✅ تم الرد والمتابعة</option>
                    <option value="referred">↗️ محال لسيادة اللواء</option>
                    <option value="archived">📁 محفوظ بالأرشيف</option>
                  </select>
                </div>

                <div className="search-results-counter">
                  <span>السجلات: <strong>{filteredIncoming.length}</strong></span>
                </div>
              </div>
            </div>

            <BulkSelectionBar
              selectedCount={incomingSelection.selectedCount}
              visibleCount={filteredIncoming.length}
              allVisibleSelected={incomingSelection.areAllVisibleSelected(filteredIncoming.map((i) => i.id))}
              onToggleSelectAll={() => incomingSelection.toggleAllVisible(filteredIncoming.map((i) => i.id))}
              onClearSelection={incomingSelection.clearSelection}
              onDeleteSelected={() => runMailBulkDelete(incomingSelection, setIncomingList, 'ubari_incoming_mail', incomingList, 'رسائل واردة', (item, set) => set.has(item.id))}
              isDeleting={incomingSelection.isBulkDeleting}
              entityLabel="رسالة واردة"
            />

            <div className="table-responsive-wrapper">
              <table className="mail-official-table">
                <thead>
                  <tr>
                    <th style={{ width: '38px', textAlign: 'center' }} title="تحديد الكل للحذف">
                      <input
                        type="checkbox"
                        checked={incomingSelection.areAllVisibleSelected(filteredIncoming.map((i) => i.id))}
                        onChange={() => incomingSelection.toggleAllVisible(filteredIncoming.map((i) => i.id))}
                        style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                      />
                    </th>
                    <th>الرقم الإشاري</th>
                    <th>الرسالة المرتبطة</th>
                    <th>الجهة الوارد منها</th>
                    <th>الموضوع</th>
                    <th>تاريخ الاستلام</th>
                    <th>طريقة الاستلام</th>
                    <th>المستلم</th>
                    <th>حالة الإجراء</th>
                    <th className="th-table-actions">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredIncoming.map((item) => (
                    <tr
                      key={item.id}
                      style={{ backgroundColor: incomingSelection.isSelected(item.id) ? '#fef2f2' : undefined }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={incomingSelection.isSelected(item.id)}
                          onChange={() => incomingSelection.toggleItem(item.id)}
                          aria-label={`تحديد الوارد ${item.incoming_reference || item.id}`}
                          style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                        />
                      </td>
                      <td>
                        <span className="code-badge-blue">{item.incoming_reference || item.reference || '—'}</span>
                      </td>
                      <td style={{ color: (item.linked_reference || item.reply_to_reference) ? '#1e3a8a' : '#94a3b8', whiteSpace: 'nowrap', fontWeight: 700 }}>
                        {item.linked_reference || item.reply_to_reference || '—'}
                      </td>
                      <td className="recipient-cell" title={item.source_entity} style={{ fontWeight: 700, color: '#1e3a8a' }}>
                        {item.source_entity}
                      </td>
                      <td className="subject-cell" title={item.subject}>{item.subject}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{item.date} {item.time}</td>
                      <td>
                        <span className="method-pill">{item.receive_method || item.delivery_method || 'مناولة باليد'}</span>
                      </td>
                      <td title={item.receiver_employee || actorName}>
                        <span className="editor-cell-text">{item.receiver_employee || actorName}</span>
                      </td>
                      <td>
                        <select
                          value={item.status || 'in_progress'}
                          onChange={(e) => handleUpdateMailStatus('incoming', item, e.target.value)}
                          title="تغيير حالة البريد الوارد مباشرة"
                          style={{
                            padding: '4px 8px',
                            borderRadius: '14px',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            border: '1px solid #cbd5e1',
                            cursor: 'pointer',
                            background: item.status === 'replied' ? '#dcfce7' : item.status === 'referred' ? '#dbeafe' : item.status === 'archived' ? '#f1f5f9' : '#fef3c7',
                            color: item.status === 'replied' ? '#166534' : item.status === 'referred' ? '#1e40af' : item.status === 'archived' ? '#475569' : '#92400e',
                            fontFamily: 'Cairo, sans-serif'
                          }}
                        >
                          <option value="in_progress">⏳ تحت الإجراء</option>
                          <option value="replied">✅ تم الرد</option>
                          <option value="referred">↗️ محال</option>
                          <option value="archived">📁 مؤرشف</option>
                        </select>
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div className="table-action-buttons">
                          <button
                            type="button"
                            className="btn-action-preview"
                            title="معاينة تفاصيل البريد الوارد"
                            onClick={() => handlePreviewIncoming(item)}
                          >
                            <Eye size={13} />
                            <span>معاينة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-edit"
                            title="تعديل بيانات البريد الوارد"
                            onClick={() => handleEditIncoming(item)}
                          >
                            <Edit size={13} />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-preview"
                            title="إنشاء رد صادر مرتبط بهذا الوارد"
                            onClick={() => handleReplyToIncoming(item)}
                            style={{ background: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' }}
                          >
                            <Send size={12} />
                            <span>رد</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-print"
                            title="إحالة إلى قسم أو جهة مختصة"
                            onClick={() => setReferModalItem(item)}
                          >
                            <Share2 size={13} />
                            <span>إحالة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-print"
                            title="طباعة إفادة قيد بريد وارد رسمي"
                            onClick={() => handlePrintIncoming(item)}
                          >
                            <Printer size={13} />
                          </button>
                          {(item.attachment_name || item.has_attachment) && (
                            <button
                              type="button"
                              className="btn-action-preview"
                              title={`تحميل المرفق: ${item.attachment_name || 'ملف'}`}
                              onClick={() => handleDownloadAttachment(item)}
                            >
                              <Paperclip size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-action-delete"
                            title="حذف القيد من السجل"
                            onClick={() => handleDeleteIncoming(item.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredIncoming.length === 0 && (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                        لا توجد سجلات بريد وارد مطابقة
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}


      {/* ========================================================================= */}
      {/* 2.5 REFERRED MAIL & DIRECTOR ENDORSEMENTS TAB                              */}
      {/* ========================================================================= */}
      {activeTab === 'referred' && (
        <div className="mail-tab-content-wrapper">
          <div className="mail-table-card">
            <div className="mail-table-header-bar">
              <div className="table-header-title">
                <Share2 size={18} color="#1e3a8a" />
                <h3>سجل البريد المُحال وتأشيرات مدير الأمن</h3>
                <span className="table-records-count">({referredList.length} مراسلة محالة)</span>
              </div>
            </div>

            <BulkSelectionBar
              selectedCount={referredSelection.selectedCount}
              visibleCount={referredList.length}
              allVisibleSelected={referredSelection.areAllVisibleSelected(referredList.map((r) => r.id || r.ReferralID))}
              onToggleSelectAll={() => referredSelection.toggleAllVisible(referredList.map((r) => r.id || r.ReferralID))}
              onClearSelection={referredSelection.clearSelection}
              onDeleteSelected={() => runMailBulkDelete(referredSelection, setReferredList, 'ubari_referred_mail', referredList, 'معاملات محالة', (item, set) => set.has(item.id || item.ReferralID) || set.has(item.ReferralID))}
              isDeleting={referredSelection.isBulkDeleting}
              entityLabel="معاملة محالة"
            />

            <div className="table-responsive-wrapper">
              <table className="moi-official-table">
                <thead>
                  <tr>
                    <th style={{ width: '38px', textAlign: 'center' }} title="تحديد الكل للحذف">
                      <input
                        type="checkbox"
                        checked={referredSelection.areAllVisibleSelected(referredList.map((r) => r.id || r.ReferralID))}
                        onChange={() => referredSelection.toggleAllVisible(referredList.map((r) => r.id || r.ReferralID))}
                        style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                      />
                    </th>
                    <th style={{ width: '60px' }}>ر.م</th>
                    <th style={{ width: '100px' }}>رقم الكتاب</th>
                    <th>الموضوع</th>
                    <th style={{ width: '150px' }}>الجهة المحال إليها</th>
                    <th style={{ width: '130px' }}>تاريخ الإحالة</th>
                    <th>تأشيرة وتوجيه مدير الأمن</th>
                    <th style={{ width: '120px' }}>الحالة</th>
                    <th style={{ minWidth: '150px', textAlign: 'center' }}>الإجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {referredList.map((item, idx) => {
                    const refId = item.id || item.ReferralID;
                    const refSelected = referredSelection.isSelected(refId);
                    return (
                    <tr
                      key={item.ReferralID || idx}
                      style={{ backgroundColor: refSelected ? '#fef2f2' : undefined }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={refSelected}
                          onChange={() => referredSelection.toggleItem(refId)}
                          aria-label={`تحديد الإحالة ${item.MailNumber || refId}`}
                          style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                        />
                      </td>
                      <td style={{ color: '#64748b' }}>{idx + 1}</td>
                      <td style={{ fontWeight: 800, color: '#1e3a8a', fontFamily: 'monospace' }}>
                        {item.MailNumber || 'بدون رقم'}
                      </td>
                      <td style={{ fontWeight: 700, color: '#0a192f', maxWidth: '300px' }}>
                        {item.Subject || 'بدون موضوع'}
                      </td>
                      <td style={{ fontWeight: 800, color: '#2563eb' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Building2 size={14} /> {item.TargetDept}
                        </span>
                      </td>
                      <td style={{ color: '#64748b', fontSize: '12px' }}>
                        {item.ReferralDate ? item.ReferralDate.slice(0, 10) : '---'}
                      </td>
                      <td style={{ fontWeight: 800, color: '#b91c1c' }}>
                        {item.DirectorNotes || item.director_notes || 'للإجراء'}
                      </td>
                      <td>
                        <select
                          value={item.Status || item.status || 'تحت الإجراء'}
                          onChange={async (e) => {
                            const nextStatus = e.target.value;
                            const targetId = item.id || item.ReferralID;
                            const prevList = referredList;
                            const updated = referredList.map(r =>
                              String(r.id || r.ReferralID) === String(targetId)
                                ? { ...r, Status: nextStatus, status: nextStatus }
                                : r
                            );
                            setReferredList(updated);
                            localStorage.setItem('ubari_referred_mail', JSON.stringify(updated));
                            const mut = await executeApiMutation(`/api/mail/${targetId}`, {
                              method: 'PUT',
                              body: JSON.stringify({ status: nextStatus })
                            });
                            if (!mut.offline && !mut.ok) {
                              setReferredList(prevList);
                              localStorage.setItem('ubari_referred_mail', JSON.stringify(prevList));
                              setNotificationMsg(`⚠️ ${mut.message || 'تعذر تحديث حالة الإحالة في قاعدة البيانات'}`);
                              setTimeout(() => setNotificationMsg(''), 4500);
                              return;
                            }
                            setNotificationMsg(`تم تحديث حالة الإحالة إلى "${nextStatus}"`);
                            setTimeout(() => setNotificationMsg(''), 3500);
                          }}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            border: '1.5px solid #fde047',
                            background: (item.Status || item.status) === 'تم التنفيذ' ? '#dcfce7' : (item.Status || item.status) === 'قيد المتابعة' ? '#dbeafe' : '#fef9c3',
                            color: (item.Status || item.status) === 'تم التنفيذ' ? '#166534' : (item.Status || item.status) === 'قيد المتابعة' ? '#1e40af' : '#854d0e',
                            cursor: 'pointer'
                          }}
                        >
                          <option value="تحت الإجراء">⏳ تحت الإجراء</option>
                          <option value="قيد المتابعة">🔄 قيد المتابعة</option>
                          <option value="تم التنفيذ">✅ تم التنفيذ</option>
                          <option value="محفوظة">📁 محفوظة</option>
                        </select>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => {
                            const today = new Date().toLocaleDateString('ar-LY', { year: 'numeric', month: 'long', day: 'numeric' });
                            const html = `
                              <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 25px; color: #0a192f;">
                                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 15px; margin-bottom: 25px;">
                                  <div style="text-align: right;">
                                    <h3 style="margin: 0; font-size: 15px; font-weight: 800;">دولة ليبيا - وزارة الداخلية</h3>
                                    <h2 style="margin: 3px 0; font-size: 18px; font-weight: 900; color: #1e3a8a;">مديرية أمن أوباري</h2>
                                    <h4 style="margin: 0; font-size: 13px; color: #475569;">مكتب مدير الأمن | قسم الإحالات والمتابعة</h4>
                                  </div>
                                  <div style="text-align: center;">
                                    <div style="font-size: 22px; font-weight: 900; color: #1e3a8a;">بطاقة إحالة بريد وتأشيرة قيادية</div>
                                    <div style="font-size: 13px; color: #64748b; margin-top: 4px;">إحالة رسمية عاجلة</div>
                                  </div>
                                  <div style="text-align: left; font-size: 13px;">
                                    <div><strong>رقم الإحالة:</strong> REF-UBR-${item.ReferralID}</div>
                                    <div><strong>تاريخ الطباعة:</strong> ${today}</div>
                                  </div>
                                </div>

                                <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 20px; margin-bottom: 25px; font-size: 14px; line-height: 2;">
                                  <div><strong>رقم الكتاب الأصلي:</strong> ${item.MailNumber || 'بدون رقم'}</div>
                                  <div><strong>الموضوع:</strong> ${item.Subject || '---'}</div>
                                  <div><strong>المحال إليه:</strong> <span style="font-weight: 800; color: #1e3a8a;">${item.TargetDept}</span></div>
                                  <div><strong>تاريخ الإحالة:</strong> ${item.ReferralDate ? item.ReferralDate.slice(0, 10) : '---'}</div>
                                  <div><strong>حالة الإجراء:</strong> ${item.Status || 'تحت الإجراء'}</div>
                                </div>

                                <div style="background: #fffbeb; border: 2px dashed #d97706; border-radius: 10px; padding: 20px; margin-bottom: 30px;">
                                  <h4 style="margin: 0 0 10px; color: #b45309; font-size: 16px;">تأشيرة وتوجيهات السيد مدير أمن أوباري:</h4>
                                  <div style="font-size: 18px; font-weight: 900; color: #0a192f; line-height: 1.8;">
                                    "${item.DirectorNotes || 'للإجراء اللازم والعرض'}"
                                  </div>
                                </div>

                                <div style="display: flex; justify-content: space-between; text-align: center; margin-top: 50px; padding: 0 40px;">
                                  <div>
                                    <div style="font-weight: 800; font-size: 14px;">مستلم الإحالة بالقسم المختص</div>
                                    <div style="margin-top: 40px; font-size: 13px;">الاسم: ................................</div>
                                  </div>
                                  <div>
                                    <div style="font-weight: 800; font-size: 14px;">مدير أمن أوباري</div>
                                    <div style="margin-top: 40px; font-size: 13px; font-weight: bold; color: #1e3a8a;">سيادة اللواء / موسى سعد البدين</div>
                                  </div>
                                </div>
                              </div>
                            `;
                            printDocumentInIframe(html, `إحالة_بريد_${item.ReferralID || item.id}`);
                          }}
                          className="btn-action-print"
                          title="طباعة بطاقة إحالة البريد والتأشيرة القيادية"
                        >
                          <Printer size={13} />
                          <span>طباعة</span>
                        </button>
                        <button
                          type="button"
                          className="btn-action-delete"
                          onClick={() => handleDeleteReferred(item.id || item.ReferralID)}
                          title="حذف المعاملة المحالة من السجل"
                          style={{ marginRight: '6px' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}


      {/* ========================================================================= */}
      {/* 3. OFFICIAL LETTER DESIGNER & PREVIEW TAB (Full Rich Text & Typography)    */}
      {/* ========================================================================= */}
      {activeTab === 'letter_designer' && (
        <div className="letter-designer-view-wrapper">
          {/* Top Designer Toolbar */}
          <div className="designer-top-toolbar">
            <div className="designer-toolbar-info">
              <FileCheck size={20} color="#1e3a8a" />
              <div>
                <h4>محرر ومصمم الرسائل الرسمية المعتمدة</h4>
                <span>تحكم كامل في نصوص الرسالة، نوع الخط، الصياغة، الترويسة، التوقيع وجهات التوزيع</span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              {/* Select Letter to Edit */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>الرسالة الحالية:</label>
                <select
                  className="toolbar-select"
                  value={previewLetter?.id || ''}
                  onChange={(e) => {
                    const selected = outgoingList.find(o => o.id === Number(e.target.value));
                    if (selected) {
                      setPreviewLetter({
                        font_family: "'Cairo', sans-serif",
                        font_size: '16px',
                        line_height: '1.9',
                        text_align: 'right',
                        font_weight: 'normal',
                        font_style: 'normal',
                        text_decoration: 'none',
                        text_color: '#000000',
                        greeting: 'بعد التحيـــــة والســــلام ،،،',
                        show_stamp: true,
                        show_signature: true,
                        show_qr: true,
                        ...selected
                      });
                    }
                  }}
                  style={{ minWidth: '170px' }}
                >
                  {outgoingList.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.reference ? `إشاري: ${item.reference}` : item.code_no} - {item.recipient}
                    </option>
                  ))}
                </select>
              </div>

              {/* View Mode Switcher */}
              <div className="designer-mode-switch">
                <button
                  type="button"
                  className={`btn-mode-toggle ${designerEditorViewMode === 'split' ? 'active' : ''}`}
                  onClick={() => setDesignerEditorViewMode('split')}
                  title="تحرير ومعاينة جنباً إلى جنب"
                >
                  <Eye size={14} />
                  <span>شاشة مزدوجة</span>
                </button>
                <button
                  type="button"
                  className={`btn-mode-toggle ${designerEditorViewMode === 'editor' ? 'active' : ''}`}
                  onClick={() => setDesignerEditorViewMode('editor')}
                  title="محرر كامل للنصوص والبيانات"
                >
                  <Edit size={14} />
                  <span>محرر النصوص</span>
                </button>
                <button
                  type="button"
                  className={`btn-mode-toggle ${designerEditorViewMode === 'preview' ? 'active' : ''}`}
                  onClick={() => setDesignerEditorViewMode('preview')}
                  title="معاينة الورقة الرسمية A4 للطباعة"
                >
                  <FileText size={14} />
                  <span>معاينة A4</span>
                </button>
              </div>

              {/* Action Buttons: Save & Print */}
              <div className="designer-actions" style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-save-doc-edits"
                  onClick={handleSaveLetterEdits}
                  title="حفظ كافة التعديلات في سجل البريد الصادر والذاكرة"
                >
                  <Save size={15} />
                  <span>حفظ التعديلات في السجل</span>
                </button>

                <button
                  type="button"
                  className="btn-toolbar-print"
                  onClick={handlePrintOfficialLetter}
                  title="طباعة الرسالة الرسمية ورقياً أو تصديرها كـ PDF"
                >
                  <Printer size={15} />
                  <span>طباعة الرسالة الرسمية (A4)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Body Layout: Split, Editor or Preview */}
          <div className={`letter-modal-body-wrapper ${designerEditorViewMode}`}>
            {/* 1. Left/Main Pane: The Rich Editor Panel */}
            {(designerEditorViewMode === 'split' || designerEditorViewMode === 'editor') && (
              renderLetterEditorPanel()
            )}

            {/* 2. Right Pane: Official Letter Sheet Preview (Always in DOM for print) */}
            <div
              className={`letter-modal-preview-pane ${designerEditorViewMode === 'editor' ? 'hide-on-screen-only' : ''}`}
              style={{
                display: designerEditorViewMode === 'editor' ? 'none' : 'flex',
                justifyContent: 'center',
                overflowY: 'auto',
                background: '#cbd5e1',
                padding: '16px',
                borderRadius: '12px'
              }}
            >
              <OfficialLetterSheet letter={previewLetter} qrUrl={qrCodeDataUrl} fallbackActor={actorName} />
            </div>
          </div>
        </div>
      )}


      {/* ========================================================================= */}
      {/* 4. MODAL: PREVIEW & EDIT OFFICIAL LETTER (الرسالة القديمة مع المحرر)       */}
      {/* ========================================================================= */}
      {showLetterModal && previewLetter && (
        <div className="moi-modal-overlay" onClick={() => setShowLetterModal(false)}>
          <div className="moi-modal-box letter-modal-box split-wide-modal" onClick={(e) => e.stopPropagation()}>
            <div className="moi-modal-header letter-modal-topbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={18} color="#1e3a8a" />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>
                  معاينة وتحرير الرسالة الرسمية الصادرة
                </h3>
                <span className="code-badge-blue" style={{ fontSize: '12px' }}>
                  {previewLetter.reference || previewLetter.code_no}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {/* View Mode Switcher Pill Group */}
                <div className="letter-view-mode-pill-group">
                  <button
                    type="button"
                    className={`btn-mode-toggle ${designerEditorViewMode === 'split' ? 'active' : ''}`}
                    onClick={() => setDesignerEditorViewMode('split')}
                    title="تحرير ومعاينة جنباً إلى جنب"
                  >
                    <Columns size={14} />
                    <span>العرض المزدوج</span>
                  </button>
                  <button
                    type="button"
                    className={`btn-mode-toggle ${designerEditorViewMode === 'editor' ? 'active' : ''}`}
                    onClick={() => setDesignerEditorViewMode('editor')}
                    title="محرر كامل للنصوص والبيانات"
                  >
                    <Edit size={14} />
                    <span>محرر النصوص</span>
                  </button>
                  <button
                    type="button"
                    className={`btn-mode-toggle ${designerEditorViewMode === 'preview' ? 'active' : ''}`}
                    onClick={() => setDesignerEditorViewMode('preview')}
                    title="معاينة الورقة الرسمية A4 للطباعة"
                  >
                    <FileText size={14} />
                    <span>ورقة A4 للطباعة</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="btn-modal-action btn-modal-save"
                  onClick={handleSaveLetterEdits}
                  title="حفظ كافة التعديلات في قاعدة البيانات المركزية والسجل"
                >
                  <Save size={15} />
                  <span>حفظ التعديلات</span>
                </button>

                <button
                  type="button"
                  className="btn-modal-action btn-modal-print"
                  onClick={handlePrintOfficialLetter}
                  title="طباعة الرسالة الرسمية ورقياً أو حفظها كـ PDF"
                >
                  <Printer size={15} />
                  <span>طباعة فورية (A4)</span>
                </button>

                <button
                  type="button"
                  className="btn-modal-close"
                  onClick={() => setShowLetterModal(false)}
                  title="إغلاق النافذة"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body: Split Editor Panel + Live Authentic A4 Preview Sheet */}
            <div className={`letter-modal-body-wrapper ${designerEditorViewMode}`}>
              {(designerEditorViewMode === 'split' || designerEditorViewMode === 'editor') && (
                renderLetterEditorPanel()
              )}
              {(designerEditorViewMode === 'split' || designerEditorViewMode === 'preview') && (
                <div
                  className="letter-modal-preview-pane"
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    overflowY: 'auto',
                    background: '#cbd5e1',
                    padding: '16px',
                    borderRadius: '12px'
                  }}
                >
                  <OfficialLetterSheet letter={previewLetter} qrUrl={qrCodeDataUrl} fallbackActor={actorName} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}


      {/* MODAL: PREVIEW INCOMING MAIL (معاينة البريد الوارد) */}
      {showIncomingModal && previewIncomingItem && (
        <div className="moi-modal-overlay" onClick={() => setShowIncomingModal(false)}>
          <div className="moi-modal-box" style={{ maxWidth: '640px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div className="moi-modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Inbox size={20} color="#1e3a8a" />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>
                  معاينة قيد البريد الوارد الرسمي: {previewIncomingItem.incoming_reference || previewIncomingItem.reference}
                </h3>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="moi-modal-action-btn primary"
                  onClick={() => handlePrintIncoming(previewIncomingItem)}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px', borderRadius: '7px', background: '#16a34a', color: '#ffffff', border: 'none', fontWeight: 800, cursor: 'pointer' }}
                >
                  <Printer size={15} />
                  <span>طباعة إفادة وارد 🖨️</span>
                </button>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={() => setShowIncomingModal(false)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="moi-modal-body" style={{ padding: '20px' }}>
              <div style={{ background: '#f8fafc', border: '1.5px solid #cbd5e1', borderRadius: '12px', padding: '16px', marginBottom: '16px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
                  <div>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>الرقم الإشاري الوارد: </span>
                    <strong style={{ color: '#1e3a8a', fontFamily: 'monospace' }}>{previewIncomingItem.incoming_reference || previewIncomingItem.reference}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>المراسلة المرتبطة: </span>
                    <strong style={{ fontFamily: 'monospace' }}>{previewIncomingItem.linked_reference || previewIncomingItem.reply_to_reference || 'غير مرتبطة'}</strong>
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>الجهة الوارد منها: </span>
                    <strong style={{ color: '#0f172a' }}>{previewIncomingItem.source_entity}</strong>
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>الموضوع: </span>
                    <strong style={{ color: '#1e3a8a' }}>{previewIncomingItem.subject}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>تاريخ وساعة الورود: </span>
                    <span>{previewIncomingItem.date} {previewIncomingItem.time || ''}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>طريقة الاستلام: </span>
                    <strong style={{ color: '#0284c7' }}>{previewIncomingItem.receive_method || previewIncomingItem.delivery_method}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>الموظف المستلم: </span>
                    <strong>{previewIncomingItem.receiver_employee || actorName}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>الحالة: </span>
                    <span style={{ fontWeight: 800, color: INCOMING_STATUS_META[previewIncomingItem.status]?.color || '#d97706' }}>
                      {INCOMING_STATUS_META[previewIncomingItem.status]?.label || 'تحت الإجراء والمتابعة'}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ border: '1.5px dashed #1e3a8a', borderRadius: '10px', padding: '12px 14px', background: '#eff6ff', marginBottom: '16px', fontSize: '12px', color: '#1e3a8a', lineHeight: 1.6 }}>
                <strong>تأشيرة الإحالة الإدارية:</strong> تحال أصول المراسلة إلى قسم الشؤون الإدارية والأمنية للأرشفة ومتابعة الردود الرسمية وفق الأصول.
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleReplyToIncoming(previewIncomingItem)}
                    style={{ padding: '9px 14px', borderRadius: '8px', background: '#047857', color: '#ffffff', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Send size={14} />
                    <span>إعداد رد صادر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReferModalItem(previewIncomingItem)}
                    style={{ padding: '9px 14px', borderRadius: '8px', background: '#1e3a8a', color: '#ffffff', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Share2 size={14} />
                    <span>إحالة لقسم</span>
                  </button>
                  {(previewIncomingItem.attachment_name || previewIncomingItem.has_attachment) && (
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(previewIncomingItem)}
                      style={{ padding: '9px 14px', borderRadius: '8px', background: '#f8fafc', color: '#1e3a8a', border: '1px solid #cbd5e1', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Paperclip size={14} />
                      <span>المرفق ({previewIncomingItem.attachment_name || 'تحميل'})</span>
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => handlePrintIncoming(previewIncomingItem)}
                    style={{ padding: '9px 18px', borderRadius: '8px', background: '#16a34a', color: '#ffffff', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Printer size={15} />
                    <span>طباعة رسمية A4</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowIncomingModal(false)}
                    style={{ padding: '9px 18px', borderRadius: '8px', background: '#e2e8f0', color: '#334155', border: 'none', fontWeight: 800, cursor: 'pointer' }}
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* ========================================================================= */}
      {/* 5. MODAL: PRINT FULL REGISTER (طباعة كل السجل)                             */}
      {/* ========================================================================= */}
      {showRegisterPrintModal && (
        <div className="moi-modal-overlay" onClick={() => setShowRegisterPrintModal(false)}>
          <div className="moi-modal-box register-print-box" onClick={(e) => e.stopPropagation()}>
            <div className="moi-modal-header">
              <h3>
                <Printer size={18} />
                <span>
                  {registerPrintType === 'outgoing' ? 'طباعة كشف سجل البريد الصادر الكامل' : 'طباعة كشف سجل البريد الوارد الكامل'}
                </span>
              </h3>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="btn-toolbar-save"
                  onClick={() => {
                    const el = document.getElementById('printable-register-area') || document.getElementById('printable-official-register-content');
                    if (el) {
                      printDocumentInIframe(el.outerHTML, 'كشف_سجل_البريد_الرسمي');
                    } else {
                      window.print();
                    }
                  }}
                >
                  <Printer size={15} />
                  <span>طباعة الكشف</span>
                </button>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={() => setShowRegisterPrintModal(false)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="register-print-document" id="printable-register-area">
              <div className="register-header-official">
                <div className="header-side-right">
                  <h3>دولة ليبيا</h3>
                  <h4>وزارة الداخلية</h4>
                  <p>مديرية أمن أوباري</p>
                </div>
                <div className="header-logo-center">
                  <img src={MOI_LOGO_BASE64} alt="شعار وزارة الداخلية" style={{ width: '65px', height: '65px', objectFit: 'contain' }} />
                </div>
                <div className="header-side-left">
                  <p>تاريخ الاستخراج: {new Date().toLocaleDateString('ar-LY')}</p>
                  <p>القائم بالطباعة: {actorName}</p>
                  <p>الحالة: سجل رسمي معتمد</p>
                </div>
              </div>

              <div className="register-title-banner">
                <h2>{registerPrintType === 'outgoing' ? 'كشف سجل البريد الصادر الرسمي' : 'كشف سجل البريد الوارد الرسمي'}</h2>
                <p>القيود المسجلة بمديرية أمن أوباري لعام 2026م</p>
              </div>

              <table className="register-print-table">
                <thead>
                  {registerPrintType === 'outgoing' ? (
                    <tr>
                      <th>#</th>
                      <th>الكود</th>
                      <th>رقم القيد</th>
                      <th>الرقم الإشاري</th>
                      <th>الجهة الموجه إليها</th>
                      <th>الموضوع</th>
                      <th>الموافق</th>
                      <th>طريقة الإرسال</th>
                      <th>المحرر</th>
                      <th>الحالة</th>
                    </tr>
                  ) : (
                    <tr>
                      <th>#</th>
                      <th>الرقم الإشاري</th>
                      <th>المرتبطة</th>
                      <th>الجهة الوارد منها</th>
                      <th>الموضوع</th>
                      <th>تاريخ الاستلام</th>
                      <th>طريقة الاستلام</th>
                      <th>المستلم</th>
                      <th>الحالة</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {(registerPrintType === 'outgoing' ? outgoingList : incomingList).map((row, idx) => (
                    <tr key={row.id}>
                      <td>{idx + 1}</td>
                      {registerPrintType === 'outgoing' ? (
                        <>
                          <td>{row.code_no}</td>
                          <td>{row.record_number}</td>
                          <td>{row.reference}</td>
                          <td>{row.recipient}</td>
                          <td>{row.subject}</td>
                          <td>{row.date}</td>
                          <td>{row.delivery_method}</td>
                          <td>{row.sender_employee}</td>
                          <td>{OUTGOING_STATUS_META[row.status]?.shortLabel || 'قيد المتابعة'}</td>
                        </>
                      ) : (
                        <>
                          <td>{row.incoming_reference || row.reference || '—'}</td>
                          <td>{row.linked_reference || row.reply_to_reference || '—'}</td>
                          <td>{row.source_entity}</td>
                          <td>{row.subject}</td>
                          <td>{row.date} {row.time}</td>
                          <td>{row.receive_method || row.delivery_method || '—'}</td>
                          <td>{row.receiver_employee}</td>
                          <td>{INCOMING_STATUS_META[row.status]?.shortLabel || 'تحت الإجراء'}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="register-footer-signatures">
                <div className="sig-block">
                  <p>المحرر والموثق</p>
                  <span>{actorName}</span>
                </div>
                <div className="sig-block">
                  <p>رئيس قسم المحفوظات والبريد</p>
                  <span>رائد شرطة / عمر مصطفى الفاسي</span>
                </div>
                <div className="sig-block">
                  <p>يعتمد مدير مديرية أمن أوباري</p>
                  <span>لواء / موسى سعد محمد البدين</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REFER MAIL TO DEPARTMENT (إحالة معاملة لقسم) */}
      {referModalItem && (
        <div className="moi-modal-overlay" onClick={() => setReferModalItem(null)}>
          <div className="moi-modal-box" style={{ maxWidth: '520px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div className="moi-modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Share2 size={18} color="#1e3a8a" />
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#0f172a' }}>
                  إحالة وتوجيه معاملة بريدية ({referModalItem.incoming_reference || referModalItem.reference || referModalItem.code_no})
                </h3>
              </div>
              <button type="button" className="moi-modal-close-btn" onClick={() => setReferModalItem(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmReferral} style={{ padding: '18px' }}>
              <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '14px', fontSize: '12.5px' }}>
                <strong>الموضوع:</strong> {referModalItem.subject}
              </div>
              <div className="mail-input-group" style={{ marginBottom: '12px' }}>
                <label>القسم / الجهة المحال إليها:</label>
                <select
                  className="mail-select"
                  value={referDept}
                  onChange={(e) => setReferDept(e.target.value)}
                >
                  <option value="قسم الشؤون الإدارية">قسم الشؤون الإدارية</option>
                  <option value="الشؤون الأمنية">الشؤون الأمنية</option>
                  <option value="الشؤون العامة">الشؤون العامة</option>
                  <option value="قسم البحث الجنائي">قسم البحث الجنائي</option>
                  <option value="قسم المرور والتراخيص">قسم المرور والتراخيص</option>
                  <option value="قسم شرطة النجدة">قسم شرطة النجدة</option>
                  <option value="قسم الخدمات والمركبات">قسم الخدمات والمركبات</option>
                  <option value="التفتيش والمتابعة">التفتيش والمتابعة</option>
                  <option value="مركز شرطة أوباري">مركز شرطة أوباري</option>
                </select>
              </div>
              <div className="mail-input-group" style={{ marginBottom: '16px' }}>
                <label>تأشيرة وتوجيه مدير الأمن:</label>
                <textarea
                  rows={3}
                  className="mail-input"
                  value={referNotes}
                  onChange={(e) => setReferNotes(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" onClick={() => setReferModalItem(null)} className="btn-reset-form">
                  إلغاء
                </button>
                <button type="submit" className="btn-save-record">
                  <Share2 size={15} />
                  <span>اعتماد الإحالة والحفظ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// SUB-COMPONENT: OFFICIAL LETTER SHEET (Exact Replica of Image 3 with Typography)
// =========================================================================
function OfficialLetterSheet({ letter, qrUrl, fallbackActor = 'غير محدد' }) {
  if (!letter) return null;

  const ccItems = Array.isArray(letter.cc_list) && letter.cc_list.length > 0
    ? letter.cc_list
    : [
        'السيد / وكيل وزارة الداخلية',
        'معالي / وزير الداخلية',
        'آمر المنطقة العسكرية الجنوبية',
        'المساعد للشؤون الأمنية',
        'الغرفة الأمنية المشتركة',
        'الإدارة العامة للتفتيش والمتابعة'
      ];
  const half = Math.ceil(ccItems.length / 2);
  const col1 = ccItems.slice(0, half);
  const col2 = ccItems.slice(half);

  return (
    <div className="official-a4-letter-sheet" id="official-letter-to-print" style={{ width: '100%', maxWidth: '180mm', minHeight: '262mm', padding: '4mm 6mm', boxSizing: 'border-box', background: '#ffffff', color: '#000000', display: 'flex', flexDirection: 'column', direction: 'rtl', margin: '0 auto', fontFamily: "'Cairo', sans-serif" }}>
      <OfficialLetterHeader
        subject={letter.subject}
        reference={letter.reference || '12/2026'}
        recordNumber={letter.record_number || '1'}
        date={letter.date || '11/10/2026'}
        qrUrl={qrUrl}
        showEmblem={true}
        showQr={letter.show_qr !== false}
      />

      {/* Reference Sub-line (Rendered ONLY when user actually enters a reply_to_reference) */}
      {letter.reply_to_reference && String(letter.reply_to_reference).trim() !== '' && (
        <div className="a4-reference-subline">
          <span>
            إشارة إلى مراسلتكم رقم : {letter.reply_to_reference}{letter.reply_date ? ` بتاريخ ${letter.reply_date}م` : ''}
          </span>
        </div>
      )}

      {/* Recipient Headline matching Image 3 */}
      <div className="a4-recipient-headline">
        <h3>{letter.recipient_title || `إلى السيد / ${letter.recipient || 'آمر المنطقة العسكرية الجنوبية'}`}</h3>
      </div>

      {/* Formal Greetings matching Image 3 (الرسالة القديمة المعتمدة) */}
      <div className="a4-greetings-section">
        <p className="greeting-line-1">{letter.greeting_1 || letter.greeting || 'بعد التحيـــــة والســــلام ،،،'}</p>
        <p className="greeting-line-2">
          {letter.greeting_2 || 'الحمد لله والصلاة والسلام على رسول الله وعلى اله وصحبه ومن اتبع هداه اما بعد'}
        </p>
      </div>

      {/* Letter Body Text with Live Typography */}
      <div className="a4-body-content">
        <p className="body-prayer-line">
          {letter.prayer_line || 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه'}
        </p>
        <LetterBodyRenderer
          bodyText={letter.letter_body}
          fallbackText="إليكم من حيث الاختصاص للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة."
          className="body-main-clause"
          style={{
            fontFamily: letter.font_family || "'Cairo', sans-serif",
            fontSize: letter.font_size || '16px',
            lineHeight: letter.line_height || '1.9',
            textAlign: letter.text_align || 'right',
            fontWeight: letter.font_weight || 'normal',
            fontStyle: letter.font_style || 'normal',
            textDecoration: letter.text_decoration || 'none',
            color: letter.text_color || '#000000'
          }}
        />
      </div>

      {/* Signature & Stamp Block (Positioned on the LEFT in Libyan correspondence) */}
      <div className="a4-signature-block pos-left" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', width: '100%', marginTop: '22px', marginBottom: '14px', boxSizing: 'border-box' }}>
        <div className="sig-inner layout-stacked" style={{ textAlign: 'center', minWidth: '240px', maxWidth: '300px', marginRight: 'auto', marginLeft: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {letter.show_signature !== false && (
            <div className="sig-text-side">
              <h4 className="sig-officer-name" style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 2px 0', color: '#000000', whiteSpace: 'nowrap' }}>{letter.signer_name || 'لواء / موسى سعد محمد البدين'}</h4>
              <h5 className="sig-officer-rank" style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 5px 0', color: '#000000', whiteSpace: 'nowrap' }}>{letter.signer_title || 'مدير مديرية أمن أوباري'}</h5>
            </div>
          )}
          {letter.show_stamp !== false && (
            <div className="official-stamp-seal-circle" style={{ width: '74px', height: '74px', border: '1.5px dashed #1e3a8a', borderRadius: '50%', margin: '2px auto 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <div className="stamp-inner-text" style={{ fontSize: '8.5px', fontWeight: 800, color: '#1e3a8a', display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.3, textAlign: 'center' }}>
                <span>وزارة الداخلية</span>
                <span>مديرية أمن أوباري</span>
                <span>* مكتب المدير *</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CC List matching Image 3 (2 columns) */}
      <div className="a4-cc-distribution-block" style={{ marginTop: 'auto', marginBottom: '8px', borderRight: '3px solid #d4af37', paddingRight: '10px' }}>
        <div className="cc-header" style={{ fontSize: '12px', fontWeight: 800, color: '#000000', marginBottom: '3px', textDecoration: 'underline' }}>صورة منه إلى :-</div>
        <div className="cc-grid-2cols" style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
          <ul className="cc-col" style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '11px', color: '#334155' }}>
            {col1.map((item, idx) => (
              <li key={idx} style={{ marginBottom: '2px' }}>- {item}</li>
            ))}
          </ul>
          <ul className="cc-col" style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '11px', color: '#334155' }}>
            {col2.map((item, idx) => (
              <li key={idx} style={{ marginBottom: '2px' }}>- {item}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Bottom Footer Line & Contact Info matching Image 3 */}
      <footer className="a4-letter-footer" style={{ marginTop: 'auto', width: '100%', fontSize: '11px' }}>
        <div className="footer-solid-divider" style={{ height: '1px', background: '#cbd5e1', marginBottom: '5px' }} />
        <div className="footer-details-row" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', color: '#64748b' }}>
          <div className="footer-cell editor-cell">
            <span>المحرر: {letter.editor_employee || fallbackActor}</span>
          </div>
          <div className="footer-cell print-cell">
            <span style={{ marginLeft: '4px' }}>🖨️</span>
            <span>الطباعة: {letter.print_employee || fallbackActor}</span>
          </div>
          <div className="footer-cell phone-cell">
            <span>Phone: <span dir="ltr">{resolveOfficialPhone(letter.phone)}</span></span>
          </div>
          <div className="footer-cell email-cell">
            <span>Email: <span dir="ltr">{resolveOfficialEmail(letter.email)}</span></span>
          </div>
        </div>
      </footer>
    </div>
  );
}
