import React, { useState, useEffect, useMemo, useRef } from 'react';
import QRCode from 'qrcode';
import {
  FileText,
  Printer,
  Search,
  User,
  Users,
  Building2,
  Calendar,
  Send,
  Eye,
  Trash2,
  Check,
  ChevronDown,
  X,
  Plus,
  Edit,
  Shield,
  Download,
  Share2,
  RefreshCw,
  Sparkles,
  FileCheck,
  Award,
  Clock,
  CheckCircle2,
  AlertCircle,
  Bold,
  Italic,
  Underline,
  AlignRight,
  AlignCenter,
  AlignLeft,
  AlignJustify,
  Save,
  Columns,
  Layers,
  Type,
  Stamp,
  Copy,
  RotateCcw,
  Hash
} from 'lucide-react';
import ForceNameAutocomplete from './ForceNameAutocomplete';
import { printDocumentInIframe } from '../utils/printHelper';
import { MOI_LOGO_BASE64 } from '../utils/logoBase64';
import { OFFICIAL_EDITOR_FONTS, OFFICIAL_CONTACT_DEFAULTS, resolveOfficialPhone, resolveOfficialEmail } from '../utils/editorFonts';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { getCurrentActorName } from '../utils/clientAudit';
import { useBulkSelection, executeBulkDelete, BulkSelectionBar } from './BulkSelectionBar';
import RichBodyWithTablesEditor from './RichBodyWithTablesEditor';
import LetterBodyRenderer from './LetterBodyRenderer';
import OfficialLetterHeader from './OfficialLetterHeader';

// Sample pre-seeded employees matching reference image 4 + directorate officers
const SAMPLE_EMPLOYEES = [
  {
    id: 'emp-1',
    name: 'عبدالرحمن المهدي إبراهيم يونس',
    role: 'موظف',
    job_number: '8163450',
    national_id: '119940251120',
    department: 'الشؤون الإدارية والمالية',
    hire_date: '2016-04-12',
    salary: '1,850'
  },
  {
    id: 'emp-2',
    name: 'مريم المهدي إبراهيم يونس',
    role: 'موظف',
    job_number: '8163451',
    national_id: '219960251121',
    department: 'قسم السجلات والمحفوظات',
    hire_date: '2018-09-01',
    salary: '1,720'
  },
  {
    id: 'emp-3',
    name: 'أبوبكر المهدي إبراهيم يونس',
    role: 'موظف',
    job_number: '8163452',
    national_id: '119920251122',
    department: 'إدارة شؤون المرور والتراخيص',
    hire_date: '2014-02-15',
    salary: '1,950'
  },
  {
    id: 'emp-4',
    name: 'عبدالصمد موسى محمد الشيخ الانصارى',
    role: 'ضابط شرطة',
    job_number: '8163155',
    national_id: '119900342512',
    department: 'قسم العمليات والسيطرة',
    hire_date: '2012-06-20',
    salary: '2,400'
  },
  {
    id: 'emp-5',
    name: 'محمد إبراهيم عثمان التيندي',
    role: 'شرطي',
    job_number: '8163210',
    national_id: '119950456123',
    department: 'مركز شرطة أوباري المدينة',
    hire_date: '2017-08-10',
    salary: '1,650'
  }
];

// All 11 Template Types exactly matching Image 3 dropdown
export const TEMPLATE_TYPES = [
  { id: 'whomitmayconcern', name: 'إفادة لمن يهمه الأمر', icon: '📄', subject: 'إفادة لمن يهمه الأمر بخصوص العمل بالمديرية' },
  { id: 'work_resumption', name: 'إفادة مباشرة عمل', icon: '💼', subject: 'إفادة مباشرة عمل رسمي' },
  { id: 'work_continuation', name: 'إفادة استمرار بالعمل', icon: '⏱️', subject: 'إفادة استمرار بالعمل على رأس العمل' },
  { id: 'experience_cert', name: 'شهادة خبرة', icon: '🎖️', subject: 'شهادة خبرة وكفاءة وظيفية' },
  { id: 'clearance', name: 'إخلاء طرف', icon: '✅', subject: 'شهادة إخلاء طرف من العهد والمسؤوليات' },
  { id: 'internal_assignment', name: 'قرار تكليف داخلي', icon: '📜', subject: 'قرار تكليف ومهام عمل داخلية' },
  { id: 'secondment', name: 'قرار ندب', icon: '🔄', subject: 'قرار ندب لصالح جهة رسمية' },
  { id: 'referral_letter', name: 'رسالة إحالة', icon: '📤', subject: 'إحالة ملف ومستندات وظيفية' },
  { id: 'salary_cert', name: 'شهادة راتب', icon: '💳', subject: 'شهادة بيان مفردات مرتب شهري' },
  { id: 'clinic_referral', name: 'نموذج عيادة (إحالة طبية)', icon: '🏥', subject: 'إحالة للكشف الطبي والعلاج بالعيادة' },
  { id: 'free_letter', name: 'مراسلة حرة (مستند فارغ ومحرر نصوص)', icon: '📝', subject: 'مراسلة رسمية صادرة' }
];

// Normalize Arabic text for accurate search matching
const normalizeArabicText = (text) => {
  if (!text) return '';
  return String(text)
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[إأآاٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىي]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase();
};

export default function TemplatesSection({ user, forceMembers = [] }) {
  const actorName = getCurrentActorName(user);
  // 1. Form Inputs State (Matching Photo 1, 2, 3, 4)
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
const getDisplaySubject = (item) => {
  const subj = item?.subject && String(item.subject).trim();
  if (subj) return subj;
  const tplName = item?.template_name && String(item.template_name).trim();
  if (tplName && tplName !== 'نموذج إداري رسمي') return tplName;
  return 'بدون موضوع';
};

const mapMailRecordToTemplateDoc = (m) => ({
  id: m.id,
  code_no: m.code_no || '2026-T01',
  record_number: m.record_number || '1',
  reference: m.reference || `${m.record_number || 1}/2026`,
  template_type_id: m.template_type || 'free_letter',
  template_name: m.notes || m.subject || 'نموذج إداري رسمي',
  employee_name: m.recipient || '',
  employee_role: m.recipient_title || '',
  employee_job_no: m.reply_to_reference || '-',
  employee_dept: 'مديرية أمن أوباري',
  date: m.date || new Date().toLocaleDateString('ar-LY'),
  subject: m.subject || '',
  recipient: m.recipient_title || m.recipient || '',
  body_text: m.letter_body || '',
  signer_name: m.signer_name || 'لواء / موسى سعد محمد البدين',
  signer_title: m.signer_title || 'مدير مديرية أمن أوباري',
  editor: (m.editor_employee && String(m.editor_employee).trim()) || 'غير محدد',
  printer: (m.print_employee && String(m.print_employee).trim()) || 'غير محدد',
  created_at: m.created_at
});

  const [selectedTemplateType, setSelectedTemplateType] = useState('free_letter'); // 'مراسلة حرة (مستند فارغ ومحرر نصوص)'
  const [referenceNumber, setReferenceNumber] = useState('14'); // Value shown in image 1 or 15/2026 in image 2
  const [letterSubjectInput, setLetterSubjectInput] = useState('');

  // Autocomplete UI dropdown state (Photo 4)
  const [showEmployeeSuggestions, setShowEmployeeSuggestions] = useState(false);
  const employeeInputRef = useRef(null);
  const suggestionsBoxRef = useRef(null);

  // 2. Active Generated Document State for Preview & Print
  const [activeDocument, setActiveDocument] = useState(null);
  const [showDocModal, setShowDocModal] = useState(false);
  const [isEditingBody, setIsEditingBody] = useState(true);
  const [editorViewMode, setEditorViewMode] = useState('split'); // 'split' | 'editor' | 'preview'
  const [activeEditorTab, setActiveEditorTab] = useState('body'); // 'body' | 'meta' | 'signature_cc'
  const [newCcEntity, setNewCcEntity] = useState('');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [notificationMsg, setNotificationMsg] = useState('');

  const isSubmittingRef = useRef(false);

  // 3. Saved Templates History Archive
  const [savedTemplates, setSavedTemplates] = useState(() => {
    const saved = localStorage.getItem('ubari_generated_templates');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) { }
    }
    return [
      {
        id: 'starter-free-letter',
        isLocalStarter: true,
        code_no: '2026-T01',
        record_number: '14',
        reference: '14/2026',
        template_type_id: 'free_letter',
        template_name: 'مراسلة حرة (مستند فارغ ومحرر نصوص)',
        employee_name: 'عبدالرحمن المهدي إبراهيم يونس',
        employee_role: 'موظف',
        employee_job_no: '---',
        date: new Date().toLocaleDateString('ar-LY'),
        subject: 'مراسلة حرة بخصوص متابعة الأعمال الإدارية المنوطة بالقسم',
        recipient: 'إلى السيد / مدير إدارة الشؤون الإدارية والمالية',
        body_text: 'نحيل إليكم هذا الكتاب للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة العامة المنظمة لمديرية أمن أوباري.',
        signer_name: 'لواء / موسى سعد محمد',
        signer_title: 'مدير مديرية أمن أوباري',
        editor: actorName,
        printer: actorName,
        created_at: new Date().toISOString()
      }
    ];
  });

  const [archiveSearch, setArchiveSearch] = useState('');
  const [subjectFilterQuery, setSubjectFilterQuery] = useState('');
  const [trashItems, setTrashItems] = useState([]);
  const [showTrashDrawer, setShowTrashDrawer] = useState(false);

  const fetchTrashArchive = async () => {
    try {
      const res = await apiFetch('/api/mail/trash');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.trash)) {
        setTrashItems(data.trash);
      }
    } catch (_) {}
  };

  const handleRestoreFromTrash = async (trashKey) => {
    const mut = await executeApiMutation('/api/mail/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trash_key: trashKey })
    });
    if (!mut.ok || !mut.json?.mail) {
      setNotificationMsg(`⚠️ ${mut.message || 'تعذر استعادة المراسلة'}`);
      setTimeout(() => setNotificationMsg(''), 4000);
      return;
    }
    const restoredDoc = mapMailRecordToTemplateDoc(mut.json.mail);
    setSavedTemplates((prev) => {
      const next = [restoredDoc, ...prev.filter((x) => !x.isLocalStarter && x.id !== restoredDoc.id)];
      localStorage.setItem('ubari_generated_templates', JSON.stringify(next));
      return next;
    });
    setTrashItems((prev) => prev.filter((t) => String(t.trash_key) !== String(trashKey)));
    setNotificationMsg(`✅ تمت استعادة المراسلة (${restoredDoc.reference}) بنجاح`);
    setTimeout(() => setNotificationMsg(''), 4000);
  };

  // جلب النماذج والمكاتبات الرسمية المحفوظة في قاعدة بيانات SQLite ومزامنة أي مسودات محلية تلقائياً
  useEffect(() => {
    let isMounted = true;
    const fetchSavedTemplates = async () => {
      try {
        // رفع أي مسودات محلية لم تُرسل بعد للخادم المركزي حتى لا تضيع أبداً
        let localList = [];
        try {
          const raw = localStorage.getItem('ubari_generated_templates');
          const parsed = raw ? JSON.parse(raw) : [];
          if (Array.isArray(parsed)) localList = parsed;
        } catch (_) {}

        const unsynced = localList.filter(
          (item) => item && !item.isLocalStarter && Number(item.id) > 1000000000000
        );
        for (const draft of unsynced) {
          try {
            await executeApiMutation('/api/mail', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                type: 'official_letter',
                code_no: draft.code_no,
                record_number: draft.record_number,
                reference: draft.reference,
                reply_to_reference: draft.employee_job_no || '-',
                recipient: draft.employee_name || draft.recipient || '',
                recipient_title: draft.employee_role || '',
                subject: draft.subject || draft.template_name || 'مراسلة رسمية',
                letter_body: draft.body_text || '',
                date: draft.date || new Date().toLocaleDateString('ar-LY'),
                template_type: draft.template_type_id || 'free_letter',
                signer_name: draft.signer_name || 'لواء / موسى سعد محمد البدين',
                signer_title: draft.signer_title || 'مدير مديرية أمن أوباري',
                editor_employee: draft.editor || actorName,
                print_employee: draft.printer || actorName,
                notes: draft.template_name || 'مراسلة حرة',
                cc_list: JSON.stringify(draft.cc_list || []),
                status: 'issued'
              })
            });
          } catch (_) {}
        }

        const res = await apiFetch('/api/mail?type=official_letter');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data.success && Array.isArray(data.mail) && data.mail.length > 0) {
          const mapped = data.mail.map(mapMailRecordToTemplateDoc);
          setSavedTemplates(mapped);
          localStorage.setItem('ubari_generated_templates', JSON.stringify(mapped));
        }
      } catch (e) {
        console.warn('Templates sync note:', e.message);
      }
    };
    fetchSavedTemplates();
    fetchTrashArchive();
    return () => { isMounted = false; };
  }, []);

  // Close suggestions dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (
        employeeInputRef.current &&
        !employeeInputRef.current.contains(e.target) &&
        suggestionsBoxRef.current &&
        !suggestionsBoxRef.current.contains(e.target)
      ) {
        setShowEmployeeSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filtered employees for autocomplete suggestions (من قاعدة بيانات القوة العمومية 2,211 فرداً)
  const employeeSuggestions = useMemo(() => {
    const term = normalizeArabicText(employeeSearch);
    if (!forceMembers || forceMembers.length === 0) return [];

    const fromForce = forceMembers
      .filter(m => {
        if (!m || !m.name) return false;
        if (!term) return true;
        const normName = normalizeArabicText(m.name);
        const normJob = normalizeArabicText(m.job_number || '');
        const normNat = normalizeArabicText(m.national_id || '');
        const normFin = normalizeArabicText(m.financial_number || '');
        return normName.includes(term) || normJob.includes(term) || normNat.includes(term) || normFin.includes(term);
      })
      .slice(0, 25)
      .map(m => ({
        id: `force-${m.id}`,
        name: m.name,
        role: m.job_title || m.type || 'منتسب أمني',
        job_number: m.job_number || m.financial_number || '-',
        national_id: m.national_id || '-',
        department: m.department || 'مديرية أمن أوباري',
        hire_date: m.start_date || m.appointment_date || '2020-01-01',
        salary: m.basic_salary ? `${m.basic_salary} د.ل` : 'حسب الرتبة'
      }));

    return fromForce;
  }, [employeeSearch, forceMembers]);

  // Generate body text according to template type and employee
  const generateTemplateContent = (typeId, emp, ref) => {
    const rawName = emp?.name || (employeeSearch ? employeeSearch.trim() : '');
    const empName = rawName || (typeId === 'free_letter' ? '' : 'السيد الموظف');
    const jobNo = emp?.job_number || emp?.financial_number || '---';
    const nationalId = emp?.national_id || '---';
    const dept = emp?.department || 'مديرية أمن أوباري';
    const today = new Date().toLocaleDateString('ar-LY');

    switch (typeId) {
      case 'whomitmayconcern':
        return {
          subject: `إفادة لمن يهمه الأمر / ${empName}`,
          recipient: 'إلى من يهمه الأمر المحترمين ،،،',
          body: `تفيد مديرية أمن أوباري بأن السيد / ${empName}، الرقم الوطني: (${nationalId})، والرقم المالي والوظيفي: (${jobNo})، يعمل لدينا بالمديرية بصفة (${emp?.role || 'موظف'}) لدى (${dept})، ولا يزال مستمراً في أداء مهامه الوظيفية والنظامية حتى تاريخ إصدار هذه الإفادة.\n\nوقد أُعطيت له هذه الإفادة بناءً على طلبه الشخصي لتقديمها إلى من يهمه الأمر دون أدنى مسؤولية على مديرية أمن أوباري تجاه حقوق الغير أو أي التزامات مالية.`
        };

      case 'work_resumption':
        return {
          subject: `إفادة مباشرة عمل رسمي / ${empName}`,
          recipient: 'إلى السيد / رئيس قسم الشؤون الإدارية والمالية',
          body: `تفيد مديرية أمن أوباري بأن السيد / ${empName}، الرقم المالي: (${jobNo})، المقيد بقسم (${dept})، قد باشر عمله اليومي والفعلي بالمديرية اعتباراً من تاريخ اليوم ${today}م، وذلك بعد انتهاء فترة الإجازة / التكليف الممنوحة له قانوناً، وهو الآن يمارس اختصاصاته الوظيفية كالمعتاد.`
        };

      case 'work_continuation':
        return {
          subject: `إفادة استمرار بالعمل على رأس العمل / ${empName}`,
          recipient: 'إلى من يهمه الأمر المحترمين ،،،',
          body: `تشهد مديرية أمن أوباري بأن الموظف / ${empName}، حامل الرقم الوطني: (${nationalId}) والرقم المالي: (${jobNo})، هو أحد منتسبي المديرية التابعين لـ (${dept})، ولا يزال مستمراً في وظيفته الرسمية ومقيداً ضمن القوة العاملة على رأس العمل ولم ينقطع عن أداء واجباته الوظيفية.`
        };

      case 'experience_cert':
        return {
          subject: `شهادة خبرة وكفاءة مهنية / ${empName}`,
          recipient: 'إلى من يهمه الأمر المحترمين ،،،',
          body: `تشهد مديرية أمن أوباري بأن السيد / ${empName} قد عمل بالمديرية بصفة (${emp?.role || 'موظف رسمي'}) ومارس مهامه لدى (${dept}) بكل تفانٍ وإخلاص، وكان طيلة فترة عمله مثالاً للانضباط العالي والالتزام الأخلاقي وحسن السيرة والسلوك وتنفيذ التعليمات والأوامر الصادرة إليه بكفاءة واقتدار.`
        };

      case 'clearance':
        return {
          subject: `شهادة إخلاء طرف رسمية / ${empName}`,
          recipient: 'إلى السيد / مدير إدارة الشؤون الإدارية والمالية',
          body: `تشهد مديرية أمن أوباري بأن السيد / ${empName}، الرقم المالي: (${jobNo})، قد أتم إجراءات إخلاء طرفه بالكامل من كافة العهد الإدارية والمالية والأسلحة والآليات المسلمة إليه لدى كافة أقسام ومخازن ومكاتب مديرية أمن أوباري، وليس في ذمته أي التزامات وظيفية أو عينية حتى تاريخ إصدار هذا المستند.`
        };

      case 'internal_assignment':
        return {
          subject: `قرار تكليف داخلي رقم (${ref || '15/2026'}) بشأن تكليف موظف`,
          recipient: 'إلى كافة الأقسام والمراكز والوحدات التابعة للمديرية',
          body: `بناءً على مقتضيات المصلحة الأمنية العامة وحسن سير العمل بمديرية أمن أوباري:\n\nمادة (1): يُكلف السيد / ${empName}، الرقم المالي (${jobNo})، بالعمل في (${dept}) اعتباراً من تاريخ صدور هذا القرار.\n\nمادة (2): على كافة الأقسام والإدارات ذات العلاقة وضع هذا القرار موضع التنفيذ والعمل بموجبه من تاريخ صدوره.`
        };

      case 'secondment':
        return {
          subject: `قرار ندب وظيفي رقم (${ref || '15/2026'})`,
          recipient: 'إلى السيد / وكيل وزارة الداخلية المحترم',
          body: `بناءً على مقتضيات المصلحة العامة، يُندب السيد / ${empName}، الرقم المالي: (${jobNo})، من عمله بمديرية أمن أوباري للعمل لدى الجهة الطالبة، على أن تسري بحقه كافة القوانين واللوائح المنظمة للندب الوظيفي بوزارة الداخلية.`
        };

      case 'referral_letter':
        return {
          subject: `إحالة مستندات ومعاملة رسمية تخص / ${empName}`,
          recipient: 'إلى السيد / مدير الإدارة العامة للتفتيش والمتابعة',
          body: `نحيل إليكم طيه ملف ومعاملة السيد / ${empName}، الرقم المالي: (${jobNo})، للتفضل بالاطلاع وإجراء ما يلزم من اختصاص وفق الضوابط والتعليمات المنظمة والمعمول بها لدينا.`
        };

      case 'salary_cert':
        return {
          subject: `شهادة بيان مرتب شهري تخص / ${empName}`,
          recipient: 'إلى إدارة المصرف المحترمين ،،،',
          body: `تشهد الشؤون المالية والمرتبات بمديرية أمن أوباري بأن السيد / ${empName}، الرقم المالي: (${jobNo})، يتقاضى مرتباً شهرياً وفق البيانات المقيدة بالسجل المالي المعتمد (${emp?.basic_salary || emp?.salary || '---'}) د.ل، وقد أُعطيت له هذه الشهادة بناءً على طلبه لتقديمها إلى مصرفكم.`
        };

      case 'clinic_referral':
        return {
          subject: `إحالة طبية وعلاجية للكشف بالعيادة / ${empName}`,
          recipient: 'إلى السادة / إدارة الخدمات الطبية والعيادة المعتمدة المحترمين',
          body: `يرجى التفضل بقبول السيد / ${empName}، الرقم المالي: (${jobNo})، التابع لمديرية أمن أوباري، وتوقيع الكشف الطبي والفحوصات اللازمة عليه وموافاتنا بتقريركم الطبي حول حالته الصحية وما يتقرر له من علاج أو راحة طبية وفق الأصول الطبية المعتمدة.`
        };

      case 'free_letter':
      default:
        return {
          subject: 'مراسلة حرة بخصوص متابعة الإجراءات الإدارية والأمنية',
          recipient: 'إلى السيد / مدير إدارة الشؤون الإدارية والمالية',
          body: empName
            ? `نحيل إليكم هذا الكتاب بخصوص الموظف / ${empName} (الرقم المالي: ${jobNo}) للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة المنظمة لمديرية أمن أوباري.`
            : 'نحيل إليكم هذا الكتاب للتفضل بالعلم واتخاذ ما يلزم من إجراءات وتدابير وفق ما تقتضيه المصلحة الأمنية العامة المنظمة لمديرية أمن أوباري، وموافاتنا بما تم اتخاذه بالخصوص.'
        };
    }
  };

  // Helper to get next unique dynamic code that increments with every new report
  const getNextReportCode = (list = savedTemplates) => {
    let maxNum = 0;
    if (Array.isArray(list)) {
      list.forEach(item => {
        if (item && item.code_no) {
          const match = String(item.code_no).match(/(\d+)$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxNum) maxNum = num;
          }
        }
      });
    }
    const savedCounter = parseInt(localStorage.getItem('ubari_report_code_counter') || '0', 10);
    const nextSeq = Math.max(maxNum, savedCounter) + 1;
    localStorage.setItem('ubari_report_code_counter', String(nextSeq));
    return `2026-T${String(nextSeq).padStart(2, '0')}`;
  };

  const [isArchiveRefreshing, setIsArchiveRefreshing] = useState(false);

  // بناء كائن المستند الرسمي للنموذج الإداري
  const buildTemplateDocumentObject = (typeId, empName, empObj, refNum, customSubject = '') => {
    const tplInfo = TEMPLATE_TYPES.find(t => t.id === typeId) || TEMPLATE_TYPES[0];
    const content = generateTemplateContent(typeId, empObj, refNum);
    const codeNo = getNextReportCode(savedTemplates);
    const dateFormatted = new Date().toLocaleDateString('ar-LY');

    const cleanRef = (refNum || '').trim();
    const recordNum = cleanRef || String(savedTemplates.length + 14);
    const refFormatted = cleanRef
      ? (cleanRef.includes('/') ? cleanRef : `${cleanRef}/2026`)
      : `${recordNum}/2026`;
    const resolvedSubject = customSubject && String(customSubject).trim()
      ? String(customSubject).trim()
      : content.subject;

    return {
      id: Date.now(),
      code_no: codeNo,
      record_number: recordNum,
      reference: refFormatted,
      template_type_id: typeId,
      template_name: tplInfo.name,
      employee_name: empName || '',
      employee_role: empObj?.role || (empName ? 'موظف' : ''),
      employee_job_no: empObj?.job_number || empObj?.financial_number || '-',
      employee_national_id: empObj?.national_id || '-',
      employee_dept: empObj?.department || 'الشؤون الإدارية والمالية',
      date: dateFormatted,

      // Header fields
      header_moi_ar: 'وزارة الداخلية',
      header_dir_ar: 'مديرية أمن أوباري',
      header_moi_en: 'Ministry of Interior',
      header_dir_en: 'Ubari Security Directorate',
      show_header_emblem: true,
      show_qr: true,

      // Subject & Pre-text
      subject: resolvedSubject,

      // Recipient & Greetings (الرسالة القديمة المعتمدة)
      recipient: content.recipient,
      greeting_1: 'بعد التحيـــــة والســــلام ،،،',
      prayer_line: 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه',

      // Body text & Typography
      body_text: content.body,
      font_family: "'Cairo', sans-serif",
      font_size: '16.5px',
      line_height: '2',
      text_align: 'right',
      font_weight: 'normal',
      font_style: 'normal',
      text_decoration: 'none',
      text_color: '#000000',

      // Signer & Stamp
      signer_name: 'لواء / موسى سعد محمد البدين',
      signer_title: 'مدير مديرية أمن أوباري',
      show_stamp: true,
      stamp_layout: 'side',
      sig_position: 'left',
      stamp_text_1: 'وزارة الداخلية',
      stamp_text_2: 'مديرية أمن أوباري',
      stamp_text_3: '* مكتب المدير *',

      // CC List
      cc_list: [
        'السيد / وكيل وزارة الداخلية',
        ...(empName ? ['الملف الوظيفي والشخصي للمعني'] : []),
        'قسم الشؤون الإدارية والمالية',
        'قسم المحفوظات والسجلات بالمديرية',
        'الإدارة العامة للتفتيش والمتابعة',
        'وحدة المتابعة والتوثيق'
      ],

      // Footer
      editor: actorName,
      printer: actorName,
      phone: OFFICIAL_CONTACT_DEFAULTS.phone,
      email: OFFICIAL_CONTACT_DEFAULTS.email,
      created_at: new Date().toISOString()
    };
  };

  // 1. حفظ وطباعة النموذج فوراً وبشكل حقيقي (A4 Direct Print)
  const handleCreateAndPrintDirectly = async () => {
    if (isSubmittingRef.current) return;
    if (selectedTemplateType !== 'free_letter' && !employeeSearch.trim()) {
      alert('يرجى إدخال أو اختيار اسم الموظف أولاً للطباعة الفورية');
      return;
    }

    isSubmittingRef.current = true;
    try {
      let newDoc = buildTemplateDocumentObject(selectedTemplateType, employeeSearch, selectedEmployee, referenceNumber, letterSubjectInput);

      // حفظ حقيقي في خادم وقاعدة بيانات SQLite المركزية
      const mut = await executeApiMutation('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'official_letter',
          code_no: newDoc.code_no,
          record_number: newDoc.record_number,
          reference: newDoc.reference,
          reply_to_reference: newDoc.employee_job_no,
          recipient: newDoc.employee_name,
          recipient_title: newDoc.employee_role,
          subject: newDoc.subject,
          letter_body: newDoc.body_text,
          date: newDoc.date,
          template_type: newDoc.template_type_id,
          signer_name: newDoc.signer_name,
          signer_title: newDoc.signer_title,
          editor_employee: newDoc.editor,
          print_employee: newDoc.printer,
          phone: newDoc.phone,
          email: newDoc.email,
          notes: newDoc.template_name,
          cc_list: JSON.stringify(newDoc.cc_list),
          status: 'issued'
        })
      });
      if (!mut.offline && !mut.ok) {
        setNotificationMsg(`⚠️ ${mut.message || 'تعذر حفظ النموذج في قاعدة البيانات'}`);
        setTimeout(() => setNotificationMsg(''), 4500);
        return;
      }
      if (!mut.offline && mut.json?.success && mut.json.mail && mut.json.mail.id) {
        newDoc = { ...newDoc, id: mut.json.mail.id, code_no: mut.json.mail.code_no || newDoc.code_no };
      }

      const updatedList = [newDoc, ...savedTemplates.filter(item => item.id !== newDoc.id)];
      setSavedTemplates(updatedList);
      localStorage.setItem('ubari_generated_templates', JSON.stringify(updatedList));

      setActiveDocument(newDoc);
      setShowDocModal(true);

      // طباعة ورقية فورية بدون أي تأخير
      setTimeout(() => {
        const el = document.getElementById('official-template-to-print');
        if (el) {
          printDocumentInIframe(el.outerHTML, `نموذج_${newDoc.template_name}_${newDoc.code_no}`);
        }
      }, 350);

      setNotificationMsg(`تم حفظ وطباعة نموذج «${newDoc.template_name}» برقم إشاري (${newDoc.reference}) فوراً`);
      setTimeout(() => setNotificationMsg(''), 4500);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  // 2. معاينة وتحرير النموذج (فتح المحرر الشامل والشاشة المزدوجة)
  const handlePreviewTemplateModal = async () => {
    if (isSubmittingRef.current) return;
    if (selectedTemplateType !== 'free_letter' && !employeeSearch.trim()) {
      alert('يرجى إدخال أو اختيار اسم الموظف أولاً للمعاينة والتحرير');
      return;
    }

    isSubmittingRef.current = true;
    try {
      let newDoc = buildTemplateDocumentObject(selectedTemplateType, employeeSearch, selectedEmployee, referenceNumber, letterSubjectInput);

      const mut = await executeApiMutation('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'official_letter',
          code_no: newDoc.code_no,
          record_number: newDoc.record_number,
          reference: newDoc.reference,
          reply_to_reference: newDoc.employee_job_no,
          recipient: newDoc.employee_name,
          recipient_title: newDoc.employee_role,
          subject: newDoc.subject,
          letter_body: newDoc.body_text,
          date: newDoc.date,
          template_type: newDoc.template_type_id,
          signer_name: newDoc.signer_name,
          signer_title: newDoc.signer_title,
          editor_employee: newDoc.editor,
          print_employee: newDoc.printer,
          phone: newDoc.phone,
          email: newDoc.email,
          notes: newDoc.template_name,
          cc_list: JSON.stringify(newDoc.cc_list),
          status: 'issued'
        })
      });
      if (!mut.offline && !mut.ok) {
        setNotificationMsg(`⚠️ ${mut.message || 'تعذر حفظ النموذج في قاعدة البيانات'}`);
        setTimeout(() => setNotificationMsg(''), 4500);
        return;
      }
      if (!mut.offline && mut.json?.success && mut.json.mail && mut.json.mail.id) {
        newDoc = { ...newDoc, id: mut.json.mail.id, code_no: mut.json.mail.code_no || newDoc.code_no };
      }

      const updatedList = [newDoc, ...savedTemplates.filter(item => item.id !== newDoc.id)];
      setSavedTemplates(updatedList);
      localStorage.setItem('ubari_generated_templates', JSON.stringify(updatedList));

      setActiveDocument(newDoc);
      setEditorViewMode('split');
      setShowDocModal(true);
      setNotificationMsg(`تم فتح محرر نموذج «${newDoc.template_name}» في الشاشة المزدوجة`);
      setTimeout(() => setNotificationMsg(''), 4500);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  // 3. تفريغ حقول النموذج والبدء من جديد
  const handleResetTemplateForm = () => {
    setEmployeeSearch('');
    setSelectedEmployee(null);
    setReferenceNumber('');
    setLetterSubjectInput('');
    setSelectedTemplateType('free_letter');
    setNotificationMsg('تم تفريغ حقول النموذج بنجاح');
    setTimeout(() => setNotificationMsg(''), 3000);
  };

  // 4. طباعة مباشرة من جدول الأرشيف
  const handleDirectPrintFromArchive = (item) => {
    setActiveDocument(item);
    setShowDocModal(true);
    setTimeout(() => {
      const el = document.getElementById('official-template-to-print');
      if (el) {
        printDocumentInIframe(el.outerHTML, `نموذج_${item.template_name}_${item.code_no}`);
      }
    }, 350);
  };

  // 5. طباعة كشف سجل الأرشيف كاملاً (A4 Report)
  const handlePrintArchiveRegistryReport = () => {
    const today = new Date().toLocaleDateString('ar-LY', { year: 'numeric', month: 'long', day: 'numeric' });
    const html = `
      <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 25px; color: #0a192f;">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px;">
          <div style="text-align: right;">
            <div style="font-size: 13px; font-weight: 800;">دولة ليبيا - وزارة الداخلية</div>
            <div style="font-size: 17px; font-weight: 900; color: #1e3a8a; margin: 3px 0;">مديرية أمن أوبـــــــــــاري</div>
            <div style="font-size: 12px; color: #475569;">قسم الشؤون الإدارية والمالية | سجل النماذج والقرارات الصادرة</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 20px; font-weight: 900; color: #1e3a8a;">كشف سجل النماذج والرسائل الإدارية</div>
            <div style="font-size: 12px; color: #64748b; margin-top: 4px;">إجمالي النماذج: (${filteredArchive.length}) نموذج</div>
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
              <th style="padding: 8px; border: 1px solid #1e3a8a;">نوع النموذج / عنوان الرسالة</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a;">اسم المعني / الموظف</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">الرقم الإشاري</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">التاريخ</th>
              <th style="padding: 8px; border: 1px solid #1e3a8a; text-align: center;">المحرر</th>
            </tr>
          </thead>
          <tbody>
            ${filteredArchive.map((item, idx) => {
              const subj = getDisplaySubject(item);
              const showTpl = item.template_name && subj !== item.template_name;
              return `
              <tr style="background: ${idx % 2 === 0 ? '#f8fafc' : '#ffffff'};">
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center; font-weight: 700; color: #1e3a8a;">${item.code_no || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; color: #0a192f;">
                  <div style="font-weight: 800;">${subj}</div>
                  ${showTpl ? `<div style="font-size: 11px; color: #475569; margin-top: 2px;">${item.template_name}</div>` : ''}
                </td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; font-weight: 700; color: #1e3a8a;">${item.employee_name || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.reference || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.date || '—'}</td>
                <td style="padding: 7px; border: 1px solid #cbd5e1; text-align: center;">${item.editor || actorName}</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    printDocumentInIframe(html, 'كشف_سجل_النماذج_الإدارية');
  };

  // 6. تصدير سجل النماذج إلى Excel / CSV
  const handleExportArchiveToExcel = () => {
    if (filteredArchive.length === 0) {
      alert('لا توجد نماذج في السجل لتصديرها');
      return;
    }
    const headers = ['الكود', 'نوع النموذج / عنوان الرسالة', 'اسم المعني / الموظف', 'الرقم الإشاري', 'التاريخ', 'المحرر'];
    const rows = filteredArchive.map(item => {
      const subj = getDisplaySubject(item);
      const combined = item.template_name && subj !== item.template_name
        ? `${subj} (${item.template_name})`
        : subj;
      return [
        `"${item.code_no || ''}"`,
        `"${combined.replace(/"/g, '""')}"`,
        `"${item.employee_name || ''}"`,
        `"${item.reference || ''}"`,
        `"${item.date || ''}"`,
        `"${item.editor || actorName}"`
      ];
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `سجل_النماذج_الإدارية_أوباري_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 7. تحديث النماذج من السيرفر
  const handleRefreshArchive = async () => {
    setIsArchiveRefreshing(true);
    try {
      const res = await apiFetch('/api/mail');
      const data = await res.json();
      if (data.success && Array.isArray(data.mail)) {
        const letters = data.mail.filter(m => m.type === 'official_letter' || m.template_type);
        if (letters.length > 0) {
          const mapped = letters.map(mapMailRecordToTemplateDoc);
          setSavedTemplates(mapped);
          localStorage.setItem('ubari_generated_templates', JSON.stringify(mapped));
        }
      }
      setNotificationMsg('تم تحديث ومزامنة سجل النماذج الإدارية بنجاح');
    } catch (err) {
      setNotificationMsg('تم تحديث العرض من السجلات المحلية');
    } finally {
      setTimeout(() => {
        setIsArchiveRefreshing(false);
        setNotificationMsg('');
      }, 1500);
    }
  };

  // Save current active document edits to backend SQLite & localStorage archive
  const handleSaveDocEdits = async () => {
    if (!activeDocument) return;
    let savedDoc = { ...activeDocument };
    const isRealDbRow = Number.isInteger(Number(activeDocument.id)) && !activeDocument.isLocalStarter && Number(activeDocument.id) < 1000000000000;

    if (isRealDbRow) {
      const mut = await executeApiMutation(`/api/mail/${activeDocument.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: activeDocument.subject,
          recipient: activeDocument.employee_name || activeDocument.recipient,
          recipient_title: activeDocument.employee_role,
          reference: activeDocument.reference,
          letter_body: activeDocument.body_text,
          signer_name: activeDocument.signer_name,
          signer_title: activeDocument.signer_title,
          editor_employee: activeDocument.editor,
          print_employee: activeDocument.printer,
          notes: activeDocument.template_name,
          cc_list: JSON.stringify(activeDocument.cc_list || [])
        })
      });
      if (!mut.offline && !mut.ok) {
        setNotificationMsg(`⚠️ ${mut.message || 'تعذر حفظ تعديلات النموذج في قاعدة البيانات'}`);
        setTimeout(() => setNotificationMsg(''), 4500);
        return;
      }
    } else {
      const mut = await executeApiMutation('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'official_letter',
          code_no: activeDocument.code_no,
          record_number: activeDocument.record_number,
          reference: activeDocument.reference,
          reply_to_reference: activeDocument.employee_job_no,
          recipient: activeDocument.employee_name || activeDocument.recipient,
          recipient_title: activeDocument.employee_role,
          subject: activeDocument.subject,
          letter_body: activeDocument.body_text,
          date: activeDocument.date,
          template_type: activeDocument.template_type_id || 'free_letter',
          signer_name: activeDocument.signer_name,
          signer_title: activeDocument.signer_title,
          editor_employee: activeDocument.editor,
          print_employee: activeDocument.printer,
          notes: activeDocument.template_name,
          cc_list: JSON.stringify(activeDocument.cc_list || []),
          status: 'issued'
        })
      });
      if (!mut.offline && !mut.ok) {
        setNotificationMsg(`⚠️ ${mut.message || 'تعذر حفظ النموذج في قاعدة البيانات'}`);
        setTimeout(() => setNotificationMsg(''), 4500);
        return;
      }
      if (!mut.offline && mut.json?.success && mut.json.mail && mut.json.mail.id) {
        savedDoc = { ...savedDoc, id: mut.json.mail.id, isLocalStarter: false, code_no: mut.json.mail.code_no || savedDoc.code_no };
        setActiveDocument(savedDoc);
      }
    }

    const updatedList = savedTemplates.map(item =>
      item.id === activeDocument.id ? savedDoc : item
    );
    if (!updatedList.some(item => item.id === savedDoc.id)) {
      updatedList.unshift(savedDoc);
    }
    setSavedTemplates(updatedList);
    localStorage.setItem('ubari_generated_templates', JSON.stringify(updatedList));

    setNotificationMsg('✅ تم حفظ وتحديث كافة تعديلات النموذج في قاعدة البيانات المركزية');
    setTimeout(() => setNotificationMsg(''), 4000);
  };

  // Helper: Add CC Item
  const handleAddCcItem = () => {
    if (!newCcEntity.trim() || !activeDocument) return;
    const currentList = Array.isArray(activeDocument.cc_list) ? activeDocument.cc_list : [];
    setActiveDocument({
      ...activeDocument,
      cc_list: [...currentList, newCcEntity.trim()]
    });
    setNewCcEntity('');
  };

  // Helper: Remove CC Item
  const handleRemoveCcItem = (index) => {
    if (!activeDocument) return;
    const currentList = Array.isArray(activeDocument.cc_list) ? activeDocument.cc_list : [];
    setActiveDocument({
      ...activeDocument,
      cc_list: currentList.filter((_, idx) => idx !== index)
    });
  };

  // Helper: Insert variable token into body
  const insertVariableIntoBody = (val) => {
    if (!activeDocument) return;
    const current = activeDocument.body_text || '';
    const sep = current.trimEnd().endsWith(']]') ? '\n' : ' ';
    setActiveDocument({
      ...activeDocument,
      body_text: current ? `${current}${sep}${val}` : val
    });
  };

  // Helper: Insert phrase into body
  const insertPhraseIntoBody = (phrase) => {
    if (!activeDocument) return;
    const current = activeDocument.body_text || '';
    setActiveDocument({
      ...activeDocument,
      body_text: current ? `${current}\n\n${phrase}` : phrase
    });
  };

  // Generate QR Code dynamically
  useEffect(() => {
    if (activeDocument) {
      const qrPayload = `دولة ليبيا - وزارة الداخلية\nمديرية أمن أوباري\nالنوع: ${activeDocument.template_name}\nالمعني: ${activeDocument.employee_name}\nالرقم الإشاري: ${activeDocument.reference}\nالكود: ${activeDocument.code_no}\nالتاريخ: ${activeDocument.date}\nتحقق: https://moi.gov.ly/verify?cert=${activeDocument.code_no}`;
      QRCode.toDataURL(qrPayload, {
        width: 140,
        margin: 1,
        color: { dark: '#0a192f', light: '#ffffff' }
      })
        .then(url => setQrCodeDataUrl(url))
        .catch(err => console.error('QR code error:', err));
    }
  }, [activeDocument]);

  // Direct Browser Print Trigger
  const handlePrintDocument = () => {
    const el = document.getElementById('official-template-to-print');
    if (el) {
      printDocumentInIframe(el.outerHTML, activeDocument?.template_name || 'وثيقة رسمية');
    } else {
      window.print();
    }
  };

  // Delete from archive & backend SQLite
  const handleDeleteTemplate = async (id, name) => {
    if (!window.confirm(`هل أنت متأكد من حذف المستند الخاص بـ "${name}" نهائياً من قاعدة البيانات؟`)) return;
    const isRealDbRow = Number.isInteger(Number(id)) && Number(id) < 1000000000000;
    let offlineDeleted = !isRealDbRow;
    if (isRealDbRow) {
      const mut = await executeApiMutation(`/api/mail/${id}`, { method: 'DELETE' });
      if (!mut.offline && !mut.ok && mut.status !== 404) {
        setNotificationMsg(`⚠️ ${mut.message || 'تعذر حذف المستند من قاعدة البيانات'}`);
        setTimeout(() => setNotificationMsg(''), 4500);
        return;
      }
      offlineDeleted = Boolean(mut.offline);
    }
    const updated = savedTemplates.filter(t => t.id !== id);
    setSavedTemplates(updated);
    localStorage.setItem('ubari_generated_templates', JSON.stringify(updated));
    if (activeDocument && activeDocument.id === id) {
      setShowDocModal(false);
    }
    setNotificationMsg(offlineDeleted ? '✅ تم حذف النموذج محلياً' : '✅ تم حذف النموذج مع حفظ نسخة في سلة الاسترجاع بالخادم');
    fetchTrashArchive();
    setTimeout(() => setNotificationMsg(''), 4000);
  };

  const templateSelection = useBulkSelection();

  const handleBulkDeleteTemplates = async () => {
    const ids = templateSelection.selectedIds;
    if (!ids.length) return;
    if (!window.confirm(`هل أنت متأكد من حذف عدد (${ids.length}) نماذج نهائياً من قاعدة البيانات؟`)) return;
    templateSelection.setIsBulkDeleting(true);
    const { deletedIds, failed, offlineMode } = await executeBulkDelete({
      ids,
      getUrl: (id) => `/api/mail/${id}`
    });
    templateSelection.setIsBulkDeleting(false);
    if (deletedIds.length > 0) {
      const deletedSet = new Set(deletedIds);
      const updated = savedTemplates.filter((t) => !deletedSet.has(t.id));
      setSavedTemplates(updated);
      localStorage.setItem('ubari_generated_templates', JSON.stringify(updated));
      if (activeDocument && deletedSet.has(activeDocument.id)) {
        setShowDocModal(false);
      }
      templateSelection.clearSelection();
    }
    if (failed.length > 0) {
      setNotificationMsg(`⚠️ تم حذف ${deletedIds.length} وتعذر حذف ${failed.length}: ${failed[0].message}`);
    } else {
      setNotificationMsg(offlineMode ? `✅ تم حذف (${deletedIds.length}) نماذج محلياً` : `✅ تم حذف (${deletedIds.length}) نماذج رسمياً من قاعدة البيانات`);
    }
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  // Filtered archive list (يدعم البحث الحقيقي بالعنوان/الموضوع والكود والاسم والرقم الإشاري)
  const filteredArchive = useMemo(() => {
    const toAsciiDigits = (v) =>
      String(v || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

    const normalizeCode = (v) =>
      toAsciiDigits(v).trim().toLowerCase().replace(/[\s_-]+/g, '');

    const rawGeneral = toAsciiDigits(archiveSearch).trim();
    const generalTerm = normalizeArabicText(rawGeneral);
    const generalCodeTerm = normalizeCode(rawGeneral);
    const subjectTerm = normalizeArabicText(toAsciiDigits(subjectFilterQuery));

    return savedTemplates.filter((doc) => {
      const displaySubject = getDisplaySubject(doc);

      if (subjectTerm) {
        const matchesSubj =
          normalizeArabicText(toAsciiDigits(displaySubject)).includes(subjectTerm) ||
          normalizeArabicText(toAsciiDigits(doc.template_name)).includes(subjectTerm);
        if (!matchesSubj) return false;
      }

      if (!generalTerm && !generalCodeTerm) return true;

      const rawCode = toAsciiDigits(doc.code_no).trim().toLowerCase();
      const normCode = normalizeCode(doc.code_no);
      const codeParts = rawCode.split('-').filter(Boolean);
      const reversedCode = codeParts.length > 1 ? codeParts.slice().reverse().join('') : normCode;

      const matchesCode =
        Boolean(generalCodeTerm) &&
        (rawCode.includes(rawGeneral.toLowerCase()) ||
          normCode.includes(generalCodeTerm) ||
          reversedCode.includes(generalCodeTerm));

      return (
        matchesCode ||
        normalizeArabicText(toAsciiDigits(displaySubject)).includes(generalTerm) ||
        normalizeArabicText(toAsciiDigits(doc.employee_name)).includes(generalTerm) ||
        normalizeArabicText(toAsciiDigits(doc.template_name)).includes(generalTerm) ||
        normalizeArabicText(toAsciiDigits(doc.recipient)).includes(generalTerm) ||
        normalizeArabicText(toAsciiDigits(doc.body_text)).includes(generalTerm) ||
        (doc.reference && normalizeArabicText(toAsciiDigits(doc.reference)).includes(generalTerm))
      );
    });
  }, [savedTemplates, archiveSearch, subjectFilterQuery]);

  return (
    <div className="templates-section-wrapper">
      {/* Floating Notification */}
      {notificationMsg && (
        <div className="moi-success-notification">
          <CheckCircle2 size={18} color="#16a34a" />
          <span>{notificationMsg}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MAIN CARD: EXACT REPLICA OF USER PHOTOS 1, 2, 3, 4                         */}
      {/* ========================================================================= */}
      <div className="templates-official-card">
        {/* Header with Title and Orange Vertical Bar (Photo 1) */}
        <div className="templates-card-header">
          <div className="templates-title-block">
            <span className="orange-vertical-bar" />
            <h3 className="templates-title-text">النماذج والرسائل الإدارية</h3>
          </div>
        </div>

        {/* The 3 Inputs Row with Proper Labels */}
        <div className="templates-inputs-row">
          {/* Input 1: Force Name Autocomplete Dropdown */}
          <div className="template-field-wrap">
            <label className="template-field-label">
              <User size={14} color="#1e3a8a" />
              <span>
                اسم العضو / الموظف المعني:
                {selectedTemplateType === 'free_letter' && (
                  <span style={{ fontSize: '11px', color: '#10b981', marginRight: '6px', fontWeight: 700 }}>
                    (اختياري للمراسلة الحرة)
                  </span>
                )}
              </span>
            </label>
            <ForceNameAutocomplete
              value={employeeSearch}
              onChange={(val) => {
                setEmployeeSearch(val);
                if (!val) setSelectedEmployee(null);
              }}
              onSelect={(member) => {
                setSelectedEmployee(member);
                setEmployeeSearch(member.name);
              }}
              forceMembers={forceMembers}
              placeholder="اكتب أول حرف لعرض الأسماء المطابقة..."
            />
          </div>

          {/* Input 2: Template Type Dropdown */}
          <div className="template-field-wrap">
            <label className="template-field-label">
              <FileText size={14} color="#1e3a8a" />
              <span>نوع النموذج أو القرار الإداري:</span>
            </label>
            <div className="field-select-box">
              <select
                className="template-dropdown-select"
                value={selectedTemplateType}
                onChange={(e) => setSelectedTemplateType(e.target.value)}
              >
                {TEMPLATE_TYPES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="select-arrow-icon" />
            </div>
          </div>

          {/* Input 3: Reference Number */}
          <div className="template-field-wrap">
            <label className="template-field-label">
              <Hash size={14} color="#1e3a8a" />
              <span>الرقم الإشاري والتسلسل (اختياري):</span>
            </label>
            <div className="field-input-box">
              <input
                type="text"
                className="template-text-input ref-number-input"
                placeholder="الرقم الإشاري (مثال: 15/2026)"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
              />
            </div>
          </div>

          {/* Input 4: Subject of Letter */}
          <div className="template-field-wrap">
            <label className="template-field-label">
              <FileText size={14} color="#1e3a8a" />
              <span>موضوع الرسالة (اختياري):</span>
            </label>
            <div className="field-input-box">
              <input
                type="text"
                className="template-text-input"
                placeholder="مثال: بشأن تكليف دورية / متابعة إجراء..."
                value={letterSubjectInput}
                onChange={(e) => setLetterSubjectInput(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Selected Employee Info Preview Strip */}
        {selectedEmployee && (
          <div className="selected-employee-preview-bar">
            <div className="emp-preview-item">
              <span className="lbl">الصفة والرتبة:</span>
              <strong>{selectedEmployee.role || 'عضو شرطة'} / {selectedEmployee.name}</strong>
            </div>
            <div className="emp-preview-item">
              <span className="lbl">الرقم المالي:</span>
              <span className="badge-emp">{selectedEmployee.financial_number || selectedEmployee.job_number || '---'}</span>
            </div>
            <div className="emp-preview-item">
              <span className="lbl">الرقم الوطني:</span>
              <span>{selectedEmployee.national_id || '---'}</span>
            </div>
            <div className="emp-preview-item">
              <span className="lbl">الإدارة / التبعية:</span>
              <span>{selectedEmployee.department || 'مديرية أمن أوباري'}</span>
            </div>
          </div>
        )}

        {/* Action Buttons: Save & Print, Preview & Edit, Reset */}
        <div className="templates-actions-row">
          <button
            type="button"
            className="btn-save-and-print"
            onClick={handleCreateAndPrintDirectly}
            title="حفظ النموذج في قاعدة البيانات المركزية وأمر الطباعة الرسمي A4 فوراً"
          >
            <Printer size={16} />
            <span>حفظ وطباعة النموذج فوراً</span>
          </button>

          <button
            type="button"
            className="btn-create-official-letter"
            onClick={handlePreviewTemplateModal}
            title="فتح محرر النموذج والشاشة المزدوجة لتعديل البيانات والنصوص"
          >
            <Eye size={16} />
            <span>معاينة وتحرير النموذج (المحرر + A4)</span>
          </button>

          <button
            type="button"
            className="btn-reset-form"
            onClick={handleResetTemplateForm}
            title="مسح الحقول للبدء بنموذج جديد"
          >
            <RotateCcw size={15} />
            <span>تفريغ الحقول</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ARCHIVE TABLE: HISTORY OF GENERATED TEMPLATES & RECENT DOCUMENTS           */}
      {/* ========================================================================= */}
      <div className="templates-archive-card">
        {/* Top Bar: Title & Operational Actions Toolbar */}
        <div className="mail-table-top-bar">
          <div className="table-title-area">
            <h4>
              <span>سجل النماذج والرسائل المنشأة</span>
              <span className="title-count-pill">{filteredArchive.length}</span>
            </h4>
            <span>الأرشيف الإداري للمستندات والإفادات والقرارات الصادرة</span>
          </div>

          <div className="table-actions-toolbar">
            <button
              type="button"
              className="btn-toolbar-table-action btn-print-report"
              onClick={handlePrintArchiveRegistryReport}
              title="طباعة كشف سجل النماذج الإدارية المعتمد (ورقة رسمية A4)"
            >
              <Printer size={14} />
              <span>طباعة الكشف</span>
            </button>
            <button
              type="button"
              className="btn-toolbar-table-action btn-export-excel"
              onClick={handleExportArchiveToExcel}
              title="تصدير بيانات السجل كملف Excel / CSV"
            >
              <Download size={14} />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              className="btn-toolbar-table-action"
              onClick={() => {
                fetchTrashArchive();
                setShowTrashDrawer((prev) => !prev);
              }}
              title="استرجاع المراسلات المحذوفة"
              style={{ background: '#fff7ed', color: '#c2410c', border: '1px solid #fdba74' }}
            >
              <RotateCcw size={14} />
              <span>المحذوفات ({trashItems.length})</span>
            </button>
            <button
              type="button"
              className="btn-toolbar-table-action btn-refresh-table"
              onClick={handleRefreshArchive}
              title="تحديث ومزامنة بيانات السجل المركزي"
            >
              <RefreshCw size={14} className={isArchiveRefreshing ? 'spin-anim' : ''} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {showTrashDrawer && (
          <div style={{ margin: '0 0 14px', padding: '12px 14px', borderRadius: '10px', background: '#fff7ed', border: '1px solid #fed7aa' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', fontWeight: 800, fontSize: '13px', color: '#9a3412' }}>
              <span>سلة استرجاع المراسلات المحذوفة ({trashItems.length})</span>
              <button type="button" onClick={() => setShowTrashDrawer(false)} style={{ background: 'transparent', border: 'none', color: '#9a3412', cursor: 'pointer', fontWeight: 800 }}>إغلاق ✕</button>
            </div>
            {trashItems.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: '#7c2d12' }}>لا توجد مراسلات محذوفة محفوظة في سلة الاسترجاع حالياً.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {trashItems.map((entry) => (
                  <div key={entry.trash_key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', background: '#ffffff', border: '1px solid #fed7aa', fontSize: '12.5px' }}>
                    <div>
                      <strong>{entry.record?.reference || '—'}</strong> — {entry.record?.subject || 'بدون موضوع'}
                      <span style={{ color: '#64748b', marginRight: '8px', fontSize: '11.5px' }}>
                        (حذف بواسطة {entry.deleted_by} • {entry.deleted_at})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreFromTrash(entry.trash_key)}
                      style={{ padding: '5px 11px', borderRadius: '7px', border: 'none', background: '#15803d', color: '#ffffff', fontWeight: 800, fontSize: '12px', cursor: 'pointer' }}
                    >
                      استعادة
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Dedicated Search Bar */}
        <div className="mail-table-search-bar">
          <div className="search-input-wrapper">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="mail-search-input"
              placeholder="ابحث بموضوع الرسالة، الاسم، نوع النموذج، الكود، أو الرقم الإشاري..."
              value={archiveSearch}
              onChange={(e) => setArchiveSearch(e.target.value)}
            />
            {archiveSearch && (
              <button
                type="button"
                className="btn-clear-search"
                onClick={() => setArchiveSearch('')}
                title="مسح البحث"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="search-filters-group" style={{ flexWrap: 'wrap' }}>
            <div className="search-input-wrapper" style={{ minWidth: '220px', flex: '0 1 260px' }}>
              <FileText size={15} className="search-icon" />
              <input
                type="text"
                className="mail-search-input"
                placeholder="بحث حسب الموضوع..."
                value={subjectFilterQuery}
                onChange={(e) => setSubjectFilterQuery(e.target.value)}
                aria-label="بحث حسب موضوع الرسالة"
              />
              {subjectFilterQuery && (
                <button
                  type="button"
                  className="btn-clear-search"
                  onClick={() => setSubjectFilterQuery('')}
                  title="مسح بحث الموضوع"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="search-results-counter">
              <span>السجلات: <strong>{filteredArchive.length}</strong></span>
            </div>
          </div>
        </div>

        <BulkSelectionBar
          selectedCount={templateSelection.selectedCount}
          visibleCount={filteredArchive.length}
          allVisibleSelected={templateSelection.areAllVisibleSelected(filteredArchive.map((i) => i.id))}
          onToggleSelectAll={() => templateSelection.toggleAllVisible(filteredArchive.map((i) => i.id))}
          onClearSelection={templateSelection.clearSelection}
          onDeleteSelected={handleBulkDeleteTemplates}
          isDeleting={templateSelection.isBulkDeleting}
          entityLabel="نموذج"
        />

        <div className="table-responsive-wrapper">
          <table className="templates-official-table">
            <thead>
              <tr>
                <th style={{ width: '38px', textAlign: 'center' }} title="تحديد الكل للحذف">
                  <input
                    type="checkbox"
                    checked={templateSelection.areAllVisibleSelected(filteredArchive.map((i) => i.id))}
                    onChange={() => templateSelection.toggleAllVisible(filteredArchive.map((i) => i.id))}
                    style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                  />
                </th>
                <th>الكود</th>
                <th>نوع النموذج / عنوان الرسالة</th>
                <th>اسم المعني / الموظف</th>
                <th>الرقم الإشاري</th>
                <th>التاريخ</th>
                <th>المحرر</th>
                <th className="th-table-actions">الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filteredArchive.length > 0 ? (
                filteredArchive.map((item) => {
                  const displaySubject = getDisplaySubject(item);
                  const showTemplateSubLabel = item.template_name && displaySubject !== item.template_name;
                  return (
                    <tr
                      key={item.id}
                      style={{ backgroundColor: templateSelection.isSelected(item.id) ? '#fef2f2' : undefined }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={templateSelection.isSelected(item.id)}
                          onChange={() => templateSelection.toggleItem(item.id)}
                          aria-label={`تحديد النموذج ${item.code_no || item.id}`}
                          style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                        />
                      </td>
                      <td>
                        <span className="code-pill-blue">{item.code_no}</span>
                      </td>
                      <td style={{ minWidth: '230px', maxWidth: '340px', lineHeight: 1.5 }}>
                        <div style={{ fontWeight: 800, color: '#0a192f', fontSize: '13px' }}>
                          {displaySubject}
                        </div>
                        {showTemplateSubLabel && (
                          <div style={{ fontSize: '11.5px', color: '#475569', fontWeight: 700, marginTop: '3px' }}>
                            {item.template_name}
                          </div>
                        )}
                      </td>
                      <td style={{ fontWeight: 700, color: '#1e3a8a' }}>
                        {item.employee_name || '—'}
                      </td>
                      <td>
                        <span className="ref-pill-slate">{item.reference || '—'}</span>
                      </td>
                      <td>{item.date}</td>
                      <td>{item.editor || actorName}</td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div className="table-actions-group">
                          <button
                            type="button"
                            className="btn-action-preview"
                            onClick={() => {
                              setActiveDocument(item);
                              setEditorViewMode('split');
                              setShowDocModal(true);
                            }}
                            title="معاينة وتحرير في الشاشة المزدوجة"
                          >
                            <Eye size={13} />
                            <span>معاينة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-print"
                            onClick={() => handleDirectPrintFromArchive(item)}
                            title="طباعة الوثيقة A4 فوراً"
                          >
                            <Printer size={13} />
                            <span>طباعة</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-delete"
                            onClick={() => handleDeleteTemplate(item.id, item.employee_name || displaySubject)}
                            title="حذف المستند من السجل"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                    لا توجد نماذج أو عناوين رسائل مطابقة لبحثك حالياً.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL: FULL RICH TEXT EDITOR & CUSTOMIZABLE FORM + LIVE A4 PREVIEW         */}
      {/* ========================================================================= */}
      {showDocModal && activeDocument && (
        <div className="moi-modal-overlay" onClick={() => setShowDocModal(false)}>
          <div
            className={`moi-modal-box letter-modal-box ${editorViewMode === 'split' ? 'split-wide-modal' : ''}`}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: editorViewMode === 'split' ? '96vw' : '900px', width: '96vw' }}
          >
            {/* Modal Top Header Bar with Mode Switchers and Actions */}
            <div className="moi-modal-header letter-modal-topbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={20} color="#1e3a8a" />
                <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#0f172a' }}>
                  {activeDocument.template_name || 'نموذج رسمي'}
                </h3>
                <span className="code-pill-blue" style={{ fontSize: '12px' }}>
                  {activeDocument.code_no}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {/* 1. Mode Switcher (Split vs Editor vs Preview) */}
                <div className="letter-view-mode-pill-group">
                  <button
                    type="button"
                    className={`btn-mode-toggle ${editorViewMode === 'split' ? 'active' : ''}`}
                    onClick={() => setEditorViewMode('split')}
                    title="العرض المزدوج: محرر ونموذج كامل + معاينة حية في نفس الوقت"
                  >
                    <Columns size={14} />
                    <span>العرض المزدوج</span>
                  </button>

                  <button
                    type="button"
                    className={`btn-mode-toggle ${editorViewMode === 'editor' ? 'active' : ''}`}
                    onClick={() => setEditorViewMode('editor')}
                    title="المحرر ونموذج التعديل الشامل فقط"
                  >
                    <Edit size={14} />
                    <span>محرر البيانات</span>
                  </button>

                  <button
                    type="button"
                    className={`btn-mode-toggle ${editorViewMode === 'preview' ? 'active' : ''}`}
                    onClick={() => setEditorViewMode('preview')}
                    title="معاينة الوثيقة الرسمية A4 فقط"
                  >
                    <Eye size={14} />
                    <span>ورقة A4 للطباعة</span>
                  </button>
                </div>

                {/* 2. Save Changes in Archive Button */}
                <button
                  type="button"
                  className="btn-modal-action btn-modal-save"
                  onClick={handleSaveDocEdits}
                  title="حفظ كافة التعديلات في سجل الأرشيف"
                >
                  <Save size={15} />
                  <span>حفظ التعديلات</span>
                </button>

                {/* 3. Direct Browser A4 Print */}
                <button
                  type="button"
                  className="btn-modal-action btn-modal-print"
                  onClick={handlePrintDocument}
                  title="طباعة الوثيقة الرسمية فوراً بحجم A4"
                >
                  <Printer size={15} />
                  <span>طباعة فورية (A4)</span>
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  className="btn-modal-close"
                  onClick={() => setShowDocModal(false)}
                  title="إغلاق النافذة"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body Container */}
            <div className={`letter-modal-body-wrapper ${editorViewMode}`}>
              {/* PANEL 1: FULL RICH EDITOR & COMPLETE FORM CONTROLS */}
              {(editorViewMode === 'split' || editorViewMode === 'editor') && (
                <div className="full-document-editor-panel">
                  {/* Editor Sub-Tabs */}
                  <div className="editor-subtabs-bar">
                    <button
                      type="button"
                      className={`subtab-btn ${activeEditorTab === 'body' ? 'active' : ''}`}
                      onClick={() => setActiveEditorTab('body')}
                    >
                      <Type size={15} />
                      <span>1. صلب المستند ومحرر النصوص</span>
                    </button>

                    <button
                      type="button"
                      className={`subtab-btn ${activeEditorTab === 'meta' ? 'active' : ''}`}
                      onClick={() => setActiveEditorTab('meta')}
                    >
                      <Building2 size={15} />
                      <span>2. الترويسة والأرقام الإشارية</span>
                    </button>

                    <button
                      type="button"
                      className={`subtab-btn ${activeEditorTab === 'signature_cc' ? 'active' : ''}`}
                      onClick={() => setActiveEditorTab('signature_cc')}
                    >
                      <Shield size={15} />
                      <span>3. التوقيع والختم والتوزيع</span>
                    </button>
                  </div>

                  {/* SUBTAB 1: RICH TEXT BODY EDITOR */}
                  {activeEditorTab === 'body' && (
                    <div className="editor-tab-pane">
                      {/* Formatting Toolbar */}
                      <div className="rich-editor-toolbar">
                        <div className="toolbar-group">
                          <button
                            type="button"
                            className={`btn-format ${activeDocument.font_weight === 'bold' ? 'active' : ''}`}
                            onClick={() =>
                              setActiveDocument({
                                ...activeDocument,
                                font_weight: activeDocument.font_weight === 'bold' ? 'normal' : 'bold'
                              })
                            }
                            title="خط عريض غامق (Bold)"
                          >
                            <Bold size={15} />
                          </button>

                          <button
                            type="button"
                            className={`btn-format ${activeDocument.font_style === 'italic' ? 'active' : ''}`}
                            onClick={() =>
                              setActiveDocument({
                                ...activeDocument,
                                font_style: activeDocument.font_style === 'italic' ? 'normal' : 'italic'
                              })
                            }
                            title="خط مائل (Italic)"
                          >
                            <Italic size={15} />
                          </button>

                          <button
                            type="button"
                            className={`btn-format ${activeDocument.text_decoration === 'underline' ? 'active' : ''}`}
                            onClick={() =>
                              setActiveDocument({
                                ...activeDocument,
                                text_decoration: activeDocument.text_decoration === 'underline' ? 'none' : 'underline'
                              })
                            }
                            title="تسطير تحته خط (Underline)"
                          >
                            <Underline size={15} />
                          </button>

                          <button
                            type="button"
                            className={`btn-format ${activeDocument.text_align === 'right' ? 'active' : ''}`}
                            onClick={() => setActiveDocument({ ...activeDocument, text_align: 'right' })}
                            title="محاذاة لليمين"
                          >
                            <AlignRight size={15} />
                          </button>

                          <button
                            type="button"
                            className={`btn-format ${activeDocument.text_align === 'center' ? 'active' : ''}`}
                            onClick={() => setActiveDocument({ ...activeDocument, text_align: 'center' })}
                            title="محاذاة في الوسط"
                          >
                            <AlignCenter size={15} />
                          </button>

                          <button
                            type="button"
                            className={`btn-format ${activeDocument.text_align === 'justify' ? 'active' : ''}`}
                            onClick={() => setActiveDocument({ ...activeDocument, text_align: 'justify' })}
                            title="ضبط الكشيدة (Justify)"
                          >
                            <AlignJustify size={15} />
                          </button>
                        </div>

                        <div className="toolbar-group">
                          <div className="toolbar-group">
                            <label className="toolbar-lbl">نوع الخط:</label>
                            <select
                              className="toolbar-select font-family-select"
                              value={activeDocument.font_family || "'Cairo', sans-serif"}
                              onChange={(e) => setActiveDocument({ ...activeDocument, font_family: e.target.value })}
                              style={{ minWidth: '170px', fontWeight: 'bold' }}
                            >
                              {OFFICIAL_EDITOR_FONTS.map((f) => (
                                <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <label className="toolbar-lbl">حجم الخط:</label>
                          <select
                            className="toolbar-select"
                            value={activeDocument.font_size || '16.5px'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, font_size: e.target.value })}
                          >
                            <option value="14px">14px (صغير)</option>
                            <option value="16.5px">16.5px (قياسي رسمي)</option>
                            <option value="18px">18px (متوسط)</option>
                            <option value="20px">20px (كبير)</option>
                            <option value="22px">22px (عريض جداً)</option>
                          </select>
                        </div>

                        <div className="toolbar-group">
                          <label className="toolbar-lbl">تباعد الأسطر:</label>
                          <select
                            className="toolbar-select"
                            value={activeDocument.line_height || '2'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, line_height: e.target.value })}
                          >
                            <option value="1.6">1.6 (متقارب)</option>
                            <option value="1.8">1.8 (متوسط)</option>
                            <option value="2">2.0 (رسمي معتمد)</option>
                            <option value="2.3">2.3 (متباعد وواضح)</option>
                          </select>
                        </div>

                        <div className="toolbar-group">
                          <label className="toolbar-lbl">اللون:</label>
                          <select
                            className="toolbar-select"
                            value={activeDocument.text_color || '#000000'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, text_color: e.target.value })}
                          >
                            <option value="#000000">أسود رسمي</option>
                            <option value="#1e3a8a">أزرق كحلي</option>
                            <option value="#334155">رمادي داكن</option>
                            <option value="#991b1b">عنابي ملكي</option>
                          </select>
                        </div>
                      </div>

                      {/* Quick Variable Insertion Chips */}
                      <div className="variables-quick-chips">
                        <span className="chips-title">إدراج بيانات الموظف بنقرة:</span>
                        <button
                          type="button"
                          className="quick-chip-btn"
                          onClick={() => insertVariableIntoBody(activeDocument.employee_name)}
                        >
                          👤 {activeDocument.employee_name}
                        </button>

                        <button
                          type="button"
                          className="quick-chip-btn"
                          onClick={() => insertVariableIntoBody(`الرقم المالي: (${activeDocument.employee_job_no})`)}
                        >
                          🔢 الرقم المالي ({activeDocument.employee_job_no})
                        </button>

                        <button
                          type="button"
                          className="quick-chip-btn"
                          onClick={() => insertVariableIntoBody(`الرقم الوطني: (${activeDocument.employee_national_id})`)}
                        >
                          🆔 الرقم الوطني
                        </button>

                        <button
                          type="button"
                          className="quick-chip-btn"
                          onClick={() => insertVariableIntoBody(activeDocument.date)}
                        >
                          📅 تاريخ اليوم ({activeDocument.date})
                        </button>

                        <button
                          type="button"
                          className="quick-chip-btn"
                          onClick={() => insertVariableIntoBody(activeDocument.employee_dept || 'الشؤون الإدارية والمالية')}
                        >
                          🏢 الإدارة / التبعية
                        </button>
                      </div>

                      {/* Main Rich Body & Visual Tables Editor */}
                      <RichBodyWithTablesEditor
                        value={activeDocument.body_text || ''}
                        onChange={(nextBody) => setActiveDocument({ ...activeDocument, body_text: nextBody })}
                        label="متن وصياغة نص الكتاب / النموذج (مع دعم الجداول المدمجة):"
                        placeholder="اكتب أو عدّل نص المستند وصياغته بحرية كاملة، أو أدرج جدولاً رسمياً من شريط الأدوات أعلاه..."
                        textareaStyle={{
                          fontFamily: activeDocument.font_family || "'Cairo', sans-serif",
                          fontSize: activeDocument.font_size || '16.5px',
                          lineHeight: activeDocument.line_height || '2',
                          textAlign: activeDocument.text_align || 'right',
                          fontWeight: activeDocument.font_weight || 'normal',
                          fontStyle: activeDocument.font_style || 'normal',
                          textDecoration: activeDocument.text_decoration || 'none',
                          color: activeDocument.text_color || '#000000'
                        }}
                      />

                      {/* Quick Official Phrases Accordion */}
                      <div className="quick-phrases-bar">
                        <span className="chips-title">عبارات وصيغ قانونية جاهزة:</span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          <button
                            type="button"
                            className="phrase-chip"
                            onClick={() => insertPhraseIntoBody('تفيد مديرية أمن أوباري بأن المذكور أعلاه لا يزال مستمراً في أداء مهامه الوظيفية والنظامية على رأس العمل حتى تاريخه.')}
                          >
                            + استمرار بالعمل
                          </button>
                          <button
                            type="button"
                            className="phrase-chip"
                            onClick={() => insertPhraseIntoBody('نحيل إليكم هذا الكتاب للتفضل بالعلم واتخاذ ما يلزم من إجراءات وفق ما تقتضيه المصلحة الأمنية العامة المنظمة لمديرية أمن أوباري.')}
                          >
                            + إحالة للعلم والاختصاص
                          </button>
                          <button
                            type="button"
                            className="phrase-chip"
                            onClick={() => insertPhraseIntoBody('تشهد المديرية بأن المعني قد أتم إخلاء طرفه بالكامل من كافة العهد والمسؤوليات وليس بذمته أي التزامات وظيفية.')}
                          >
                            + إخلاء طرف
                          </button>
                          <button
                            type="button"
                            className="phrase-chip"
                            onClick={() => insertPhraseIntoBody('بناءً على مقتضيات المصلحة العامة وحسن سير العمل بمديرية أمن أوباري، يُكلف المعني بالمهام الموكلة إليه اعتباراً من تاريخه.')}
                          >
                            + تكليف ومأمورية
                          </button>
                        </div>
                      </div>

                      {/* Formal Greeting Editing */}
                      <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div>
                          <label className="editor-control-lbl">عبارة التحية الافتتاحية 1:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.greeting_1 !== undefined ? activeDocument.greeting_1 : 'بعد التحيـــــة والســــلام ،،،'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, greeting_1: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="editor-control-lbl">دعاء الختام الرسمي:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.prayer_line !== undefined ? activeDocument.prayer_line : 'وفقكم الله لما فيه خدمة الوطن والمواطن، والسلام عليكم ورحمة الله وبركاتــــه'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, prayer_line: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SUBTAB 2: HEADER & META DATA */}
                  {activeEditorTab === 'meta' && (
                    <div className="editor-tab-pane">
                      <div className="grid-2-controls">
                        <div>
                          <label className="editor-control-lbl">عنوان الوزارة (عربي):</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.header_moi_ar || 'وزارة الداخليـــــــــــــــــــة'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, header_moi_ar: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">عنوان المديرية (عربي):</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.header_dir_ar || 'مديرية أمن أوبـــــــــــــــــاري'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, header_dir_ar: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="grid-2-controls" style={{ marginTop: '12px' }}>
                        <div>
                          <label className="editor-control-lbl">Ministry Header (EN):</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.header_moi_en || 'Ministry of Interior'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, header_moi_en: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">Directorate Header (EN):</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.header_dir_en || 'Ubari Security Directorate'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, header_dir_en: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="grid-4-controls" style={{ marginTop: '14px' }}>
                        <div>
                          <label className="editor-control-lbl">الرقم الإشاري:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            dir="ltr"
                            value={activeDocument.reference || '14/2026'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, reference: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">رقم القيـد:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.record_number || '14'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, record_number: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">الموافق (التاريخ):</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            dir="ltr"
                            value={activeDocument.date}
                            onChange={(e) => setActiveDocument({ ...activeDocument, date: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">كود الوثيقة (Code No):</label>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <input
                              type="text"
                              className="editor-text-input"
                              dir="ltr"
                              value={activeDocument.code_no || ''}
                              onChange={(e) => setActiveDocument({ ...activeDocument, code_no: e.target.value })}
                            />
                            <button
                              type="button"
                              className="btn-refresh-code-sm"
                              onClick={() => {
                                const fresh = getNextReportCode();
                                setActiveDocument({ ...activeDocument, code_no: fresh });
                              }}
                              title="توليد وتحديث كود تقرير جديد تلقائياً"
                            >
                              <RefreshCw size={13} />
                              <span>تحديث</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div style={{ marginTop: '14px' }}>
                        <label className="editor-control-lbl">المخاطب الرئيسي (إلى السيد / ...):</label>
                        <input
                          type="text"
                          className="editor-text-input"
                          value={activeDocument.recipient || ''}
                          onChange={(e) => setActiveDocument({ ...activeDocument, recipient: e.target.value })}
                          placeholder="مثال: إلى السيد / مدير إدارة الشؤون الإدارية والمالية المحترم"
                        />
                      </div>

                      <div style={{ marginTop: '14px' }}>
                        <label className="editor-control-lbl">بخصوص (موضوع الكتاب):</label>
                        <input
                          type="text"
                          className="editor-text-input"
                          value={activeDocument.subject || ''}
                          onChange={(e) => setActiveDocument({ ...activeDocument, subject: e.target.value })}
                          placeholder="موضوع النموذج..."
                        />
                      </div>

                      <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input
                          type="checkbox"
                          id="toggle-qr"
                          checked={activeDocument.show_qr !== false}
                          onChange={(e) => setActiveDocument({ ...activeDocument, show_qr: e.target.checked })}
                        />
                        <label htmlFor="toggle-qr" style={{ fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>
                          تفعيل وإظهار رمز الاستجابة السريعة (QR Code) الأمني للتحقق الرقمي
                        </label>
                      </div>
                    </div>
                  )}

                  {/* SUBTAB 3: SIGNATURE, STAMP, CC LIST & FOOTER */}
                  {activeEditorTab === 'signature_cc' && (
                    <div className="editor-tab-pane">
                      <div className="grid-2-controls">
                        <div>
                          <label className="editor-control-lbl">اسم الضابط الموقع المعتمد:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.signer_name || 'لواء / موسى سعد محمد'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, signer_name: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">الرتبة والصفة القيادية:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.signer_title || 'مدير مديرية أمن أوباري'}
                            onChange={(e) => setActiveDocument({ ...activeDocument, signer_title: e.target.value })}
                          />
                        </div>
                      </div>

                      {/* Official Stamp Configuration */}
                      <div className="stamp-config-box" style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0', marginTop: '16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                          <span style={{ fontWeight: 800, fontSize: '13px', color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Stamp size={16} />
                            <span>إعدادات موضع التوقيع والختم الدائري الرسمي</span>
                          </span>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(activeDocument.show_stamp)}
                              onChange={(e) => setActiveDocument({ ...activeDocument, show_stamp: e.target.checked })}
                            />
                            <span>إظهار الختم</span>
                          </label>
                        </div>

                        {/* Controls for Position on page & Stamp layout */}
                        <div className="grid-3-controls" style={{ marginBottom: '12px' }}>
                          <div>
                            <label className="editor-control-lbl">موضع التوقيع والختم في الصفحة:</label>
                            <select
                              className="editor-text-input"
                              value={activeDocument.sig_position || 'left'}
                              onChange={(e) => setActiveDocument({ ...activeDocument, sig_position: e.target.value })}
                            >
                              <option value="left">👈 أقصى اليسار (الوضع الرسمي المعتمد)</option>
                              <option value="center">وسط الصفحة</option>
                              <option value="right">👉 أقصى اليمين</option>
                            </select>
                          </div>

                          <div>
                            <label className="editor-control-lbl">تموضع الختم مع الاسم:</label>
                            <select
                              className="editor-text-input"
                              value={activeDocument.stamp_layout || 'stacked'}
                              onChange={(e) => setActiveDocument({ ...activeDocument, stamp_layout: e.target.value })}
                            >
                              <option value="stacked">تحت الاسم والصفة مباشرة (على اليسار)</option>
                              <option value="side">بجانب الاسم (إلى يسار التوقيع)</option>
                            </select>
                          </div>

                          <div>
                            <label className="editor-control-lbl">لون حبر الختم:</label>
                            <select
                              className="editor-text-input"
                              value={activeDocument.stamp_color || '#1e3a8a'}
                              onChange={(e) => setActiveDocument({ ...activeDocument, stamp_color: e.target.value })}
                            >
                              <option value="#1e3a8a">أزرق كحلي أمني معتمد</option>
                              <option value="#1d4ed8">أزرق ملكي واضح</option>
                              <option value="#0f172a">أسود كلاسيكي رسمي</option>
                            </select>
                          </div>
                        </div>

                        {activeDocument.show_stamp !== false && (
                          <div className="grid-3-controls">
                            <div>
                              <label className="editor-control-lbl">سطر الختم 1:</label>
                              <input
                                type="text"
                                className="editor-text-input"
                                value={activeDocument.stamp_text_1 || 'وزارة الداخلية'}
                                onChange={(e) => setActiveDocument({ ...activeDocument, stamp_text_1: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="editor-control-lbl">سطر الختم 2:</label>
                              <input
                                type="text"
                                className="editor-text-input"
                                value={activeDocument.stamp_text_2 || 'مديرية أمن أوباري'}
                                onChange={(e) => setActiveDocument({ ...activeDocument, stamp_text_2: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="editor-control-lbl">سطر الختم 3:</label>
                              <input
                                type="text"
                                className="editor-text-input"
                                value={activeDocument.stamp_text_3 || '* مكتب المدير *'}
                                onChange={(e) => setActiveDocument({ ...activeDocument, stamp_text_3: e.target.value })}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* CC Distribution List (صورة منه إلى) */}
                      <div className="cc-manager-box" style={{ marginTop: '16px' }}>
                        <label style={{ fontWeight: 800, fontSize: '13px', color: '#0f172a', display: 'block', marginBottom: '8px' }}>
                          جهات التوزيع (صورة منه إلى :-):
                        </label>

                        <div className="cc-items-editable-list">
                          {(activeDocument.cc_list || []).map((cc, idx) => (
                            <div key={idx} className="cc-editable-row">
                              <span className="cc-bullet-index">-</span>
                              <input
                                type="text"
                                className="editor-text-input cc-input"
                                value={cc}
                                onChange={(e) => {
                                  const updated = [...activeDocument.cc_list];
                                  updated[idx] = e.target.value;
                                  setActiveDocument({ ...activeDocument, cc_list: updated });
                                }}
                              />
                              <button
                                type="button"
                                className="btn-remove-cc"
                                onClick={() => handleRemoveCcItem(idx)}
                                title="حذف هذا البند"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="add-cc-input-row" style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                          <input
                            type="text"
                            className="editor-text-input"
                            placeholder="اكتب جهة جديدة لإضافتها إلى التوزيع..."
                            value={newCcEntity}
                            onChange={(e) => setNewCcEntity(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddCcItem();
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="btn-add-cc"
                            onClick={handleAddCcItem}
                            style={{
                              padding: '8px 16px',
                              background: '#1e3a8a',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            + إضافة للتوزيع
                          </button>
                        </div>
                      </div>

                      {/* Footer Details */}
                      <div className="grid-4-controls" style={{ marginTop: '18px' }}>
                        <div>
                          <label className="editor-control-lbl">المحرر:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.editor || actorName}
                            onChange={(e) => setActiveDocument({ ...activeDocument, editor: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">الطباعة:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            value={activeDocument.printer || actorName}
                            onChange={(e) => setActiveDocument({ ...activeDocument, printer: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">Phone:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            dir="ltr"
                            value={resolveOfficialPhone(activeDocument.phone)}
                            onChange={(e) => setActiveDocument({ ...activeDocument, phone: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="editor-control-lbl">Email:</label>
                          <input
                            type="text"
                            className="editor-text-input"
                            dir="ltr"
                            value={resolveOfficialEmail(activeDocument.email)}
                            onChange={(e) => setActiveDocument({ ...activeDocument, email: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* PANEL 2: LIVE A4 PRINTABLE DOCUMENT SHEET */}
              {/* PANEL 2: LIVE A4 PRINTABLE DOCUMENT SHEET (Always in DOM for print) */}
              <div className={`letter-modal-preview-pane ${editorViewMode === 'preview' ? 'full-preview' : ''} ${editorViewMode === 'editor' ? 'hide-on-screen-only' : ''}`}>
                <OfficialTemplateA4Sheet doc={activeDocument} qrUrl={qrCodeDataUrl} fallbackActor={actorName} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// SUB-COMPONENT: OFFICIAL A4 TEMPLATE DOCUMENT SHEET (Print-ready)
// =========================================================================
function OfficialTemplateA4Sheet({ doc, qrUrl, fallbackActor = 'غير محدد' }) {
  if (!doc) return null;

  const cleanArHeader = (text, fallback) =>
    (text ? String(text).replace(/\u0640+/g, '') : fallback);

  const sigPos = doc.sig_position || 'left';
  const sigJustify = sigPos === 'center' ? 'center' : (sigPos === 'right' ? 'flex-start' : 'flex-end');
  const sigMargin = sigPos === 'center' ? '0 auto' : (sigPos === 'right' ? '0 auto 0 16px' : '0 auto 0 16px');
  const hasCc = Array.isArray(doc.cc_list) && doc.cc_list.length > 0;

  return (
    <div className="official-a4-letter-sheet" id="official-template-to-print" style={{ width: '100%', maxWidth: '180mm', minHeight: '262mm', padding: '4mm 6mm', boxSizing: 'border-box', background: '#ffffff', color: '#000000', display: 'flex', flexDirection: 'column', direction: 'rtl', margin: '0 auto', fontFamily: "'Cairo', sans-serif" }}>
      <OfficialLetterHeader
        headerMoiAr={cleanArHeader(doc.header_moi_ar, 'وزارة الداخلية')}
        headerMoiEn={doc.header_moi_en || 'Ministry of Interior'}
        headerDirAr={cleanArHeader(doc.header_dir_ar, 'مديرية أمن أوباري')}
        headerDirEn={doc.header_dir_en || 'Ubari security Directorate'}
        subject={doc.subject}
        reference={doc.reference || '14/2026'}
        recordNumber={doc.record_number || '14'}
        date={doc.date}
        qrUrl={qrUrl}
        showEmblem={doc.show_header_emblem !== false}
        showQr={doc.show_qr !== false}
      />

      {/* Recipient Headline */}
      <div className="a4-recipient-headline">
        <h3>{doc.recipient}</h3>
      </div>

      {/* Formal Greetings */}
      {doc.greeting_1 && (
        <div className="a4-greetings-section">
          <p className="greeting-line-1">{doc.greeting_1}</p>
        </div>
      )}

      {/* Document Body Content */}
      <div className="a4-body-content">
        <LetterBodyRenderer
          bodyText={doc.body_text}
          className="body-main-clause"
          style={{
            fontFamily: doc.font_family || "'Cairo', sans-serif",
            fontSize: doc.font_size || '16.5px',
            lineHeight: doc.line_height || '2',
            textAlign: doc.text_align || 'right',
            fontWeight: doc.font_weight || 'normal',
            fontStyle: doc.font_style || 'normal',
            textDecoration: doc.text_decoration || 'none',
            color: doc.text_color || '#000000'
          }}
        />
        {doc.prayer_line && (
          <p className="body-prayer-line">
            {doc.prayer_line}
          </p>
        )}
      </div>

      {/* Signature Block (Shown ONLY for free_letter / المراسلة الحرة) */}
      {(doc.template_type_id === 'free_letter' || doc.template_type === 'free_letter' || doc.type === 'free_letter' || doc.id === 'free_letter') && (
        <div className={`a4-signature-block pos-${sigPos}`} style={{ display: 'flex', flexDirection: 'row', justifyContent: sigJustify, width: '100%', marginTop: '22px', marginBottom: '16px', boxSizing: 'border-box' }}>
          <div
            className={`sig-inner ${doc.stamp_layout === 'side' ? 'layout-side' : 'layout-stacked'}`}
            style={{
              textAlign: 'center',
              minWidth: '220px',
              maxWidth: '340px',
              margin: sigPos === 'right' ? '0 16px 0 auto' : sigMargin,
              display: 'flex',
              flexDirection: doc.stamp_layout === 'side' ? 'row' : 'column',
              alignItems: 'center',
              gap: doc.stamp_layout === 'side' ? '16px' : '6px'
            }}
          >
            <div className="sig-text-side">
              <h4 className="sig-officer-name" style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 2px 0', color: '#000000', whiteSpace: 'nowrap' }}>{doc.signer_name || 'لواء / موسى سعد محمد البدين'}</h4>
              <h5 className="sig-officer-rank" style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 5px 0', color: '#000000', whiteSpace: 'nowrap' }}>{doc.signer_title || 'مدير مديرية أمن أوباري'}</h5>
            </div>
            {doc.show_stamp !== false && (
              <div className="sig-stamp-side">
                <div className="official-stamp-seal-circle" style={{ width: '76px', height: '76px', border: '1.5px dashed #1e3a8a', borderRadius: '50%', margin: '2px auto 0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0, textAlign: 'center' }}>
                  <div className="stamp-top-arc" style={{ fontSize: '8.5px', fontWeight: 800, color: '#1e3a8a' }}>{doc.stamp_text_1 || 'وزارة الداخلية'}</div>
                  <div className="stamp-center-title" style={{ fontSize: '8.5px', fontWeight: 800, color: '#1e3a8a' }}>{doc.stamp_text_2 || 'مديرية أمن أوباري'}</div>
                  <div className="stamp-sub-title" style={{ fontSize: '7.5px', fontWeight: 800, color: '#b91c1c' }}>{doc.stamp_text_3 || '* مكتب المدير *'}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CC Distribution List (Two Columns) */}
      {hasCc && (
        <div className="a4-cc-distribution-block" style={{ marginTop: 'auto', marginBottom: '8px', borderRight: '3px solid #d4af37', paddingRight: '10px' }}>
          <div className="cc-header" style={{ fontSize: '12px', fontWeight: 800, color: '#000000', marginBottom: '3px', textDecoration: 'underline' }}>صورة منه إلى :-</div>
          <div className="cc-grid-2cols" style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
            <ul className="cc-col" style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '11px', color: '#334155' }}>
              {doc.cc_list.slice(0, Math.ceil(doc.cc_list.length / 2)).map((item, i) => (
                <li key={i} style={{ marginBottom: '2px' }}>- {item}</li>
              ))}
            </ul>
            <ul className="cc-col" style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '11px', color: '#334155' }}>
              {doc.cc_list.slice(Math.ceil(doc.cc_list.length / 2)).map((item, i) => (
                <li key={i} style={{ marginBottom: '2px' }}>- {item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Bottom Footer Line & Details */}
      <footer className="a4-letter-footer" style={{ marginTop: hasCc ? '6px' : 'auto', width: '100%', fontSize: '11px' }}>
        <div className="footer-solid-divider" style={{ height: '1px', background: '#cbd5e1', marginBottom: '5px' }} />
        <div className="footer-details-row" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', color: '#64748b' }}>
          <div className="footer-cell editor-cell">
            <span>المحرر: {doc.editor || fallbackActor}</span>
          </div>
          <div className="footer-cell print-cell">
            <span style={{ marginLeft: '4px' }}>🖨️</span>
            <span>الطباعة: {doc.printer || fallbackActor}</span>
          </div>
          <div className="footer-cell phone-cell">
            <span>Phone: <span dir="ltr">{resolveOfficialPhone(doc.phone)}</span></span>
          </div>
          <div className="footer-cell email-cell">
            <span>Email: <span dir="ltr">{resolveOfficialEmail(doc.email)}</span></span>
          </div>
        </div>
      </footer>
    </div>
  );
}
