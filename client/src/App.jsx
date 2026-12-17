import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { normalizeArabicText } from './utils/arabicUtils.js';
import {
  apiFetch,
  ensureLiveServerUrl,
  executeApiMutation,
  FORCE_DELETED_IDS_KEY,
  getAuthToken,
  getOfflineDeletedForceIds,
  getServerBaseUrl,
  isStaticPagesHost,
  isUnlinkedStaticHost,
  promptConfigureServerUrl,
  resolveApiUrl,
  saveLightForceMembersCache,
  sha256Hex
} from './utils/apiClient.js';
import { useBulkSelection, executeBulkDelete, BulkSelectionBar } from './components/BulkSelectionBar.jsx';
import {
  LayoutDashboard,
  Radio,
  Users,
  Clock,
  Plane,
  CreditCard,
  Car,
  Wrench,
  Fuel,
  Package,
  ClipboardList,
  FileCheck,
  Lock,
  Scale,
  Scroll,
  Mail,
  Send,
  Archive,
  BarChart3,
  Award,
  UserCheck,
  Settings,
  History,
  Search,
  Plus,
  Printer,
  Download,
  Filter,
  CheckCircle2,
  AlertCircle,
  Building2,
  Shield,
  LogOut,
  Menu,
  X,
  Eye,
  EyeOff,
  Calendar,
  Save,
  Trash2,
  Database,
  Edit,
  FileSpreadsheet,
  UploadCloud,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Camera,
  UserPlus,
  Key,
  ShieldCheck,
  User,
  Share2,
  Crosshair,
  Stethoscope,
  HardDrive
} from 'lucide-react';

import SidebarNav from './components/SidebarNav';
import GlobalToast from './components/GlobalToast';
import DirectorNotificationsBell from './components/DirectorNotificationsBell';
import { isSecurityDirector, isSystemEngineer, isReadOnlyDirector } from './utils/directorAccess';
import { recordLocalAuditEvent } from './utils/clientAudit';
import {
  cacheOfficerPhoto,
  clearCachedOfficerPhoto,
  getCachedOfficerPhotoVersion,
  isOfficerPhotoCacheStale
} from './utils/forcePhotoHelper';

const handleLogoImgError = (e) => {
  const img = e.currentTarget;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  import('./utils/logoBase64.js')
    .then((m) => {
      if (m?.MOI_LOGO_BASE64) img.src = m.MOI_LOGO_BASE64;
    })
    .catch(() => { });
};

let fallbackForcePromise = null;
async function loadFallbackForceData() {
  if (!fallbackForcePromise) {
    fallbackForcePromise = import('./data/force_data.json')
      .then((mod) => (Array.isArray(mod?.default) ? mod.default : []))
      .catch(() => []);
  }
  return fallbackForcePromise;
}

function applySelfUpdatesRegistry(list) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const deletedIds = getOfflineDeletedForceIds();
  const filteredList = deletedIds.size > 0
    ? list.filter((m) => m && !deletedIds.has(String(m.id)))
    : list;
  try {
    const registryRaw = localStorage.getItem('ubari_self_updates_registry');
    if (!registryRaw) return filteredList;
    const registry = JSON.parse(registryRaw);
    if (!registry || typeof registry !== 'object') return filteredList;
    return filteredList.map(m => {
      const mNat = m.national_id ? String(m.national_id).replace(/\D/g, '') : '';
      const mFin = m.financial_number ? String(m.financial_number).replace(/\D/g, '') : '';
      const mJob = m.job_number ? String(m.job_number).replace(/\D/g, '') : '';
      const updateEntry =
        registry[String(m.id)] ||
        (mNat && registry[mNat]) ||
        (mFin && registry[mFin]) ||
        (mJob && registry[mJob]);
      if (updateEntry && updateEntry.updates) {
        if (updateEntry.updates.photo) {
          try { localStorage.setItem(`ubari_officer_photo_${m.id}`, updateEntry.updates.photo); } catch (_) { }
        }
        return {
          ...m,
          ...updateEntry.updates,
          has_photo: updateEntry.updates.photo ? 1 : (updateEntry.updates.photo === '' ? 0 : m.has_photo),
          self_updated: true,
          self_updated_at: updateEntry.updated_at
        };
      }
      return m;
    });
  } catch (_) {
    return list;
  }
}

function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (/Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(msg)) {
        try {
          const lastReload = Number(sessionStorage.getItem('moi_chunk_reload_at') || '0');
          if (Date.now() - lastReload > 10000) {
            sessionStorage.setItem('moi_chunk_reload_at', String(Date.now()));
            window.location.reload();
            return new Promise(() => {});
          }
        } catch (_) {}
      }
      throw err;
    }
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const lastReload = Number(sessionStorage.getItem('moi_chunk_reload_at') || '0');
      if (Date.now() - lastReload > 10000) {
        event.preventDefault();
        sessionStorage.setItem('moi_chunk_reload_at', String(Date.now()));
        window.location.reload();
      }
    } catch (_) {}
  });
}

const VehiclesSection = lazyWithRetry(() => import('./components/VehiclesSection'));
const FuelSection = lazyWithRetry(() => import('./components/FuelSection'));
const WeaponsSection = lazyWithRetry(() => import('./components/WeaponsSection'));
const ForceSection = lazyWithRetry(() => import('./components/ForceSection'));
const DepartmentsSection = lazyWithRetry(() => import('./components/DepartmentsSection'));
const DashboardSection = lazyWithRetry(() => import('./components/DashboardSection'));
const OfficerCardModal = lazyWithRetry(() => import('./components/OfficerCardModal'));
const LeavesSection = lazyWithRetry(() => import('./components/LeavesSection'));
const PenaltiesSection = lazyWithRetry(() => import('./components/PenaltiesSection'));
const OperationsSection = lazyWithRetry(() => import('./components/OperationsSection'));
const DecisionsSection = lazyWithRetry(() => import('./components/DecisionsSection'));
const ClinicSection = lazyWithRetry(() => import('./components/ClinicSection'));
const MailSection = lazyWithRetry(() => import('./components/MailSection'));
const ReferredMailSection = lazyWithRetry(() => import('./components/ReferredMailSection'));
const TemplatesSection = lazyWithRetry(() => import('./components/TemplatesSection'));
const CommandPaletteModal = lazyWithRetry(() => import('./components/CommandPaletteModal'));
const EmployeeInquiryModal = lazyWithRetry(() => import('./components/EmployeeInquiryModal'));
const MonitoringSection = lazyWithRetry(() => import('./components/MonitoringSection'));
const BackupSection = lazyWithRetry(() => import('./components/BackupSection'));

// Official Sections of Ubari Security Directorate (مديرية أمن أوباري)
export const SECTIONS = [
  { id: 'dashboard', name: 'لوحة التحكم والمتابعة', icon: LayoutDashboard },
  { id: 'operations', name: 'غرفة العمليات', icon: Radio },
  { id: 'decisions', name: 'القرارات والأوامر', icon: Scroll },
  { id: 'force', name: 'القوة العمومية', icon: Users },
  { id: 'departments', name: 'الأقسام والمراكز', icon: Building2 },
  { id: 'vehicles', name: 'الآليات والمركبات', icon: Car },
  { id: 'fuel', name: 'قسم الوقود والمحروقات', icon: Fuel },
  { id: 'weapons', name: 'الأسلحة والذخائر والعهد', icon: Crosshair },
  { id: 'leaves', name: 'سجل الإجازات', icon: Plane },
  { id: 'clinic', name: 'العيادة (ورقة عيادة)', icon: Stethoscope },
  { id: 'penalties', name: 'الانضباط والعقوبات', icon: Scale },
  { id: 'mail', name: 'البريد والمراسلات', icon: Mail },
  { id: 'referred', name: 'البريد المحال (تأشيرات)', icon: Share2 },
  { id: 'letters', name: 'النماذج والرسائل', icon: Send },
  { id: 'monitoring', name: 'مراقبة المنظومة (مهندس المنظومة)', icon: ShieldCheck, engineerOnly: true },
  { id: 'backup', name: 'النسخ الاحتياطي والاستعادة', icon: HardDrive, engineerOnly: true },
  { id: 'user_management', name: 'المستخدمين والصلاحيات', icon: UserCheck }
];

const ADMIN_ALL_SECTIONS = SECTIONS.filter((s) => !s.engineerOnly).map((s) => s.id);

const DEFAULT_SYSTEM_USERS = [
  {
    id: 1,
    username: 'admin',
    email: 'admin@moi.gov.ly',
    full_name: 'عبد الصمد موسي محمد الشيخ الانصاري',
    badge_number: 'MOI-10492',
    rank_title: 'مشرف المنظومة والإدارة العامة',
    department: 'ديوان مديرية أمن أوباري',
    role: 'super_admin',
    role_label: 'مدير عام المنظومة (صلاحيات سيادية كاملة)',
    allowed_sections: ['all'],
    phone: '',
    status: 'active',
    avatar: '',
    password_sha256: 'ac9689e2272427085e35b9d3e3e8bed88cb3434828b43b86fc0596cad4c6e270',
    last_login: 'الآن (متصل)'
  }
];

const EMPTY_USER_FORM = {
  full_name: '',
  username: '',
  badge_number: '',
  rank_title: 'ملازم شرطة',
  department: 'مديرية أمن أوباري',
  role: 'force_manager',
  role_label: 'مسؤول القوة العمومية والبيانات',
  allowed_sections: ['dashboard', 'force'],
  phone: '',
  email: '',
  password: '',
  status: 'active'
};

const SLIDES = [
  {
    image: './director-ubari.jpg',
    bgPosition: 'center 18%',
    badge: 'كلمة وتوجيه السيد مدير الأمن',
    title: 'لواء / موسى سعد محمد البدين\nمدير أمن أوباري',
    desc: '«وفقكم الله لما فيه الخير للوطن والمواطن» — عملٌ دؤوب وانضباط أمني راسخ لخدمة المواطن وحماية أمن واستقرار المنطقة.'
  },
  {
    image: './slide2.jpg',
    badge: 'السيادة والأمن الوطني',
    title: 'منظومة مركزية متكاملة.\nلحماية الوطن وخدمة المواطن.',
    desc: 'توحيد قواعد البيانات وميكنة الإجراءات بين كافة الإدارات والمديريات لرفع كفاءة العمل الأمني وحفظ النظام العام بأحدث التقنيات الرقمية.'
  },
  {
    image: './slide1.jpg',
    badge: 'إمداد أمني وجاهزية تامة',
    title: 'ربط المنظومة الأمنية بالشبكة.\nسرعة استجابة للحالات الطارئة.',
    desc: 'تيسير عمليات التنسيق وتبادل البلاغات بين غرف العمليات ومراكز الشرطة لضمان وصول الدعم والتعامل الفوري مع أي طارئ.'
  }
];

const LiveTopbarClock = React.memo(function LiveTopbarClock() {
  const [nowStr, setNowStr] = useState(() => ({
    date: new Date().toLocaleDateString('ar-LY', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
    time: new Date().toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' })
  }));

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      const nextTime = d.toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' });
      const nextDate = d.toLocaleDateString('ar-LY', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      setNowStr((prev) => (prev.time === nextTime && prev.date === nextDate ? prev : { date: nextDate, time: nextTime }));
    };
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="topbar-calendar-pill" title="التاريخ والوقت الحالي">
      <Calendar size={15} color="#1e3a8a" />
      <span>{nowStr.date}</span>
      <span className="topbar-calendar-sep">•</span>
      <span className="topbar-calendar-time">{nowStr.time}</span>
    </div>
  );
});

export default function App() {
  const [user, setUser] = useState(() => {
    // Strictly show the official Login Screen upon opening the system
    try {
      const sessionActive = sessionStorage.getItem('moi_session_active');
      if (!sessionActive) {
        localStorage.removeItem('moi_user');
        localStorage.removeItem('moi_token');
        return null;
      }
      const saved = localStorage.getItem('moi_user');
      const generalAvatar = localStorage.getItem('ubari_user_avatar') || '';
      if (saved) {
        let parsed = JSON.parse(saved);
        const isDirSaved = isSecurityDirector(parsed);
        if (isDirSaved) {
          parsed.full_name = parsed.full_name || 'لواء / موسى سعد محمد البدين';
          parsed.rank_title = parsed.rank_title || 'لواء شرطة / مدير أمن أوباري';
          parsed.badge_number = parsed.badge_number || 'MOI-10492';
          const dirCleared = localStorage.getItem('ubari_director_avatar_cleared') === '1';
          if (!parsed.avatar) {
            parsed.avatar = generalAvatar || (dirCleared ? '' : './director-ubari.jpg');
          }
        } else {
          // Strict avatar isolation: Non-director accounts (including admin / AbdulSamad) NEVER inherit the director's photo!
          if (parsed.avatar && (parsed.avatar === './director-ubari.jpg' || (generalAvatar && parsed.avatar === generalAvatar))) {
            parsed.avatar = '';
          }
          const userKey = `ubari_avatar_${parsed.id || parsed.username}`;
          const privateAvatar = localStorage.getItem(userKey);
          if (privateAvatar && privateAvatar !== './director-ubari.jpg') {
            parsed.avatar = privateAvatar;
          }

          const isAbdulSamad =
            parsed.username === 'admin' ||
            Number(parsed.id) === 1 ||
            parsed.username === 'abdulsamad' ||
            parsed.username === 'عبدالصمد' ||
            parsed.badge_number === 'MOI-3043754' ||
            (parsed.full_name && (parsed.full_name.includes('عبدالصمد') || parsed.full_name.includes('عبد الصمد')));

          if (isAbdulSamad && (!parsed.full_name || parsed.full_name.includes('موسى سعد') || parsed.full_name === 'عبدالصمد موسى محمد الشيخ الانصارى')) {
            parsed.full_name = 'عبد الصمد موسي محمد الشيخ الانصاري';
            parsed.rank_title = 'مشرف المنظومة والإدارة العامة';
            parsed.department = 'ديوان مديرية أمن أوباري';
          }

          // Ensure dashboard is always present in allowed sections
          if (!parsed.allowed_sections) {
            parsed.allowed_sections = ['dashboard', 'force'];
          } else if (!parsed.allowed_sections.includes('dashboard')) {
            parsed.allowed_sections = ['dashboard', ...parsed.allowed_sections];
          }

          if (isAbdulSamad) {
            parsed.allowed_sections = ADMIN_ALL_SECTIONS;
          }
        }
        localStorage.setItem('moi_user', JSON.stringify(parsed));
        return parsed;
      }
    } catch (e) {
      return null;
    }
    // Default to NULL so Login Screen ALWAYS appears when opening the system
    return null;
  });
  const [token, setToken] = useState(() => {
    try {
      if (!sessionStorage.getItem('moi_session_active')) return '';
      return localStorage.getItem('moi_token') || '';
    } catch (e) {
      return '';
    }
  });

  // Active Navigation Section - default to 'dashboard'
  const [activeSection, setActiveSection] = useState('dashboard');

  // Form State for Login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Secret Admin Login Toggle via 4 Clicks on Ministry Logo
  const [logoClickCount, setLogoClickCount] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const clickTimerRef = useRef(null);

  const handleLogoClick = useCallback(() => {
    if (showAdminLogin) return;
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
    }
    setLogoClickCount((prev) => {
      const next = prev + 1;
      if (next >= 4) {
        setShowAdminLogin(true);
        return 0;
      }
      clickTimerRef.current = setTimeout(() => {
        setLogoClickCount(0);
      }, 2500);
      return next;
    });
  }, [showAdminLogin]);

  // Mobile Drawer State
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Command Palette & Quick Switcher State (Ctrl + K)
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Global Keyboard Shortcut for Command Palette
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Carousel Slide State
  const [activeSlide, setActiveSlide] = useState(0);

  // Auto-discover latest live central server URL on mount and track live central connection state
  const [serverSyncLive, setServerSyncLive] = useState(true);

  // Global Notification Banner State
  const [notificationMsg, setNotificationMsg] = useState('');
  const lastForceSyncRef = useRef(0);
  const lastForceVersionRef = useRef((() => {
    try { return localStorage.getItem('ubari_force_version') || ''; } catch (_) { return ''; }
  })());
  const forceCountRef = useRef(0);
  const forceMutationEpochRef = useRef(0);

  // General Force: Keep initial login paint instant (0MB synchronous parse); hydrate lazily when authenticated or inquiry opens
  const [forceMembers, setForceMembers] = useState([]);
  const forceHydratedRef = useRef(false);

  // External Edit State for ForceSection
  const [externalEditingMember, setExternalEditingMember] = useState(null);

  // Force Member Detailed Preview Modal State
  const [previewMember, setPreviewMember] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Employee Self-Service Inquiry Portal Modal State
  const [showInquiryModal, setShowInquiryModal] = useState(false);

  // Live Central Force Synchronization Handler across authenticated devices
  const fetchForceFromServer = useCallback(async (silent = true) => {
    if (isUnlinkedStaticHost()) return false;
    const activeToken = getAuthToken();
    if (!activeToken) return false;
    const nowMs = Date.now();
    if (silent && forceCountRef.current > 0 && lastForceSyncRef.current && (nowMs - lastForceSyncRef.current) < 10000) {
      return true;
    }
    lastForceSyncRef.current = nowMs;
    const requestEpoch = forceMutationEpochRef.current;

    try {
      // Support lightweight SQLite endpoint (?lite=1 + version fingerprint for 88-byte 0-lag polls)
      const curVer = (silent && forceCountRef.current > 0 && lastForceVersionRef.current) ? `&version=${encodeURIComponent(lastForceVersionRef.current)}` : '';
      const endpoints = [`api/force?lite=1${curVer}`, `/api/force?lite=1${curVer}`, 'api/get-force.php', '/api/get-force.php'];
      let res = null;
      let matchedEp = '';
      for (const ep of endpoints) {
        try {
          const r = await apiFetch(ep);
          if (r.status === 401 || r.status === 403) {
            if (r.status === 401 && String(activeToken).startsWith('eyJ') && typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('moi-session-expired', { detail: { message: 'انتهت صلاحية جلسة الدخول على الخادم المركزي' } }));
            }
            return false;
          }
          if (r.ok) {
            res = r;
            matchedEp = ep;
            break;
          }
        } catch (e) { }
      }
      if (!res) {
        setServerSyncLive(false);
        ensureLiveServerUrl(true).then((info) => {
          if (info?.connected) setServerSyncLive(true);
        });
        return false;
      }
      setServerSyncLive(true);
      if (forceMutationEpochRef.current !== requestEpoch) {
        return true;
      }
      const json = await res.json();
      if (forceMutationEpochRef.current !== requestEpoch) {
        return true;
      }
      if (json?.unchanged && forceCountRef.current > 0) {
        if (json.version) {
          lastForceVersionRef.current = json.version;
          try { localStorage.setItem('ubari_force_version', json.version); } catch (_) {}
        }
        return true;
      }
      const rawList = Array.isArray(json) ? json : (json && Array.isArray(json.data) ? json.data : null);
      const isPhpStaticFallback = matchedEp.includes('.php');
      if (!isPhpStaticFallback) {
        try { localStorage.removeItem(FORCE_DELETED_IDS_KEY); } catch (_) {}
      }
      const offlineDeleted = isPhpStaticFallback ? getOfflineDeletedForceIds() : new Set();
      const list = rawList
        ? (offlineDeleted.size > 0 ? rawList.filter((m) => m && !offlineDeleted.has(String(m.id))) : rawList)
        : null;
      if (list && list.length > 0) {
        if (json?.version) {
          lastForceVersionRef.current = json.version;
          try { localStorage.setItem('ubari_force_version', json.version); } catch (_) {}
        }
        forceCountRef.current = list.length;

        const localPhotoMap = new Map();
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('ubari_officer_photo_')) {
              const val = localStorage.getItem(k);
              if (val) localPhotoMap.set(k.slice('ubari_officer_photo_'.length), val);
            }
          }
        } catch (_) {}

        setForceMembers((prevMembers) => {
          const prevPhotos = new Map();
          const prevUpdatedAts = new Map();
          for (const pm of prevMembers) {
            if (pm?.photo) prevPhotos.set(String(pm.id), pm.photo);
            if (pm?.updated_at) prevUpdatedAts.set(String(pm.id), String(pm.updated_at));
          }

          // Read only pending unsynced self-updates registry
          let registry = {};
          try {
            const raw = localStorage.getItem('ubari_self_updates_registry');
            if (raw) registry = JSON.parse(raw);
          } catch (e) { }

          const merged = list.map((serverMember) => {
            const sNat = serverMember.national_id ? String(serverMember.national_id).replace(/\D/g, '') : '';
            const sFin = serverMember.financial_number ? String(serverMember.financial_number).replace(/\D/g, '') : '';
            const regUpdate = registry[String(serverMember.id)] || (sNat && registry[sNat]) || (sFin && registry[sFin]);
            const hasPendingSelfPhoto = Boolean(regUpdate && regUpdate.updates && regUpdate.pendingSync && regUpdate.updates.photo !== undefined);

            const sid = String(serverMember.id);
            const serverHasPhoto = Boolean(serverMember.photo) || Number(serverMember.has_photo) === 1;
            const cachedStamp = getCachedOfficerPhotoVersion(sid);
            const serverStamp = serverMember.updated_at ? String(serverMember.updated_at).trim() : '';
            const updatedAtChanged = Boolean(prevUpdatedAts.get(sid) && serverStamp && prevUpdatedAts.get(sid) !== serverStamp);

            let resolvedPhoto = '';
            if (serverMember.photo) {
              resolvedPhoto = serverMember.photo;
              cacheOfficerPhoto(sid, serverMember.photo, serverStamp);
            } else if (!serverHasPhoto && !hasPendingSelfPhoto) {
              resolvedPhoto = '';
              if (localPhotoMap.has(sid) || cachedStamp) {
                clearCachedOfficerPhoto(sid);
              }
            } else if (serverHasPhoto) {
              const knownVersionMismatch = Boolean(updatedAtChanged || (cachedStamp && serverStamp && cachedStamp !== serverStamp));
              if (knownVersionMismatch && !hasPendingSelfPhoto) {
                clearCachedOfficerPhoto(sid);
                resolvedPhoto = '';
              } else {
                resolvedPhoto = prevPhotos.get(sid) || localPhotoMap.get(sid) || '';
              }
            }

            let mergedItem = {
              ...serverMember,
              photo: resolvedPhoto,
              has_photo: (serverHasPhoto || resolvedPhoto) ? 1 : 0
            };

            // Only re-apply registry updates that have not yet been acknowledged by the server
            if (regUpdate && regUpdate.updates && regUpdate.pendingSync) {
              mergedItem = {
                ...mergedItem,
                ...regUpdate.updates,
                has_photo: regUpdate.updates.photo ? 1 : (regUpdate.updates.photo === '' ? 0 : mergedItem.has_photo),
                self_updated: true,
                self_updated_at: regUpdate.updated_at || mergedItem.self_updated_at
              };
            }

            return mergedItem;
          });

          setTimeout(() => {
            saveLightForceMembersCache(merged);
          }, 0);
          return merged;
        });

        if (!silent) {
          setNotificationMsg(`تمت المزامنة الحية بنجاح مع السيرفر المركزي (${list.length.toLocaleString('ar-LY')} قيد)`);
          setTimeout(() => setNotificationMsg(''), 4000);
        }
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }, []);

  useEffect(() => {
    const handleForcePhotoUpdated = (e) => {
      const { memberId, photo } = e?.detail || {};
      if (!memberId) return;
      setForceMembers((prev) =>
        prev.map((m) => (String(m.id) === String(memberId) ? { ...m, photo, has_photo: photo ? 1 : 0 } : m))
      );
      setPreviewMember((prev) =>
        prev && String(prev.id) === String(memberId) ? { ...prev, photo, has_photo: photo ? 1 : 0 } : prev
      );
    };
    window.addEventListener('moi-force-photo-updated', handleForcePhotoUpdated);
    return () => window.removeEventListener('moi-force-photo-updated', handleForcePhotoUpdated);
  }, []);

  // Self-update handler for employees (inquiry portal)
  const handleSelfUpdateForceMember = async (memberId, updates, verifiedMemberObj = null) => {
    // 0. Locate target member (from state OR passed verifiedMemberObj when unauthenticated lazy mode)
    let workingList = forceMembers;
    if (!Array.isArray(workingList) || workingList.length === 0) {
      try {
        const cached = JSON.parse(localStorage.getItem('ubari_force_members') || '[]');
        if (Array.isArray(cached) && cached.length > 0) workingList = cached;
      } catch (_) { }
      if (!workingList || workingList.length === 0) {
        const fallback = await loadFallbackForceData();
        if (Array.isArray(fallback) && fallback.length > 0) workingList = fallback;
      }
    }

    const foundInList = Array.isArray(workingList)
      ? workingList.find((m) => memberId && (Number(m.id) === Number(memberId) || m.id === memberId))
      : null;
    const target = foundInList || verifiedMemberObj || {};
    const natKey = target?.national_id ? String(target.national_id).replace(/\D/g, '') : '';
    const finKey = target?.financial_number ? String(target.financial_number).replace(/\D/g, '') : '';
    const jobKey = target?.job_number ? String(target.job_number).replace(/\D/g, '') : '';
    const nowIso = new Date().toISOString();

    const effectiveId = target?.id || memberId;
    const incomingPhoto = updates?.photo !== undefined ? updates.photo : undefined;
    if (effectiveId && incomingPhoto !== undefined) {
      try {
        if (incomingPhoto) {
          localStorage.setItem(`ubari_officer_photo_${effectiveId}`, incomingPhoto);
        } else {
          localStorage.removeItem(`ubari_officer_photo_${effectiveId}`);
        }
      } catch (_) { }
    }

    const applyUpdateToList = (list, extraServerData = null, pendingFlag = true) => {
      if (!Array.isArray(list) || list.length === 0) return [];
      let matchedAny = false;
      const mapped = list.map((m) => {
        const mNat = m.national_id ? String(m.national_id).replace(/\D/g, '') : '';
        const mFin = m.financial_number ? String(m.financial_number).replace(/\D/g, '') : '';
        const mJob = m.job_number ? String(m.job_number).replace(/\D/g, '') : '';
        const isMatch =
          (memberId && (Number(m.id) === Number(memberId) || m.id === memberId)) ||
          (natKey && mNat === natKey) ||
          (finKey && (mFin === finKey || mJob === finKey)) ||
          (jobKey && (mJob === jobKey || mFin === jobKey));
        if (isMatch) {
          matchedAny = true;
          const resolvedPhoto =
            extraServerData?.photo !== undefined
              ? extraServerData.photo
              : (incomingPhoto !== undefined ? incomingPhoto : m.photo);
          return {
            ...m,
            ...(verifiedMemberObj || {}),
            ...updates,
            ...(extraServerData || {}),
            photo: resolvedPhoto,
            has_photo: resolvedPhoto ? 1 : (resolvedPhoto === '' ? 0 : m.has_photo),
            self_updated: pendingFlag ? true : Boolean(extraServerData?.self_updated ?? m.self_updated),
            self_updated_at: extraServerData?.self_updated_at || nowIso
          };
        }
        return m;
      });
      if (!matchedAny && target && (target.id || memberId)) {
        const resolvedPhoto =
          extraServerData?.photo !== undefined
            ? extraServerData.photo
            : (incomingPhoto !== undefined ? incomingPhoto : target.photo);
        return [
          {
            ...target,
            ...updates,
            ...(extraServerData || {}),
            id: target.id || memberId,
            photo: resolvedPhoto,
            has_photo: resolvedPhoto ? 1 : (resolvedPhoto === '' ? 0 : target.has_photo),
            self_updated: true,
            self_updated_at: extraServerData?.self_updated_at || nowIso
          },
          ...mapped
        ];
      }
      return mapped;
    };

    // 1. Update React state immediately on this device with self-update flags
    const updated = applyUpdateToList(workingList);
    if (updated.length > 0) {
      setForceMembers(updated);
    }

    // 2. Persist in localStorage (ONLY when non-empty) and update resilient registry
    try {
      if (updated.length > 0) {
        const light = updated.map((m) => (m.photo && m.photo.startsWith('data:') ? (({ photo, ...rest }) => rest)(m) : m));
        localStorage.setItem('ubari_force_members', JSON.stringify(light));
      }

      const registry = JSON.parse(localStorage.getItem('ubari_self_updates_registry') || '{}');
      const regEntry = {
        memberId: target.id || memberId,
        national_id: target?.national_id || '',
        financial_number: target?.financial_number || target?.job_number || '',
        updates,
        pendingSync: true,
        updated_at: nowIso
      };
      if (memberId) registry[String(memberId)] = regEntry;
      if (natKey) registry[natKey] = regEntry;
      if (finKey) registry[finKey] = regEntry;
      if (jobKey) registry[jobKey] = regEntry;
      localStorage.setItem('ubari_self_updates_registry', JSON.stringify(registry));
    } catch (err) {
      console.warn('LocalStorage save error:', err);
    }

    // 3. Sync to central backend API (Node.js / cPanel / PHP) with full 2FA verification
    try {
      const payload = {
        id: target.id || memberId,
        national_id: target?.national_id || '',
        financial_number: target?.financial_number || target?.job_number || '',
        verified_record_number: target?.family_record || target?.record_number || '',
        record_number: target?.family_record || target?.record_number || updates?.family_record || '',
        updates
      };

      const apiEndpoints = [
        'api/force/self-update',
        '/api/force/self-update',
        'api/force-update.php',
        '/api/force-update.php'
      ];

      let res = null;
      if (!isUnlinkedStaticHost()) {
        for (const ep of apiEndpoints) {
          try {
            const r = await fetch(resolveApiUrl(ep), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            const isJson = (r.headers?.get('content-type') || '').includes('application/json');
            if (r.status === 404 || r.status === 405 || !isJson) continue;
            if (!r.ok) {
              const errJson = await r.json().catch(() => null);
              return { success: false, message: errJson?.message || 'فشل التحقق أو رفض الخادم التعديل' };
            }
            res = r;
            break;
          } catch (e) { }
        }
      }

      if (res) {
        const data = await res.json();
        if (data && data.success) {
          try {
            const registry = JSON.parse(localStorage.getItem('ubari_self_updates_registry') || '{}');
            if (memberId) delete registry[String(memberId)];
            if (natKey) delete registry[natKey];
            if (finKey) delete registry[finKey];
            if (jobKey) delete registry[jobKey];
            localStorage.setItem('ubari_self_updates_registry', JSON.stringify(registry));
          } catch (_) { }

          // Immediately merge authoritative server record into state & cache (works even when unauthenticated)
          if (data.data) {
            const targetId = data.data.id || effectiveId;
            if (targetId) {
              if (data.data.photo) {
                cacheOfficerPhoto(targetId, data.data.photo, data.data.updated_at || '');
              } else {
                clearCachedOfficerPhoto(targetId);
              }
            }
            const syncedList = applyUpdateToList(updated.length > 0 ? updated : workingList, data.data, false);
            if (syncedList.length > 0) {
              setForceMembers(syncedList);
              try {
                const light = syncedList.map((m) => (m.photo && m.photo.startsWith('data:') ? (({ photo, ...rest }) => rest)(m) : m));
                localStorage.setItem('ubari_force_members', JSON.stringify(light));
              } catch (_) { }
            }
          }
          lastForceVersionRef.current = '';
          fetchForceFromServer(true);
        }
        return data;
      }
      return { success: true, localOnly: true };
    } catch (err) {
      return { success: true, localOnly: true };
    }
  };

  // Persist newly bound رقم القيد (family_record) into state & cache immediately upon inquiry verification
  const handleMemberVerifiedBindRecord = async (memberObj, opts = {}) => {
    if (!memberObj || !memberObj.family_record) return;
    const natKey = memberObj.national_id ? String(memberObj.national_id).replace(/\D/g, '') : '';
    const finKey = memberObj.financial_number ? String(memberObj.financial_number).replace(/\D/g, '') : '';
    const jobKey = memberObj.job_number ? String(memberObj.job_number).replace(/\D/g, '') : '';

    let workingList = forceMembers;
    if (!workingList || workingList.length === 0) {
      try {
        const cached = JSON.parse(localStorage.getItem('ubari_force_members') || '[]');
        if (Array.isArray(cached) && cached.length > 0) workingList = cached;
      } catch (_) { }
    }
    if (!workingList || workingList.length === 0) {
      workingList = await loadFallbackForceData();
    }

    if (Array.isArray(workingList) && workingList.length > 0) {
      const nextList = workingList.map((m) => {
        const mNat = m.national_id ? String(m.national_id).replace(/\D/g, '') : '';
        const mFin = m.financial_number ? String(m.financial_number).replace(/\D/g, '') : '';
        const mJob = m.job_number ? String(m.job_number).replace(/\D/g, '') : '';
        const isMatch =
          (memberObj.id && Number(m.id) === Number(memberObj.id)) ||
          (natKey && mNat === natKey) ||
          (finKey && (mFin === finKey || mJob === finKey)) ||
          (jobKey && (mJob === jobKey || mFin === jobKey));
        return isMatch ? { ...m, family_record: memberObj.family_record, updated_at: memberObj.updated_at || m.updated_at } : m;
      });
      setForceMembers(nextList);
      try {
        const light = nextList.map((m) => (m.photo && m.photo.startsWith('data:') ? (({ photo, ...rest }) => rest)(m) : m));
        localStorage.setItem('ubari_force_members', JSON.stringify(light));
      } catch (_) { }
    }

    if (opts.localOnly) {
      try {
        const registry = JSON.parse(localStorage.getItem('ubari_self_updates_registry') || '{}');
        const entry = {
          memberId: memberObj.id,
          national_id: memberObj.national_id || '',
          financial_number: memberObj.financial_number || memberObj.job_number || '',
          updates: { family_record: memberObj.family_record },
          pendingSync: true,
          updated_at: new Date().toISOString()
        };
        if (memberObj.id) registry[String(memberObj.id)] = entry;
        if (natKey) registry[natKey] = entry;
        if (finKey) registry[finKey] = entry;
        if (jobKey) registry[jobKey] = entry;
        localStorage.setItem('ubari_self_updates_registry', JSON.stringify(registry));
      } catch (_) { }
    }
  };

  // Force Import & Replacement State (Replacing old force with new imported dataset)
  const forceFileInputRef = useRef(null);
  const [pendingImportData, setPendingImportData] = useState(null);
  const [showImportConfirmModal, setShowImportConfirmModal] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  // System Users and Permissions Management State
  const [systemUsers, setSystemUsers] = useState(() => {
    const saved = localStorage.getItem('ubari_system_users');
    const generalAvatar = localStorage.getItem('ubari_user_avatar') || '';
    let usersList = DEFAULT_SYSTEM_USERS;
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          usersList = parsed;
        }
      } catch (e) { }
    }

    // Sanitize any user in usersList:
    // 1. Remove leaked generalAvatar from any non-admin user
    // 2. Ensure Abdul Samad has allowed_sections = ['force', 'user_management'] and avatar = ''
    usersList = usersList.map(u => {
      let updated = { ...u };
      const isAbdulSamad =
        updated.username === 'abdulsamad' ||
        updated.username === 'عبدالصمد' ||
        updated.badge_number === 'MOI-3043754' ||
        (updated.full_name && updated.full_name.includes('عبدالصمد'));

      if (isAbdulSamad) {
        updated.allowed_sections = ADMIN_ALL_SECTIONS;
        if (updated.avatar === './director-ubari.jpg' || (generalAvatar && updated.avatar === generalAvatar)) {
          updated.avatar = '';
        }
      } else if (!isSecurityDirector(updated)) {
        if (updated.avatar && (updated.avatar === './director-ubari.jpg' || (generalAvatar && updated.avatar === generalAvatar))) {
          updated.avatar = '';
        }
      }
      return updated;
    });

    localStorage.setItem('ubari_system_users', JSON.stringify(usersList));
    return usersList;
  });

  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [newUserFormData, setNewUserFormData] = useState(EMPTY_USER_FORM);
  const [editingUserData, setEditingUserData] = useState(null);

  // Permitted Sections Filter based on user permissions
  const userAllowedSections = useMemo(() => {
    const engineerAccess = isSystemEngineer(user);
    const readOnlyDirector = isReadOnlyDirector(user);
    const available = SECTIONS.filter((sec) => !sec.engineerOnly || engineerAccess);
    if (!user) return available;
    if (readOnlyDirector) {
      return available.filter((sec) => sec.id !== 'user_management');
    }
    if (
      engineerAccess ||
      user.role === 'system_engineer' ||
      user.role === 'super_admin' ||
      user.role === 'admin' ||
      user.username === 'admin' ||
      user.id === 1 ||
      (Array.isArray(user.allowed_sections) && user.allowed_sections.includes('all'))
    ) {
      return available;
    }
    const allowed = Array.isArray(user.allowed_sections) && user.allowed_sections.length > 0
      ? user.allowed_sections
      : ['dashboard', 'force'];
    const withDashboard = allowed.includes('dashboard') ? allowed : ['dashboard', ...allowed];
    return available.filter(sec => withDashboard.includes(sec.id));
  }, [user]);

  // Ensure activeSection is strictly allowed for the current user
  useEffect(() => {
    if (user && userAllowedSections.length > 0) {
      const isAllowed = userAllowedSections.some(s => s.id === activeSection) || activeSection === 'profile';
      if (!isAllowed) {
        setActiveSection('dashboard');
      }
    }
  }, [user, userAllowedSections, activeSection]);

  // Name Autocomplete Suggestions State for Add User (from forceMembers / قوة 2222)
  const [showNameSuggestions, setShowNameSuggestions] = useState(false);
  const [selectedForcePersonnel, setSelectedForcePersonnel] = useState(null);
  const nameAutocompleteRef = useRef(null);

  // Click outside to close name suggestions dropdown
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (nameAutocompleteRef.current && !nameAutocompleteRef.current.contains(e.target)) {
        setShowNameSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // View User Dossier State
  const [showViewUserModal, setShowViewUserModal] = useState(false);
  const [viewingUserData, setViewingUserData] = useState(null);

  // Delete User Confirmation State
  const [showDeleteUserModal, setShowDeleteUserModal] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);

  // User Profile & Settings Modal State
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileFormData, setProfileFormData] = useState({
    full_name: '',
    badge_number: '',
    rank_title: '',
    department: '',
    phone: '',
    email: '',
    avatar: '',
    current_password: '',
    new_password: '',
    confirm_password: ''
  });


  // Hydrate cached forceMembers lazily after login or inquiry modal open without blocking Login screen First Paint
  useEffect(() => {
    if (forceHydratedRef.current) return;
    if (!(user && token) && !showInquiryModal) return;
    forceHydratedRef.current = true;
    const t = setTimeout(() => {
      try {
        const saved = localStorage.getItem('ubari_force_members');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const valid = parsed.filter(m => m && m.name && String(m.name).trim().length > 1);
            if (valid.length > 0) {
              setForceMembers((prev) => (prev.length > 0 ? prev : applySelfUpdatesRegistry(valid)));
            }
          }
        }
      } catch (_) {}
    }, 0);
    return () => clearTimeout(t);
  }, [user, token, showInquiryModal]);

  useEffect(() => {
    forceCountRef.current = Array.isArray(forceMembers) ? forceMembers.length : 0;
  }, [forceMembers]);

  // Keep sync version & mutation epoch coherent when Force records are mutated/deleted locally or on server
  useEffect(() => {
    const handleForceMutated = (e) => {
      forceMutationEpochRef.current += 1;
      lastForceSyncRef.current = Date.now();
      const nextVer = e?.detail?.version || '';
      lastForceVersionRef.current = nextVer;
      try {
        if (nextVer) localStorage.setItem('ubari_force_version', nextVer);
        else localStorage.removeItem('ubari_force_version');
      } catch (_) {}
      if (typeof e?.detail?.total === 'number') {
        forceCountRef.current = e.detail.total;
      }
    };
    const handleSessionExpired = (e) => {
      const activeTok = getAuthToken();
      if (!activeTok || !String(activeTok).startsWith('eyJ')) return;
      try {
        sessionStorage.removeItem('moi_session_active');
        localStorage.removeItem('moi_token');
        localStorage.removeItem('moi_user');
      } catch (_) {}
      setToken('');
      setUser(null);
      setShowAdminLogin(true);
      setErrorMessage(e?.detail?.message || 'انتهت صلاحية جلسة الدخول على الخادم المركزي. يرجى إعادة تسجيل الدخول.');
    };
    window.addEventListener('moi-force-mutated', handleForceMutated);
    window.addEventListener('moi-session-expired', handleSessionExpired);
    return () => {
      window.removeEventListener('moi-force-mutated', handleForceMutated);
      window.removeEventListener('moi-session-expired', handleSessionExpired);
    };
  }, []);

  // Fetch sync users from API (only when authenticated & authorized; throttled on focus)
  const lastUsersSyncRef = useRef(0);
  useEffect(() => {
    if (!user || !token) return;
    const isAdminOrDirector =
      isSystemEngineer(user) ||
      user.role === 'system_engineer' ||
      user.role === 'super_admin' ||
      user.role === 'admin' ||
      user.username === 'admin' ||
      user.id === 1 ||
      (Array.isArray(user.allowed_sections) &&
        (user.allowed_sections.includes('all') || user.allowed_sections.includes('user_management')));
    if (!isAdminOrDirector) return;

    let cancelled = false;
    const syncUsers = (forceNow = false) => {
      const now = Date.now();
      if (!forceNow && lastUsersSyncRef.current && (now - lastUsersSyncRef.current) < 30000) return;
      lastUsersSyncRef.current = now;
      apiFetch('/api/users')
        .then(res => (res.ok ? res.json() : null))
        .then(json => {
          if (cancelled) return;
          const usersList = json && (json.users || json.data);
          if (json?.success && Array.isArray(usersList) && usersList.length > 0) {
            setSystemUsers(prev => {
              const digestByKey = new Map();
              [...DEFAULT_SYSTEM_USERS, ...(Array.isArray(prev) ? prev : [])].forEach(u => {
                if (u?.password_sha256) {
                  if (u.id !== undefined) digestByKey.set(`id:${u.id}`, u.password_sha256);
                  if (u.username) digestByKey.set(`u:${normalizeArabicText(u.username)}`, u.password_sha256);
                }
              });
              const merged = usersList.map(u => {
                const cachedDigest = digestByKey.get(`id:${u.id}`) || digestByKey.get(`u:${normalizeArabicText(u.username || '')}`);
                return cachedDigest ? { ...u, password_sha256: cachedDigest } : u;
              });
              try { localStorage.setItem('ubari_system_users', JSON.stringify(merged)); } catch (_) { }
              return merged;
            });
          }
        })
        .catch(() => { });
    };

    syncUsers(true);
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) syncUsers(false);
    }, 45000);
    const handleFocus = () => {
      if (document.visibilityState === 'visible') syncUsers(false);
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [user, token]);

  // Auto-discover latest live central server on boot & upgrade stale local-only tokens cleanly
  useEffect(() => {
    let active = true;
    ensureLiveServerUrl(false).then((info) => {
      if (!active) return;
      const connected = Boolean(info?.connected);
      setServerSyncLive(connected);
      if (connected && user && token && !String(token).startsWith('eyJ')) {
        try {
          sessionStorage.removeItem('moi_session_active');
          localStorage.removeItem('moi_token');
          localStorage.removeItem('moi_user');
        } catch (_) {}
        setToken('');
        setUser(null);
        setShowAdminLogin(true);
        setErrorMessage('تم ربط الخادم المركزي بنجاح — يرجى تسجيل الدخول الآن لتفعيل المزامنة الكاملة.');
      }
    });
    const onDiscovered = () => {
      if (!active) return;
      setServerSyncLive(true);
      lastForceSyncRef.current = 0;
      lastForceVersionRef.current = '';
      try { localStorage.removeItem('ubari_force_version'); } catch (_) {}
      fetchForceFromServer(true);
    };
    window.addEventListener('moi-server-discovered', onDiscovered);
    return () => {
      active = false;
      window.removeEventListener('moi-server-discovered', onDiscovered);
    };
  }, [fetchForceFromServer, user, token]);

  // Synchronize current user profile (avatar, name, rank, permissions) with central server across all devices
  const lastProfileSyncRef = useRef(0);
  useEffect(() => {
    if (!user || !token || !String(token).startsWith('eyJ')) return;
    let cancelled = false;
    const syncCurrentProfile = (forceNow = false) => {
      const now = Date.now();
      if (!forceNow && lastProfileSyncRef.current && (now - lastProfileSyncRef.current) < 20000) return;
      lastProfileSyncRef.current = now;
      apiFetch('/api/auth/me')
        .then(async (res) => {
          if (cancelled) return;
          if (res.status === 401 || res.status === 404) {
            const errJson = await res.json().catch(() => null);
            window.dispatchEvent(
              new CustomEvent('moi-session-expired', {
                detail: { message: errJson?.message || '' }
              })
            );
            return;
          }
          if (!res.ok) return;
          const json = await res.json().catch(() => null);
          const srv = json?.user;
          if (!srv) return;
          const isDir = isSecurityDirector(srv);
          const dirCleared = localStorage.getItem('ubari_director_avatar_cleared') === '1';
          const resolvedAvatar = srv.avatar || (isDir ? (dirCleared ? '' : './director-ubari.jpg') : '');
          const merged = {
            ...user,
            ...srv,
            avatar: resolvedAvatar,
            allowed_sections: Array.isArray(srv.allowed_sections) && srv.allowed_sections.length > 0
              ? srv.allowed_sections
              : user.allowed_sections
          };
          setUser((prev) => {
            if (!prev) return merged;
            if (
              prev.avatar === merged.avatar &&
              prev.full_name === merged.full_name &&
              prev.rank_title === merged.rank_title &&
              prev.department === merged.department &&
              JSON.stringify(prev.allowed_sections) === JSON.stringify(merged.allowed_sections)
            ) {
              return prev;
            }
            return merged;
          });
          try {
            localStorage.setItem('moi_user', JSON.stringify(merged));
            if (isDir && merged.avatar) {
              localStorage.setItem('ubari_user_avatar', merged.avatar);
              localStorage.removeItem('ubari_director_avatar_cleared');
            } else if (!isDir) {
              const userAvatarKey = `ubari_avatar_${merged.id || merged.username}`;
              if (merged.avatar) {
                localStorage.setItem(userAvatarKey, merged.avatar);
              } else {
                localStorage.removeItem(userAvatarKey);
              }
            }
          } catch (_) {}
        })
        .catch(() => {});
    };

    syncCurrentProfile(true);
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) syncCurrentProfile(false);
    }, 45000);
    const onResume = () => {
      if (typeof document === 'undefined' || !document.hidden) syncCurrentProfile(false);
    };
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [user?.id, token]);

  // Fetch sync force from API only when authenticated, loading static bundle lazily ONLY if offline & uncached
  useEffect(() => {
    if (!user || !token) return;
    let cancelled = false;
    fetchForceFromServer(true).then(async (synced) => {
      if (cancelled || synced) return;
      const fallbackList = await loadFallbackForceData();
      if (!cancelled && Array.isArray(fallbackList) && fallbackList.length > 0) {
        setForceMembers((prev) => (prev.length > 0 ? prev : applySelfUpdatesRegistry(fallbackList)));
      }
    });
    const syncInterval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        fetchForceFromServer(true);
      }
    }, 15000);
    const handleTabResumeSync = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        fetchForceFromServer(true);
      }
    };
    window.addEventListener('focus', handleTabResumeSync);
    document.addEventListener('visibilitychange', handleTabResumeSync);
    return () => {
      cancelled = true;
      clearInterval(syncInterval);
      window.removeEventListener('focus', handleTabResumeSync);
      document.removeEventListener('visibilitychange', handleTabResumeSync);
    };
  }, [fetchForceFromServer, user, token]);

  // Gently prefetch core lazy section chunks in background after login so switching tabs is 0ms on GitHub Pages
  useEffect(() => {
    if (!user || !token) return;
    let cancelled = false;
    const batches = [
      () => [import('./components/ForceSection'), import('./components/VehiclesSection'), import('./components/FuelSection')],
      () => [import('./components/MailSection'), import('./components/ReferredMailSection'), import('./components/LeavesSection')],
      () => [import('./components/PenaltiesSection'), import('./components/WeaponsSection'), import('./components/DecisionsSection')],
      () => [import('./components/DepartmentsSection'), import('./components/ClinicSection'), import('./components/TemplatesSection')],
      () => [import('./components/OfficerCardModal'), import('./components/EmployeeInquiryModal'), import('./components/OperationsSection'), import('./components/MonitoringSection')]
    ];
    const timers = [];
    batches.forEach((loadBatch, idx) => {
      const t = setTimeout(() => {
        if (!cancelled) {
          try { Promise.allSettled(loadBatch()); } catch (_) {}
        }
      }, 900 + idx * 650);
      timers.push(t);
    });
    return () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
    };
  }, [user, token]);

  // Auto Advance Carousel ONLY on Login screen (never re-render root App when logged in)
  useEffect(() => {
    if (user) return;
    const interval = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [user]);

  // Handle Login
  const handleLogin = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    const cleanId = (identifier || '').trim();
    const cleanPass = (password || '').trim();

    if (!cleanId || !cleanPass) {
      setErrorMessage('يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور');
      setIsLoading(false);
      return;
    }

    const normId = normalizeArabicText(cleanId);

    // 1. Ensure live central server discovery before login (retry once with forced server-config lookup on hiccup)
    let discovery = await ensureLiveServerUrl(false);

    let backendResponded = false;
    const attemptServerLogin = async () => {
      if (isUnlinkedStaticHost()) return null;
      const response = await fetch(resolveApiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId, password: cleanPass })
      });
      const contentType = response.headers.get('content-type') || '';
      const isJsonApi = contentType.includes('application/json');
      if (isJsonApi && response.status !== 404) {
        return { response, data: await response.json() };
      }
      return null;
    };

    if (!isUnlinkedStaticHost()) {
      try {
        let authAttempt = await attemptServerLogin().catch(() => null);
        if (!authAttempt) {
          discovery = await ensureLiveServerUrl(true);
          if (!isUnlinkedStaticHost()) {
            authAttempt = await attemptServerLogin().catch(() => null);
          }
        }

        if (authAttempt) {
          const { response, data } = authAttempt;
          backendResponded = true;

          if (!response.ok || !data.success || !data.user) {
            recordLocalAuditEvent({
              username: cleanId,
              action: 'محاولة دخول فاشلة',
              status: 'failed',
              details: data?.message || 'بيانات دخول غير صحيحة'
            });
            setErrorMessage(data?.message || 'بيانات الدخول غير صحيحة. يرجى التحقق من اسم المستخدم أو كلمة المرور.');
            setIsLoading(false);
            return;
          }

          let userAvatar = data.user.avatar || '';
          const generalAvatar = localStorage.getItem('ubari_user_avatar') || '';
          const isDirLogin = isSecurityDirector(data.user);
          if (!isDirLogin) {
            if (userAvatar === './director-ubari.jpg' || (generalAvatar && userAvatar === generalAvatar)) {
              userAvatar = '';
            }
            const userKey = `ubari_avatar_${data.user.id || data.user.username}`;
            const privateAvatar = localStorage.getItem(userKey);
            if (!userAvatar) {
              userAvatar = (privateAvatar && privateAvatar !== './director-ubari.jpg') ? privateAvatar : '';
            } else {
              try { localStorage.setItem(userKey, userAvatar); } catch (_) { }
            }
          } else {
            if (userAvatar) {
              try {
                localStorage.setItem('ubari_user_avatar', userAvatar);
                localStorage.removeItem('ubari_director_avatar_cleared');
              } catch (_) { }
            } else {
              const dirCleared = localStorage.getItem('ubari_director_avatar_cleared') === '1';
              userAvatar = generalAvatar || (dirCleared ? '' : './director-ubari.jpg');
            }
          }

          const isAbdulSamad =
            data.user.username === 'admin' ||
            Number(data.user.id) === 1 ||
            data.user.username === 'abdulsamad' ||
            data.user.username === 'عبدالصمد' ||
            data.user.badge_number === 'MOI-3043754' ||
            (data.user.full_name && (data.user.full_name.includes('عبدالصمد') || data.user.full_name.includes('عبد الصمد')));

          const userSections = isAbdulSamad
            ? ADMIN_ALL_SECTIONS
            : ((Array.isArray(data.user.allowed_sections) && data.user.allowed_sections.length > 0)
              ? data.user.allowed_sections
              : ['dashboard', 'force']);

          const loggedUser = {
            ...data.user,
            full_name: data.user.full_name || (cleanId.toLowerCase() === 'admin' ? 'عبد الصمد موسي محمد الشيخ الانصاري' : cleanId),
            rank_title: data.user.rank_title || (cleanId.toLowerCase() === 'admin' ? 'مشرف المنظومة والإدارة العامة' : 'ضابط شرطة'),
            badge_number: data.user.badge_number || 'MOI-10492',
            allowed_sections: userSections,
            avatar: userAvatar
          };
          setServerSyncLive(true);
          setUser(loggedUser);
          setActiveSection(userSections[0] || 'force');
          const tok = data.token || `moi-token-${loggedUser.id}-${Date.now()}`;
          setToken(tok);
          sessionStorage.setItem('moi_session_active', 'true');
          localStorage.setItem('moi_token', tok);
          localStorage.setItem('moi_user', JSON.stringify(loggedUser));
          recordLocalAuditEvent({
            username: loggedUser.username,
            actorFullName: loggedUser.full_name,
            action: 'تسجيل دخول',
            status: 'success',
            details: 'تسجيل دخول ناجح عبر الخادم المركزي'
          });
          setIsLoading(false);
          return;
        }
      } catch (apiErr) {
        console.warn('API authentication network attempt notice:', apiErr);
      }
    }

    if (backendResponded) {
      setIsLoading(false);
      return;
    }

    // Never silently fall back to local-token when running on GitHub Pages with an active/configured server link
    if (isStaticPagesHost() && (discovery?.connected || getServerBaseUrl())) {
      setServerSyncLive(false);
      setErrorMessage('تعذر الاتصال بالخادم المركزي حالياً للتحقق من الدخول. يرجى المحاولة مرة أخرى بعد لحظات.');
      setIsLoading(false);
      return;
    }

    // 2. Static-Hosting / Offline Verification ONLY when central server is unavailable (hashed SHA-256, zero plaintext bypass)
    const passDigest = await sha256Hex(cleanPass);
    let localUsers = systemUsers || [];
    try {
      const saved = localStorage.getItem('ubari_system_users');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localUsers = parsed;
        }
      }
    } catch (e) { }

    // Prioritize exact username/email/badge/name matches before fuzzy name substring matches
    const exactMatches = [];
    const partialMatches = [];
    for (const u of localUsers) {
      const uUser = normalizeArabicText(u.username || '');
      const uEmail = normalizeArabicText(u.email || '');
      const uBadge = normalizeArabicText(u.badge_number || '');
      const uName = normalizeArabicText(u.full_name || u.name || '');

      if (uUser === normId || uEmail === normId || uBadge === normId || uName === normId) {
        exactMatches.push(u);
      } else if (uName && normId && (uName.includes(normId) || normId.includes(uName))) {
        partialMatches.push(u);
      }
    }
    const candidateUsers = exactMatches.length > 0 ? exactMatches : partialMatches;

    let foundUser = null;
    let passMatches = false;
    for (const candidate of candidateUsers) {
      if (candidate.status === 'suspended') {
        foundUser = candidate;
        break;
      }
      let expectedHash = candidate.password_sha256 ||
        ((candidate.username === 'admin' || candidate.id === 1) ? DEFAULT_SYSTEM_USERS[0].password_sha256 : '');
      if (!expectedHash && candidate.password) {
        expectedHash = await sha256Hex(String(candidate.password).trim());
      }
      if (passDigest && expectedHash && passDigest === expectedHash) {
        foundUser = candidate;
        passMatches = true;
        break;
      }
      if (!foundUser) foundUser = candidate;
    }

    if (foundUser) {
      if (foundUser.status === 'suspended') {
        setErrorMessage('هذا الحساب معلق مؤقتاً. يرجى مراجعة إدارة المنظومة.');
        setIsLoading(false);
        return;
      }

      if (passMatches) {
        let userAvatar = foundUser.avatar || '';
        const generalAvatar = localStorage.getItem('ubari_user_avatar') || '';
        const isDirLocal = isSecurityDirector(foundUser);
        if (!isDirLocal) {
          if (userAvatar === './director-ubari.jpg' || (generalAvatar && userAvatar === generalAvatar)) {
            userAvatar = '';
          }
          const userKey = `ubari_avatar_${foundUser.id || foundUser.username}`;
          const privateAvatar = localStorage.getItem(userKey);
          if (privateAvatar && privateAvatar !== './director-ubari.jpg') userAvatar = privateAvatar;
        } else {
          const dirCleared = localStorage.getItem('ubari_director_avatar_cleared') === '1';
          if (!userAvatar) userAvatar = generalAvatar || (dirCleared ? '' : './director-ubari.jpg');
        }

        const isAbdulSamad =
          foundUser.username === 'abdulsamad' ||
          foundUser.username === 'عبدالصمد' ||
          foundUser.badge_number === 'MOI-3043754' ||
          (foundUser.full_name && foundUser.full_name.includes('عبدالصمد'));

        const rawSections = isAbdulSamad
          ? ADMIN_ALL_SECTIONS
          : ((Array.isArray(foundUser.allowed_sections) && foundUser.allowed_sections.length > 0)
            ? foundUser.allowed_sections
            : ['dashboard', 'force']);
        const userSections = rawSections.includes('all') ? ADMIN_ALL_SECTIONS : rawSections;

        const authenticatedUser = {
          ...foundUser,
          id: foundUser.id || Date.now(),
          username: foundUser.username || cleanId,
          full_name: foundUser.full_name || foundUser.name || cleanId,
          badge_number: foundUser.badge_number || 'MOI-10492',
          rank_title: foundUser.rank_title || 'ضابط شرطة',
          department: foundUser.department || 'مديرية أمن أوباري',
          role: foundUser.role || 'officer',
          role_label: foundUser.role_label || 'ضابط مصرح',
          allowed_sections: userSections,
          avatar: userAvatar,
          last_login: new Date().toISOString()
        };

        setUser(authenticatedUser);
        setActiveSection(userSections[0] || 'force');
        const tokenVal = `local-token-${authenticatedUser.id}-${Date.now()}`;
        setToken(tokenVal);
        sessionStorage.setItem('moi_session_active', 'true');
        localStorage.setItem('moi_token', tokenVal);
        localStorage.setItem('moi_user', JSON.stringify(authenticatedUser));
        recordLocalAuditEvent({
          username: authenticatedUser.username,
          actorFullName: authenticatedUser.full_name,
          action: 'تسجيل دخول',
          status: 'success',
          details: 'تسجيل دخول ناجح (الوضع المحلي)'
        });
        setIsLoading(false);
        return;
      } else {
        recordLocalAuditEvent({
          username: foundUser.username || cleanId,
          actorFullName: foundUser.full_name || '',
          action: 'محاولة دخول فاشلة',
          status: 'failed',
          details: `كلمة مرور غير صحيحة للحساب (${foundUser.username || cleanId})`
        });
        setErrorMessage('كلمة المرور غير صحيحة أو أن هذا الحساب يتطلب اتصالاً بالخادم المركزي للتحقق.');
        setIsLoading(false);
        return;
      }
    }

    // 3. Static offline default commander account (verified strictly via SHA-256 digest)
    if (
      (normId === 'admin' || normId.includes('عبدالصمد') || normId.includes('عبد الصمد') || normId.includes('الانصار')) &&
      passDigest === DEFAULT_SYSTEM_USERS[0].password_sha256
    ) {
      const adminUser = {
        id: 1,
        username: 'admin',
        full_name: 'عبد الصمد موسي محمد الشيخ الانصاري',
        badge_number: 'MOI-10492',
        rank_title: 'مشرف المنظومة والإدارة العامة',
        department: 'ديوان مديرية أمن أوباري',
        role: 'super_admin',
        role_label: 'مدير عام المنظومة (صلاحيات سيادية كاملة)',
        allowed_sections: ['all'],
        status: 'active'
      };
      setUser(adminUser);
      setActiveSection('dashboard');
      const tokenVal = `moi-admin-token-${Date.now()}`;
      setToken(tokenVal);
      sessionStorage.setItem('moi_session_active', 'true');
      localStorage.setItem('moi_token', tokenVal);
      localStorage.setItem('moi_user', JSON.stringify(adminUser));
      recordLocalAuditEvent({
        username: 'admin',
        actorFullName: adminUser.full_name,
        action: 'تسجيل دخول',
        status: 'success',
        details: 'تسجيل دخول سيادي (الوضع المحلي)'
      });
      setIsLoading(false);
      return;
    }

    setErrorMessage('بيانات الدخول غير صحيحة. يرجى التحقق من اسم المستخدم أو كلمة المرور.');
    recordLocalAuditEvent({
      username: cleanId,
      action: 'محاولة دخول فاشلة',
      status: 'failed',
      details: `محاولة دخول بكلمة مرور أو اسم مستخدم غير صحيح (${cleanId})`
    });
    setIsLoading(false);
  };

  const handleLogout = () => {
    const activeToken = getAuthToken();
    if (activeToken) {
      apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => { });
    }
    if (user) {
      recordLocalAuditEvent({
        username: user.username,
        actorFullName: user.full_name,
        action: 'تسجيل خروج',
        status: 'success',
        details: 'قام المستخدم بتسجيل الخروج من المنظومة'
      });
    }
    setUser(null);
    setToken('');
    sessionStorage.removeItem('moi_session_active');
    localStorage.removeItem('moi_token');
    localStorage.removeItem('moi_user');
    setIsMobileMenuOpen(false);
    setShowAdminLogin(false);
    setLogoClickCount(0);
  };

  // Open Form to Edit Existing Personnel
  const handleOpenEdit = (member) => {
    setExternalEditingMember(member);
    setActiveSection('force');
    setShowPreviewModal(false);
  };

  // Open Preview Modal for Member (معاينة بطاقة الهوية والملف الشامل مع جلب أحدث صورة من الخادم)
  const handleOpenPreview = async (member) => {
    const cacheStale = isOfficerPhotoCacheStale(member.id, member.updated_at, member.has_photo);
    const savedPhoto = !cacheStale ? (member.photo || localStorage.getItem(`ubari_officer_photo_${member.id}`) || '') : '';
    setPreviewMember({ ...member, photo: savedPhoto });
    setShowPreviewModal(true);

    if (member.id && (member.has_photo || !savedPhoto || cacheStale)) {
      try {
        const res = await apiFetch(`/api/force/${member.id}`);
        if (!res.ok) return;
        const json = await res.json();
        const remoteMember = json?.data;
        if (!remoteMember) return;
        const remotePhoto = remoteMember.photo || '';
        const serverVer = remoteMember.updated_at || member.updated_at || '';
        if (remotePhoto) {
          cacheOfficerPhoto(member.id, remotePhoto, serverVer);
        } else {
          clearCachedOfficerPhoto(member.id);
        }
        if (remotePhoto !== savedPhoto || remoteMember.updated_at !== member.updated_at) {
          setPreviewMember((prev) =>
            prev && String(prev.id) === String(member.id)
              ? { ...prev, photo: remotePhoto, has_photo: remotePhoto ? 1 : 0, updated_at: serverVer || prev.updated_at }
              : prev
          );
          setForceMembers((prev) =>
            prev.map((m) =>
              String(m.id) === String(member.id)
                ? { ...m, photo: remotePhoto, has_photo: remotePhoto ? 1 : 0, updated_at: serverVer || m.updated_at }
                : m
            )
          );
        }
      } catch (_) { }
    }
  };

  // Update Officer Photo in Force State and Storage + Central SQLite
  const handleUpdateMemberPhoto = async (memberId, photoDataUrl) => {
    forceMutationEpochRef.current += 1;

    // 1. Update local photo cache immediately
    if (photoDataUrl) {
      cacheOfficerPhoto(memberId, photoDataUrl, '');
    } else {
      clearCachedOfficerPhoto(memberId);
    }

    // 2. Update React in-memory state
    const hasPhotoFlag = photoDataUrl ? 1 : 0;
    const updated = forceMembers.map((m) => {
      if (String(m.id) === String(memberId)) {
        return { ...m, photo: photoDataUrl, has_photo: hasPhotoFlag };
      }
      return m;
    });
    setForceMembers(updated);

    if (previewMember && String(previewMember.id) === String(memberId)) {
      setPreviewMember({ ...previewMember, photo: photoDataUrl, has_photo: hasPhotoFlag });
    }

    // 3. Safely sync forceMembers to localStorage without embedding bloated base64 data into all 2,211 records
    saveLightForceMembersCache(updated);

    try {
      window.dispatchEvent(new CustomEvent('moi-force-photo-updated', {
        detail: { memberId, photo: photoDataUrl }
      }));
    } catch (_) { }

    const mut = await executeApiMutation(`/api/force/${memberId}`, {
      method: 'PUT',
      body: JSON.stringify(photoDataUrl ? { photo: photoDataUrl } : { photo: '', clear_photo: true })
    });

    if (mut.ok && mut.json?.data) {
      const serverVer = mut.json.data.updated_at || '';
      const serverPhoto = mut.json.data.photo !== undefined ? mut.json.data.photo : photoDataUrl;
      if (serverPhoto) {
        cacheOfficerPhoto(memberId, serverPhoto, serverVer);
      } else {
        clearCachedOfficerPhoto(memberId);
      }
      lastForceVersionRef.current = '';
      setForceMembers((prev) =>
        prev.map((m) =>
          String(m.id) === String(memberId)
            ? { ...m, photo: serverPhoto, has_photo: serverPhoto ? 1 : 0, updated_at: serverVer || m.updated_at }
            : m
        )
      );
      setPreviewMember((prev) =>
        prev && String(prev.id) === String(memberId)
          ? { ...prev, photo: serverPhoto, has_photo: serverPhoto ? 1 : 0, updated_at: serverVer || prev.updated_at }
          : prev
      );
    }

    setNotificationMsg(
      !mut.offline && !mut.ok
        ? `⚠️ ${mut.message || 'تعذر مزامنة الصورة مع الخادم المركزي'}`
        : (photoDataUrl ? '✅ تم حفظ وتحديث صورة المنتسب ومزامنتها لجميع الأجهزة' : '🗑️ تم إزالة الصورة الشخصية ومزامنتها لجميع الأجهزة')
    );
    setTimeout(() => setNotificationMsg(''), 4500);
  };







  // Trigger file selection for force import
  const handleTriggerForceImport = () => {
    if (forceFileInputRef.current) {
      forceFileInputRef.current.value = '';
      forceFileInputRef.current.click();
    }
  };

  // Handle file reading and parsing (.xlsx, .xls, .csv, .json)
  const handleForceFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const fileName = file.name;
      setImportFileName(fileName);
      const extension = fileName.split('.').pop().toLowerCase();

      let rawArray = [];

      if (extension === 'json') {
        const text = await file.text();
        const json = JSON.parse(text);
        rawArray = Array.isArray(json) ? json : (json.data || json.members || []);
      } else {
        // Excel (.xlsx, .xls) or CSV (dynamic import keeps XLSX out of initial bundle)
        const XLSX = await import('xlsx');
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        rawArray = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
      }

      if (!rawArray || rawArray.length === 0) {
        alert('الملف المحدد فارغ أو لا يحتوي على صفوف بيانات.');
        setIsImporting(false);
        return;
      }

      const removeTatweel = (s) => String(s || '').replace(/[\u0640]/g, '').trim();
      const normalizeColKey = (k) => removeTatweel(k).replace(/\s+/g, '').toLowerCase();

      const normalized = rawArray.map((row, idx) => {
        const normRow = {};
        for (const k of Object.keys(row)) {
          normRow[normalizeColKey(k)] = row[k];
        }

        // 1. Full Name
        let rawName = '';
        for (const k of Object.keys(normRow)) {
          if (k.includes('اسم') || k.includes('name')) {
            rawName = normRow[k];
            break;
          }
        }
        const name = removeTatweel(rawName);

        // 2. Rank & Position
        let rawRank = '';
        for (const k of Object.keys(normRow)) {
          if (k.includes('رتب') || k.includes('صف') || k.includes('وظي') || k.includes('درج') || k.includes('rank')) {
            rawRank = normRow[k];
            break;
          }
        }
        const rank = removeTatweel(rawRank) || 'شرطي';
        const isCivil = rank.includes('مدني');
        const type = isCivil ? 'مدني' : 'شرطي';
        const job_title = rank || (isCivil ? 'مدني' : 'شـرطـي');

        // 3. National ID (only numeric digits)
        let rawNat = '';
        for (const k of Object.keys(normRow)) {
          if (k.includes('وطن') || k.includes('هوي') || k.includes('national')) {
            rawNat = normRow[k];
            break;
          }
        }
        const national_id = removeTatweel(rawNat).replace(/\D/g, '');

        // 4. Financial Number / Job Number (exclude قيد العائلة / رقم القيد)
        let rawJob = '';
        for (const k of Object.keys(normRow)) {
          if (k === 'الرقم' || k.includes('مال') || k.includes('عسكر') || k.includes('ادار') || k.includes('وظيف') || k.includes('job') || k.includes('fin')) {
            rawJob = normRow[k];
            break;
          }
        }
        const cleanJobVal = removeTatweel(rawJob);
        const hasDigits = /\d/.test(cleanJobVal);
        const isNoNum = !cleanJobVal || cleanJobVal.includes('لا') || cleanJobVal.includes('بدون') || !hasDigits;
        const financial_number = isNoNum ? '' : cleanJobVal.replace(/[^\d-]/g, '');
        const job_number = isNoNum ? 'بدون رقم مالي' : cleanJobVal;

        // 4b. Registration / Family Record Number (رقم القيد)
        let rawRecord = '';
        for (const k of Object.keys(normRow)) {
          if (k.includes('قيد') || k.includes('family_record') || k.includes('record')) {
            rawRecord = normRow[k];
            break;
          }
        }
        const family_record = removeTatweel(rawRecord).replace(/[^\d]/g, '');

        // 5. Department / Station
        let rawDept = '';
        for (const k of Object.keys(normRow)) {
          if (k.includes('قسم') || k.includes('ادار') || k.includes('مركز') || k.includes('تبع') || k.includes('جه')) {
            rawDept = normRow[k];
            break;
          }
        }
        const department = removeTatweel(rawDept) || 'مركز شرطة أوباري المدينة';

        return {
          id: idx + 1,
          name,
          rank,
          job_title,
          type,
          job_number,
          financial_number,
          national_id,
          family_record,
          department,
          job_status: 'على رأس العمل',
          status: 'على رأس العمل',
          bank_name: 'الصحاري بنت بيه',
          bank_branch: 'فرع أوباري',
          account_number: '',
          basic_salary: '2200',
          blood_type: 'O+'
        };
      }).filter(m => m.name && m.name.length >= 2);

      if (normalized.length === 0) {
        alert('تعذر استخراج بيانات صالحة من الملف. يرجى التأكد من احتواء الملف على أعمدة مثل (الاسم، الرتبة، الرقم المالي أو الوظيفي).');
        setIsImporting(false);
        return;
      }

      setPendingImportData(normalized);
      setShowImportConfirmModal(true);
    } catch (err) {
      console.error('Error importing force file:', err);
      alert('حدث خطأ أثناء قراءة ومعالجة الملف: ' + (err.message || 'تأكد من صيغة الملف'));
    } finally {
      setIsImporting(false);
    }
  };

  // Confirm adding new imported force members onto the existing force (strictly preserving all old members)
  const handleConfirmReplaceForce = async () => {
    if (!pendingImportData || pendingImportData.length === 0) return;

    // Build identifier lookup to match existing records if re-imported
    const existingNatMap = new Map();
    const existingFinMap = new Map();
    const existingNameMap = new Map();

    forceMembers.forEach(m => {
      const nat = m.national_id ? String(m.national_id).replace(/\D/g, '').trim() : '';
      const fin = m.financial_number ? String(m.financial_number).replace(/\D/g, '').trim() : '';
      const nName = m.name ? normalizeArabicText(m.name) : '';

      // Only index strictly valid identifiers (never index empty, 0, or generic words!)
      if (nat && nat.length >= 8) existingNatMap.set(nat, m);
      if (fin && fin.length >= 2) existingFinMap.set(fin, m);
      if (nName && nName.length >= 5) existingNameMap.set(nName, m);
    });

    let addedCount = 0;
    let updatedCount = 0;
    // Strict requirement: NEVER delete old records. Start with 100% of existing force intact!
    const mergedList = [...forceMembers];
    const maxCurrentId = mergedList.reduce((max, m) => Math.max(max, Number(m.id) || 0), 0);

    pendingImportData.forEach(newItem => {
      const nat = newItem.national_id ? String(newItem.national_id).replace(/\D/g, '').trim() : '';
      const fin = newItem.financial_number ? String(newItem.financial_number).replace(/\D/g, '').trim() : '';
      const nName = newItem.name ? normalizeArabicText(newItem.name) : '';

      let existingMatch = null;
      if (nat && nat.length >= 8 && existingNatMap.has(nat)) {
        existingMatch = existingNatMap.get(nat);
      } else if (fin && fin.length >= 2 && existingFinMap.has(fin)) {
        existingMatch = existingFinMap.get(fin);
      } else if (nName && nName.length >= 5 && existingNameMap.has(nName)) {
        existingMatch = existingNameMap.get(nName);
      }

      if (existingMatch) {
        // Exists in old force: update any new/refreshed details while preserving original ID
        const idx = mergedList.findIndex(m => m.id === existingMatch.id);
        if (idx !== -1) {
          mergedList[idx] = {
            ...mergedList[idx],
            ...newItem,
            id: mergedList[idx].id,
            // Keep existing identifiers if new one was missing
            national_id: newItem.national_id || mergedList[idx].national_id || '',
            financial_number: newItem.financial_number || mergedList[idx].financial_number || '',
            family_record: newItem.family_record || mergedList[idx].family_record || '',
            job_number: (newItem.job_number && newItem.job_number !== 'بدون رقم مالي') ? newItem.job_number : (mergedList[idx].job_number || 'بدون رقم مالي')
          };
          updatedCount++;
        }
      } else {
        // Brand new member: strictly append onto existing force without touching old ones
        addedCount++;
        const newRecord = {
          ...newItem,
          id: maxCurrentId + addedCount
        };
        mergedList.push(newRecord);
        if (nat && nat.length >= 8) existingNatMap.set(nat, newRecord);
        if (fin && fin.length >= 2) existingFinMap.set(fin, newRecord);
        if (nName && nName.length >= 5) existingNameMap.set(nName, newRecord);
      }
    });

    setForceMembers(mergedList);
    try {
      localStorage.setItem('ubari_force_members', JSON.stringify(mergedList));
    } catch (err) {
      console.warn('LocalStorage save error:', err);
    }

    // Sync full combined list with backend API
    try {
      await apiFetch('/api/force/replace', {
        method: 'POST',
        body: JSON.stringify({ members: mergedList })
      });
    } catch (e) {
      console.warn('Backend sync failed, saved locally:', e);
    }

    setShowImportConfirmModal(false);
    setPendingImportData(null);
    if (forceFileInputRef.current) forceFileInputRef.current.value = '';

    const summaryText = `✅ تم بنجاح إضافة (${addedCount.toLocaleString('ar-LY')}) فرداً جديداً وتحديث بيانات (${updatedCount.toLocaleString('ar-LY')}) فرداً مع حفظ كافة القوة القديمة (${forceMembers.length.toLocaleString('ar-LY')} فرد) بالكامل دون حذف أي قيد! إجمالي القوة الآن: (${mergedList.length.toLocaleString('ar-LY')}) فرد.`;

    setNotificationMsg(summaryText);
    setTimeout(() => setNotificationMsg(''), 7000);
  };

  const handleCancelImport = () => {
    setShowImportConfirmModal(false);
    setPendingImportData(null);
    if (forceFileInputRef.current) forceFileInputRef.current.value = '';
  };

  // Open Profile Modal
  const handleOpenProfileModal = () => {
    if (!user) return;
    const isDir = isSecurityDirector(user);
    const currentAvatar = isDir
      ? (user.avatar || localStorage.getItem('ubari_user_avatar') || '')
      : (user.avatar || localStorage.getItem(`ubari_avatar_${user.id || user.username}`) || '');

    setProfileFormData({
      full_name: user.full_name || (isDir ? 'لواء / موسى سعد محمد البدين' : ''),
      badge_number: user.badge_number || (isDir ? 'MOI-10492' : ''),
      rank_title: user.rank_title || (isDir ? 'لواء شرطة / مدير أمن أوباري' : 'موظف مديرية أمن أوباري'),
      department: user.department || 'مديرية أمن أوباري',
      phone: user.phone || '',
      email: user.email || '',
      avatar: currentAvatar,
      current_password: '',
      new_password: '',
      confirm_password: ''
    });
    setShowProfileModal(true);
  };

  // Avatar file upload handler (auto-resized for reliable cross-device SQLite & mobile sync)
  const handleAvatarFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('حجم الصورة كبير، يرجى اختيار صورة أقل من 10 ميجابايت');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const rawDataUrl = event.target?.result;
      if (!rawDataUrl) return;
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 360;
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const w = Math.max(1, Math.round((img.width || maxDim) * scale));
          const h = Math.max(1, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            const compressed = canvas.toDataURL('image/jpeg', 0.84);
            setProfileFormData(prev => ({ ...prev, avatar: compressed || rawDataUrl }));
            return;
          }
        } catch (_) {}
        setProfileFormData(prev => ({ ...prev, avatar: rawDataUrl }));
      };
      img.onerror = () => setProfileFormData(prev => ({ ...prev, avatar: rawDataUrl }));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = async () => {
    setProfileFormData(prev => ({ ...prev, avatar: '' }));
    if (user) {
      const isDir = isSecurityDirector(user);
      if (isDir) {
        localStorage.removeItem('ubari_user_avatar');
        localStorage.setItem('ubari_director_avatar_cleared', '1');
      } else {
        localStorage.removeItem(`ubari_avatar_${user.id || user.username}`);
      }
      const updatedUser = { ...user, avatar: '' };
      setUser(updatedUser);
      localStorage.setItem('moi_user', JSON.stringify(updatedUser));
      setSystemUsers(prev => {
        const nextUsers = prev.map(u => (u.id === user.id || u.username === user.username) ? { ...u, avatar: '' } : u);
        localStorage.setItem('ubari_system_users', JSON.stringify(nextUsers));
        return nextUsers;
      });
      await executeApiMutation('/api/users/profile', {
        method: 'PUT',
        body: JSON.stringify({ id: user.id, avatar: '' })
      }).catch(() => {});
    }
  };

  // Save profile and update localStorage + backend
  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();
    const trimmedNewPass = String(profileFormData.new_password || '').trim();
    if (trimmedNewPass) {
      if (!String(profileFormData.current_password || '').trim()) {
        alert('يرجى إدخال كلمة المرور الحالية لتأكيد تغيير كلمة المرور');
        return;
      }
      if (profileFormData.new_password !== profileFormData.confirm_password) {
        alert('كلمة المرور الجديدة غير متطابقة مع تأكيد كلمة المرور');
        return;
      }
    }

    const updatedUser = {
      ...user,
      full_name: profileFormData.full_name || user.full_name,
      badge_number: profileFormData.badge_number || user.badge_number,
      rank_title: profileFormData.rank_title || user.rank_title,
      department: profileFormData.department || user.department,
      phone: profileFormData.phone,
      email: profileFormData.email,
      avatar: profileFormData.avatar || ''
    };

    const mut = await executeApiMutation('/api/users/profile', {
      method: 'PUT',
      body: JSON.stringify({
        ...profileFormData,
        id: user.id,
        userId: user.id
      })
    });
    if (!mut.offline && !mut.ok) {
      alert(mut.message || 'تعذر حفظ تحديثات الملف الشخصي والصورة في قاعدة البيانات');
      return;
    }

    if (!mut.offline && mut.json?.token) {
      setToken(mut.json.token);
      try { localStorage.setItem('moi_token', mut.json.token); } catch (_) {}
    }

    const finalUser = (!mut.offline && mut.json?.user)
      ? { ...updatedUser, ...mut.json.user, avatar: mut.json.user.avatar !== undefined ? mut.json.user.avatar : updatedUser.avatar }
      : updatedUser;

    setUser(finalUser);
    try { localStorage.setItem('moi_user', JSON.stringify(finalUser)); } catch (_) {}

    const isDir = isSecurityDirector(finalUser);
    if (isDir) {
      if (finalUser.avatar) {
        try {
          localStorage.setItem('ubari_user_avatar', finalUser.avatar);
          localStorage.removeItem('ubari_director_avatar_cleared');
        } catch (_) {}
      } else {
        localStorage.removeItem('ubari_user_avatar');
        localStorage.setItem('ubari_director_avatar_cleared', '1');
      }
    } else {
      const userKey = `ubari_avatar_${finalUser.id || finalUser.username}`;
      if (finalUser.avatar) {
        try { localStorage.setItem(userKey, finalUser.avatar); } catch (_) {}
      } else {
        localStorage.removeItem(userKey);
      }
    }

    setSystemUsers(prev => {
      const nextUsers = prev.map(u => (u.id === finalUser.id || u.username === finalUser.username) ? { ...u, ...finalUser } : u);
      try { localStorage.setItem('ubari_system_users', JSON.stringify(nextUsers)); } catch (_) {}
      return nextUsers;
    });

    setProfileFormData((prev) => ({
      ...prev,
      current_password: '',
      new_password: '',
      confirm_password: ''
    }));
    setShowProfileModal(false);
    setNotificationMsg(
      mut.offline
        ? 'تم تحديث البيانات الشخصية والصورة محلياً'
        : '✅ تم تحديث البيانات الشخصية والصورة وحفظها في قاعدة البيانات لجميع الأجهزة'
    );
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  // Filtered system users
  const filteredUsers = useMemo(() => {
    const term = userSearchTerm.trim().toLowerCase();
    return systemUsers.filter(u => {
      if (userRoleFilter !== 'all') {
        if (userRoleFilter === 'super_admin' && u.role !== 'super_admin' && u.role !== 'admin') return false;
        if (userRoleFilter === 'force_manager' && u.role !== 'force_manager') return false;
        if (userRoleFilter === 'operations_lead' && u.role !== 'operations_lead') return false;
      }
      if (!term) return true;
      return (
        (u.full_name && u.full_name.toLowerCase().includes(term)) ||
        (u.username && u.username.toLowerCase().includes(term)) ||
        (u.badge_number && u.badge_number.toLowerCase().includes(term)) ||
        (u.rank_title && u.rank_title.toLowerCase().includes(term))
      );
    });
  }, [systemUsers, userSearchTerm, userRoleFilter]);

  // Autocomplete suggestions filtered from forceMembers (قوة 2222)
  const filteredNameSuggestions = useMemo(() => {
    if (!forceMembers || forceMembers.length === 0) return [];
    const query = normalizeArabicText(newUserFormData.full_name || '');

    // If query is empty, provide first 35 personnel from the database as initial choices
    if (!query) {
      return forceMembers.slice(0, 35);
    }

    const startsWithMatches = [];
    const wordStartsMatches = [];
    const containsMatches = [];

    for (let i = 0; i < forceMembers.length; i++) {
      const m = forceMembers[i];
      if (!m.name) continue;
      const normName = normalizeArabicText(m.name);

      if (normName.startsWith(query)) {
        startsWithMatches.push(m);
      } else {
        const words = normName.split(/\s+/);
        if (words.some(w => w.startsWith(query))) {
          wordStartsMatches.push(m);
        } else if (normName.includes(query)) {
          containsMatches.push(m);
        }
      }
      if (startsWithMatches.length >= 60) break;
    }

    return [...startsWithMatches, ...wordStartsMatches, ...containsMatches].slice(0, 45);
  }, [forceMembers, newUserFormData.full_name]);

  // Handle selecting a suggested force member to auto-populate user creation fields
  const handleSelectSuggestedMember = (member) => {
    const badgeNum = member.financial_number
      ? `MOI-${member.financial_number}`
      : (member.job_number ? `MOI-${member.job_number}` : `MOI-${Math.floor(10000 + Math.random() * 90000)}`);

    const cleanNum = (member.financial_number || member.job_number || '').replace(/[^0-9]/g, '');
    const suggestedUsername = cleanNum ? `moi.${cleanNum}` : `user.${member.id || Math.floor(1000 + Math.random() * 9000)}`;

    const rank = member.job_title || (member.type === 'شرطي' ? 'ضابط شرطة' : 'موظف مدني');
    const role = member.type === 'شرطي' ? 'force_manager' : 'data_entry';
    const roleLabel = member.type === 'شرطي' ? 'مسؤول القوة العمومية والبيانات' : 'مدخل بيانات ومسؤول أرشيف';

    setNewUserFormData(prev => ({
      ...prev,
      full_name: member.name,
      badge_number: badgeNum,
      rank_title: rank,
      username: prev.username && prev.username !== 'test@example.com' && prev.username !== 'username...' ? prev.username : suggestedUsername,
      phone: member.phone || prev.phone || '',
      email: (cleanNum || member.id) ? `user.${cleanNum || member.id}@ubari.moi.gov.ly` : (prev.email || ''),
      department: member.department || 'مديرية أمن أوباري',
      role: prev.role || role,
      role_label: prev.role_label || roleLabel,
    }));

    setSelectedForcePersonnel(member);
    setShowNameSuggestions(false);
  };

  // Save new user
  const handleSaveNewUser = async (e) => {
    if (e) e.preventDefault();
    const cleanFullName = String(newUserFormData.full_name || '').trim();
    const cleanUsername = String(newUserFormData.username || '').trim();
    const cleanPassword = String(newUserFormData.password || '').trim();
    const cleanEmail = String(newUserFormData.email || '').trim();

    if (!cleanFullName || !cleanUsername || !cleanPassword) {
      alert('يرجى إدخال الاسم الكامل واسم الدخول وكلمة المرور');
      return;
    }

    const { password: _rawPass, ...userWithoutPlaintext } = newUserFormData;
    const passwordDigest = await sha256Hex(cleanPassword);

    const requestPayload = {
      ...newUserFormData,
      full_name: cleanFullName,
      username: cleanUsername,
      password: cleanPassword,
      email: cleanEmail
    };

    const mut = await executeApiMutation('/api/users', {
      method: 'POST',
      body: JSON.stringify(requestPayload)
    });

    if (!mut.offline && !mut.ok) {
      alert(mut.message || 'تعذر إنشاء المستخدم على الخادم المركزي');
      return;
    }

    let finalEntry;
    if (!mut.offline && mut.ok && mut.json?.user) {
      finalEntry = {
        ...userWithoutPlaintext,
        ...mut.json.user,
        password_sha256: passwordDigest,
        last_login: mut.json.user.last_login || 'لم يسجل دخول بعد'
      };
    } else {
      const normNewUser = normalizeArabicText(cleanUsername);
      const duplicateLocal = systemUsers.some(u => normalizeArabicText(u.username || '') === normNewUser);
      if (duplicateLocal) {
        alert('اسم المستخدم مسجل مسبقاً في هذا المتصفح، يرجى اختيار اسم دخول آخر');
        return;
      }
      finalEntry = {
        ...userWithoutPlaintext,
        full_name: cleanFullName,
        username: cleanUsername,
        email: cleanEmail,
        id: Date.now(),
        password_sha256: passwordDigest,
        last_login: 'لم يسجل دخول بعد',
        created_at: new Date().toISOString()
      };
    }

    const nextUsers = [finalEntry, ...systemUsers.filter(u => u.id !== finalEntry.id)];
    setSystemUsers(nextUsers);
    try {
      localStorage.setItem('ubari_system_users', JSON.stringify(nextUsers));
    } catch (_) { }

    setShowAddUserModal(false);
    setNewUserFormData(EMPTY_USER_FORM);
    setSelectedForcePersonnel(null);
    setShowNameSuggestions(false);
    recordLocalAuditEvent({
      username: user?.username || 'admin',
      actorFullName: user?.full_name || '',
      action: 'إضافة مستخدم وصلاحيات',
      status: 'success',
      details: `إنشاء حساب (${finalEntry.full_name} / ${finalEntry.username})${mut.offline ? ' (محلي فقط)' : ''}`
    });
    setNotificationMsg(
      mut.offline
        ? `⚠️ تم حفظ حساب (${finalEntry.full_name}) محلياً على هذا المتصفح فقط (بدون خادم متصل لن يعمل على الأجهزة الأخرى)`
        : `✅ تمت إضافة وتفعيل حساب (${finalEntry.full_name}) في قاعدة البيانات المركزية بنجاح`
    );
    setTimeout(() => setNotificationMsg(''), 5500);
  };

  // Save edited user
  const handleSaveEditUser = async (e) => {
    if (e) e.preventDefault();
    if (!editingUserData) return;

    const { password: rawEditedPassword, ...cleanEditUser } = editingUserData;
    const trimmedEditPassword = rawEditedPassword ? String(rawEditedPassword).trim() : '';
    const editedDigest = trimmedEditPassword ? await sha256Hex(trimmedEditPassword) : '';

    const mut = await executeApiMutation(`/api/users/${editingUserData.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        ...cleanEditUser,
        ...(trimmedEditPassword ? { password: trimmedEditPassword } : {})
      })
    });

    if (!mut.offline && !mut.ok) {
      alert(mut.message || 'تعذر حفظ تعديل المستخدم على الخادم المركزي');
      return;
    }

    const localUpdatedUser = {
      ...cleanEditUser,
      ...(mut.json?.user || {}),
      ...(editedDigest ? { password_sha256: editedDigest } : {})
    };

    const nextUsers = systemUsers.map(u => u.id === localUpdatedUser.id ? localUpdatedUser : u);
    setSystemUsers(nextUsers);
    try {
      localStorage.setItem('ubari_system_users', JSON.stringify(nextUsers));
    } catch (_) { }

    setShowEditUserModal(false);
    recordLocalAuditEvent({
      username: user?.username || 'admin',
      actorFullName: user?.full_name || '',
      action: 'تعديل صلاحيات مستخدم',
      status: 'success',
      details: `تحديث بيانات وصلاحيات (${editingUserData.full_name})`
    });
    setEditingUserData(null);
    setNotificationMsg(
      mut.offline
        ? `⚠️ تم تحديث بيانات (${editingUserData.full_name}) محلياً على هذا المتصفح فقط`
        : `✅ تم تحديث بيانات وصلاحيات (${editingUserData.full_name}) بنجاح`
    );
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  const handleToggleUserStatus = async (id) => {
    const userToToggle = systemUsers.find(u => u.id === id);
    if (!userToToggle) return;
    if (id === 1) {
      alert('لا يمكن تجميد الحساب القيادي الرئيسي للمنظومة');
      return;
    }
    const newStatus = userToToggle.status === 'active' ? 'suspended' : 'active';
    const mut = await executeApiMutation(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus })
    });
    if (!mut.offline && !mut.ok) {
      alert(mut.message || 'تعذر تغيير حالة الحساب على الخادم');
      return;
    }

    const nextUsers = systemUsers.map(u => u.id === id ? { ...u, status: newStatus } : u);
    setSystemUsers(nextUsers);
    try { localStorage.setItem('ubari_system_users', JSON.stringify(nextUsers)); } catch (_) { }

    setNotificationMsg(`تم ${newStatus === 'active' ? 'تنشيط' : 'تعليق'} حساب (${userToToggle.full_name}) بنجاح`);
    setTimeout(() => setNotificationMsg(''), 4000);
  };

  // View User Security Dossier
  const handleOpenViewModal = (targetUser) => {
    setViewingUserData(targetUser);
    setShowViewUserModal(true);
  };

  // Jump from View to Edit
  const handleEditFromView = (targetUser) => {
    setShowViewUserModal(false);
    setEditingUserData({ ...targetUser });
    setShowEditUserModal(true);
  };

  // Open Delete Confirmation Modal
  const handleOpenDeleteModal = (targetUser) => {
    if (targetUser.id === 1) {
      setNotificationMsg('تنبيه أمني: الحساب القيادي الرئيسي للمنظومة محمي من الحذف');
      setTimeout(() => setNotificationMsg(''), 4000);
      return;
    }
    setUserToDelete(targetUser);
    setShowDeleteUserModal(true);
  };

  // Confirm and Execute User Deletion (Real Deletion in SQLite & State)
  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;
    const { id, full_name } = userToDelete;
    const mut = await executeApiMutation(`/api/users/${id}`, { method: 'DELETE' });
    if (!mut.offline && !mut.ok) {
      alert(mut.message || 'تعذر حذف المستخدم من قاعدة البيانات المركزية');
      return;
    }

    const nextUsers = systemUsers.filter(u => u.id !== id);
    setSystemUsers(nextUsers);
    try { localStorage.setItem('ubari_system_users', JSON.stringify(nextUsers)); } catch (_) { }

    setShowDeleteUserModal(false);
    recordLocalAuditEvent({
      username: user?.username || 'admin',
      actorFullName: user?.full_name || '',
      action: 'حذف مستخدم',
      status: 'success',
      details: `حذف الحساب (${full_name})`
    });
    setUserToDelete(null);
    setNotificationMsg(
      mut.offline
        ? `⚠️ تم حذف حساب (${full_name}) محلياً على هذا المتصفح فقط`
        : `✅ تم حذف حساب (${full_name}) نهائياً من قاعدة البيانات وإلغاء صلاحياته`
    );
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  const userSelection = useBulkSelection();

  const deletableVisibleUserIds = useMemo(() => {
    return (filteredUsers || [])
      .filter((u) => u.id !== 1 && String(u.username || '').toLowerCase() !== 'admin' && u.id !== user?.id)
      .map((u) => u.id);
  }, [filteredUsers, user]);

  const handleBulkDeleteUsers = async () => {
    const ids = userSelection.selectedIds.filter(
      (id) => id !== 1 && id !== user?.id
    );
    if (!ids.length) return;
    if (!window.confirm(`هل أنت متأكد من حذف عدد (${ids.length}) حسابات مستخدمين نهائياً من قاعدة البيانات؟`)) return;
    userSelection.setIsBulkDeleting(true);
    const { deletedIds, failed } = await executeBulkDelete({
      ids,
      getUrl: (id) => `/api/users/${id}`
    });
    userSelection.setIsBulkDeleting(false);
    if (deletedIds.length > 0) {
      const deletedSet = new Set(deletedIds);
      const nextUsers = systemUsers.filter((u) => !deletedSet.has(u.id));
      setSystemUsers(nextUsers);
      try { localStorage.setItem('ubari_system_users', JSON.stringify(nextUsers)); } catch (_) { }
      userSelection.clearSelection();
      recordLocalAuditEvent({
        username: user?.username || 'admin',
        actorFullName: user?.full_name || '',
        action: 'حذف مستخدمين متعددين',
        status: 'success',
        details: `حذف عدد (${deletedIds.length}) حسابات`
      });
    }
    if (failed.length > 0) {
      setNotificationMsg(`⚠️ تم حذف ${deletedIds.length} وتعذر حذف ${failed.length}: ${failed[0].message}`);
    } else {
      setNotificationMsg(`✅ تم حذف (${deletedIds.length}) حسابات بنجاح من قاعدة البيانات`);
    }
    setTimeout(() => setNotificationMsg(''), 4500);
  };

  // Helper to format friendly Arabic date for compact single-line display
  const formatFriendlyDate = (dateStr) => {
    if (!dateStr) return 'مؤخراً';
    if (dateStr.includes('الآن') || dateStr.includes('اليوم')) return dateStr;
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('ar-LY', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return dateStr;
    }
  };

  // Render Module Content Based on Active Section
  const renderContent = () => {
    // Access permission guard
    const engineerAccess = isSystemEngineer(user);
    const readOnlyDirector = isReadOnlyDirector(user);
    const isSuper = !readOnlyDirector && (user?.role === 'system_engineer' || user?.role === 'super_admin' || user?.role === 'admin' || engineerAccess || user?.username === 'admin' || user?.id === 1 || (Array.isArray(user?.allowed_sections) && user.allowed_sections.includes('all')));
    const isRestrictedEngineerSection = activeSection === 'monitoring' || activeSection === 'backup';
    const isAllowed = (isRestrictedEngineerSection ? engineerAccess : (isSuper || activeSection === 'profile' || userAllowedSections.some(s => s.id === activeSection)));
    if (!isAllowed) {
      return (
        <div style={{ textAlign: 'center', padding: '60px 20px', background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', margin: '20px 0' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Lock size={32} />
          </div>
          <h2 style={{ color: '#0a192f', fontSize: '20px', marginBottom: '8px' }}>غير مصرح بالدخول لهذا القسم</h2>
          <p style={{ color: '#64748b', fontSize: '14px', maxWidth: '450px', margin: '0 auto 20px' }}>
            حسابك الحالي لا يمتلك صلاحية الوصول إلى هذا القسم. يرجى مراجعة إدارة المنظومة أو الانتقال إلى الأقسام المصرح لك بها.
          </p>
          {userAllowedSections.length > 0 && (
            <button
              type="button"
              className="btn-toolbar-save"
              onClick={() => setActiveSection(userAllowedSections[0].id)}
            >
              الانتقال إلى {userAllowedSections[0].name}
            </button>
          )}
        </div>
      );
    }

    if (activeSection === 'profile') {
      return (
        <div className="officer-profile-page-view">
          {/* Header */}
          <div className="module-view-header">
            <div className="module-title-box">
              <div className="title-gold-bar" />
              <div>
                <h1>الملف الشخصي والبيانات القيادية للضابط</h1>
                <span>مديرية أمن أوباري | بطاقة الهوية الرسمية وإعدادات الحساب والصورة الشخصية</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn-toolbar-save"
                onClick={handleOpenProfileModal}
              >
                <Settings size={16} />
                <span>فتح نافذة الإعدادات السريعة</span>
              </button>
            </div>
          </div>

          <div className="profile-page-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 360px) 1fr', gap: '24px', alignItems: 'start' }}>
            {/* Right Card: Officer Identity & Avatar Upload Card */}
            <div className="profile-sidebar-card" style={{ background: '#ffffff', borderRadius: '18px', padding: '24px', border: '1px solid #e2e8f0', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
              <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                <div style={{
                  width: '120px',
                  height: '120px',
                  borderRadius: '50%',
                  margin: '0 auto 16px',
                  background: 'linear-gradient(135deg, #0a192f 0%, #1e3a8a 100%)',
                  border: '4px solid #d4af37',
                  boxShadow: '0 8px 24px rgba(10, 25, 47, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '46px',
                  fontWeight: 900,
                  color: '#ffffff',
                  overflow: 'hidden',
                  position: 'relative'
                }}>
                  {user.avatar ? (
                    <img src={user.avatar} alt="صورة الضابط" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span>{user.full_name ? user.full_name.charAt(0) : 'م'}</span>
                  )}
                </div>

                <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#0a192f', margin: '0 0 6px' }}>{user.full_name || 'سيادة اللواء / موسى سعد محمد البدين'}</h2>
                <p style={{ fontSize: '13px', color: '#1e3a8a', fontWeight: 700, margin: '0 0 12px' }}>{user.rank_title || 'لواء شرطة / رئيس مركز العمليات والتحكم'}</p>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '18px' }}>
                  <span style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '4px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: 800 }}>
                    ● نشط ومصرح
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <label className="btn-upload-file" style={{ width: '100%', justifyContent: 'center' }}>
                    <Camera size={16} />
                    <span>تغيير / رفع صورة رسمية</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={handleAvatarFileChange}
                    />
                  </label>
                  {user.avatar && (
                    <button
                      type="button"
                      className="btn-remove-avatar"
                      style={{ width: '100%', justifyContent: 'center' }}
                      onClick={handleRemoveAvatar}
                    >
                      <Trash2 size={15} />
                      <span>إزالة الصورة الشخصية</span>
                    </button>
                  )}
                </div>
              </div>

              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '12.5px' }}>
                  <span style={{ color: '#64748b' }}>التبعية الرسمية:</span>
                  <strong style={{ color: '#0a192f' }}>{user.department || 'غرفة العمليات المركزية والتحكم'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '12.5px' }}>
                  <span style={{ color: '#64748b' }}>الهاتف المعتمد:</span>
                  <strong style={{ color: '#0a192f' }}>{user.phone || '091-2345678'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                  <span style={{ color: '#64748b' }}>مستوى التفويض:</span>
                  <strong style={{ color: '#d97706' }}>صلاحيات سيادية شاملة</strong>
                </div>
              </div>
            </div>

            {/* Left Card: Full Form to edit details directly */}
            <div className="profile-main-form-card" style={{ background: '#ffffff', borderRadius: '18px', padding: '28px', border: '1px solid #e2e8f0', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
              <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '16px', marginBottom: '22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0a192f', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={20} color="#1d4ed8" />
                  <span>تحديث البيانات القيادية وحساب الدخول</span>
                </h3>
                <span style={{ fontSize: '12px', color: '#059669', background: '#ecfdf5', padding: '4px 10px', borderRadius: '6px', fontWeight: 700 }}>
                  حساب معتمد ومؤمن (AES-256)
                </span>
              </div>

              <form onSubmit={handleSaveProfile}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px', marginBottom: '20px' }}>
                  <div className="input-field-group">
                    <label>الاسم الكامل والرسمي</label>
                    <input
                      type="text"
                      value={profileFormData.full_name || user.full_name}
                      onChange={(e) => setProfileFormData({ ...profileFormData, full_name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="input-field-group">
                    <label>الرتبة والصفة القيادية</label>
                    <input
                      type="text"
                      value={profileFormData.rank_title || user.rank_title}
                      onChange={(e) => setProfileFormData({ ...profileFormData, rank_title: e.target.value })}
                    />
                  </div>

                  <div className="input-field-group">
                    <label>الإدارة / التبعية الأمنية</label>
                    <input
                      type="text"
                      value={profileFormData.department || user.department}
                      onChange={(e) => setProfileFormData({ ...profileFormData, department: e.target.value })}
                    />
                  </div>

                  <div className="input-field-group">
                    <label>رقم الهاتف المعتمد</label>
                    <input
                      type="text"
                      value={profileFormData.phone || user.phone}
                      onChange={(e) => setProfileFormData({ ...profileFormData, phone: e.target.value })}
                      placeholder="091-XXXXXXX"
                    />
                  </div>
                </div>

                {/* Password Section */}
                <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0', marginBottom: '22px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#0a192f', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Key size={16} />
                    <span>تغيير كلمة المرور الرسمية (اختياري)</span>
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                    <div className="input-field-group">
                      <label>كلمة المرور الحالية</label>
                      <input
                        type="password"
                        value={profileFormData.current_password}
                        onChange={(e) => setProfileFormData({ ...profileFormData, current_password: e.target.value })}
                        placeholder="مطلوبة عند تغيير كلمة المرور"
                        autoComplete="current-password"
                      />
                    </div>
                    <div className="input-field-group">
                      <label>كلمة المرور الجديدة</label>
                      <input
                        type="password"
                        value={profileFormData.new_password}
                        onChange={(e) => setProfileFormData({ ...profileFormData, new_password: e.target.value })}
                        placeholder="اتركها فارغة لعدم التغيير"
                        autoComplete="new-password"
                      />
                    </div>
                    <div className="input-field-group">
                      <label>تأكيد كلمة المرور الجديدة</label>
                      <input
                        type="password"
                        value={profileFormData.confirm_password}
                        onChange={(e) => setProfileFormData({ ...profileFormData, confirm_password: e.target.value })}
                        placeholder="أعد إدخال كلمة المرور"
                        autoComplete="new-password"
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '12px' }}>
                  <button type="submit" className="btn-toolbar-save" style={{ padding: '12px 24px', fontSize: '14px' }}>
                    <Save size={18} />
                    <span>حفظ وتحديث الملف الشخصي</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === 'operations') {
      return <OperationsSection forceMembers={forceMembers} user={user} />;
    }

    if (activeSection === 'decisions') {
      return <DecisionsSection user={user} />;
    }

    if (activeSection === 'force') {
      return (
        <ForceSection
          forceMembers={forceMembers}
          setForceMembers={setForceMembers}
          onTriggerImport={handleTriggerForceImport}
          isImporting={isImporting}
          onOpenPreview={handleOpenPreview}
          notificationMsg={notificationMsg}
          setNotificationMsg={setNotificationMsg}
          externalEditingMember={externalEditingMember}
          clearExternalEditingMember={() => setExternalEditingMember(null)}
          onOpenInquiry={() => {
            fetchForceFromServer(true);
            setShowInquiryModal(true);
          }}
          onSyncForce={fetchForceFromServer}
        />
      );
    }

    if (activeSection === 'departments') {
      return <DepartmentsSection forceMembers={forceMembers} />;
    }

    if (activeSection === 'dashboard') {
      return (
        <DashboardSection
          user={user}
          forceMembers={forceMembers}
          setForceMembers={setForceMembers}
          setActiveSection={setActiveSection}
          onTriggerImport={handleTriggerForceImport}
        />
      );
    }

    if (activeSection === 'vehicles') {
      return <VehiclesSection user={user} forceMembers={forceMembers} />;
    }

    if (activeSection === 'fuel') {
      return <FuelSection user={user} forceMembers={forceMembers} />;
    }

    if (activeSection === 'weapons') {
      return <WeaponsSection user={user} forceMembers={forceMembers} />;
    }

    if (activeSection === 'leaves') {
      return <LeavesSection forceMembers={forceMembers} setForceMembers={setForceMembers} user={user} />;
    }

    if (activeSection === 'clinic') {
      return <ClinicSection forceMembers={forceMembers} user={user} />;
    }

    if (activeSection === 'penalties') {
      return <PenaltiesSection forceMembers={forceMembers} user={user} />;
    }

    if (activeSection === 'mail') {
      return <MailSection user={user} forceMembers={forceMembers} />;
    }

    if (activeSection === 'referred') {
      return <ReferredMailSection user={user} />;
    }

    if (activeSection === 'letters') {
      return <TemplatesSection user={user} forceMembers={forceMembers} />;
    }

    if (activeSection === 'monitoring') {
      return isSystemEngineer(user) ? <MonitoringSection user={user} onNavigateSection={setActiveSection} /> : null;
    }

    if (activeSection === 'backup') {
      return isSystemEngineer(user) ? <BackupSection user={user} /> : null;
    }

    if (activeSection === 'user_management') {
      return (
        <div className="users-management-view">
          {/* Module View Header */}
          <div className="module-view-header">
            <div className="module-title-box">
              <div className="title-gold-bar" />
              <div>
                <h1>إدارة المستخدمين والصلاحيات</h1>
                <span>مديرية أمن أوباري | منظومة التحكم في الحسابات والأدوار الأمنية</span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="btn-toolbar-excel"
                onClick={() => {
                  const headers = ['الاسم الكامل', 'اسم الدخول', 'الرتبة والوظيفة', 'الصلاحية', 'الحالة', 'الهاتف'];
                  const rows = filteredUsers.map(u => [
                    `"${u.full_name}"`,
                    `"${u.username}"`,
                    `"${u.rank_title}"`,
                    `"${u.role_label || u.role}"`,
                    `"${u.status === 'active' ? 'نشط ومصرح' : 'معلق'}"`,
                    `"${u.phone || ''}"`
                  ]);
                  const csv = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `سجل_مستخدمي_المنظومة_${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <FileSpreadsheet size={16} />
                <span>تصدير كشف المستخدمين</span>
              </button>

              <button
                type="button"
                className="btn-toolbar-print"
                onClick={() => window.print()}
              >
                <Printer size={16} />
                <span>طباعة الكشف</span>
              </button>

              <button
                type="button"
                className="btn-official-primary"
                onClick={() => {
                  setNewUserFormData(EMPTY_USER_FORM);
                  setSelectedForcePersonnel(null);
                  setShowNameSuggestions(false);
                  setShowAddUserModal(true);
                }}
              >
                <span className="btn-icon-wrapper">
                  <UserPlus size={15} strokeWidth={2.6} />
                </span>
                <span>إضافة مستخدم جديد</span>
              </button>
            </div>
          </div>

          {/* Honest warning & remote server link trigger when running in unlinked browser-only mode */}
          {!String(token || '').startsWith('eyJ') && (
            <div style={{
              background: '#fffbeb',
              border: '1.5px solid #f59e0b',
              borderRadius: '12px',
              padding: '12px 16px',
              marginBottom: '16px',
              color: '#92400e',
              fontSize: '12.5px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              lineHeight: 1.7
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                <AlertCircle size={18} style={{ color: '#d97706', flexShrink: 0 }} />
                <span>
                  {getServerBaseUrl()
                    ? `تم تسجيل الدخول بوضع محلي رغم وجود رابط خادم (${getServerBaseUrl()}). أعد تسجيل الدخول لتفعيل المزامنة المركزية.`
                    : 'وضع العرض الثابت بدون خادم: أي إضافة أو حذف هنا يُحفظ في متصفح هذا الجهاز فقط. للمزامنة الكاملة عبر جميع الأجهزة من GitHub Pages، اربط رابط الخادم المركزي HTTPS (مثل Tailscale Funnel أو Cloudflare Tunnel) أو افتح المنظومة عبر عنوان الخادم المحلي.'}
                </span>
              </div>
              <button
                type="button"
                onClick={promptConfigureServerUrl}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d97706',
                  background: '#ffffff',
                  color: '#92400e',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                {getServerBaseUrl() ? 'تعديل رابط الخادم' : 'ربط الخادم المركزي للمزامنة'}
              </button>
            </div>
          )}

          {/* User Stats Grid */}
          <div className="stats-summary-grid">
            <div className="stat-box-card" onClick={() => setUserRoleFilter('all')} style={{ cursor: 'pointer' }}>
              <div className="stat-box-icon" style={{ background: '#eff6ff', color: '#1e3a8a' }}>
                <Users size={22} />
              </div>
              <div className="stat-box-content">
                <h3>{systemUsers.length}</h3>
                <p>إجمالي مستخدمي المنظومة</p>
              </div>
            </div>

            <div className="stat-box-card" onClick={() => setUserRoleFilter('super_admin')} style={{ cursor: 'pointer' }}>
              <div className="stat-box-icon" style={{ background: '#fef3c7', color: '#b45309' }}>
                <ShieldCheck size={22} />
              </div>
              <div className="stat-box-content">
                <h3>{systemUsers.filter(u => u.role === 'super_admin' || u.role === 'admin').length}</h3>
                <p>الحسابات القيادية والإشرافية</p>
              </div>
            </div>

            <div className="stat-box-card" onClick={() => setUserRoleFilter('force_manager')} style={{ cursor: 'pointer' }}>
              <div className="stat-box-icon" style={{ background: '#f0fdf4', color: '#15803d' }}>
                <UserCheck size={22} />
              </div>
              <div className="stat-box-content">
                <h3>{systemUsers.filter(u => u.role === 'force_manager' || u.role === 'operations_lead').length}</h3>
                <p>ضباط العمليات والقوة العمومية</p>
              </div>
            </div>

            <div className="stat-box-card">
              <div className="stat-box-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                <CheckCircle2 size={22} />
              </div>
              <div className="stat-box-content">
                <h3>{systemUsers.filter(u => u.status === 'active').length} / {systemUsers.length}</h3>
                <p>الحسابات النشطة والمحمية</p>
              </div>
            </div>
          </div>

          {/* Users Table Card */}
          <div className="table-panel-card">
            {/* Search and Filters */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              marginBottom: '18px',
              flexWrap: 'wrap'
            }}>
              <div className="table-search-box">
                <Search size={18} />
                <input
                  type="text"
                  placeholder="...بحث باسم المستخدم، الاسم الكامل، أو الرتبة"
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`filter-pill-btn ${userRoleFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setUserRoleFilter('all')}
                >
                  الكل ({systemUsers.length})
                </button>
                <button
                  type="button"
                  className={`filter-pill-btn ${userRoleFilter === 'super_admin' ? 'active' : ''}`}
                  onClick={() => setUserRoleFilter('super_admin')}
                >
                  القيادة العامة
                </button>
                <button
                  type="button"
                  className={`filter-pill-btn ${userRoleFilter === 'force_manager' ? 'active' : ''}`}
                  onClick={() => setUserRoleFilter('force_manager')}
                >
                  القوة العمومية
                </button>
                <button
                  type="button"
                  className={`filter-pill-btn ${userRoleFilter === 'operations_lead' ? 'active' : ''}`}
                  onClick={() => setUserRoleFilter('operations_lead')}
                >
                  العمليات
                </button>
              </div>
            </div>

            <BulkSelectionBar
              selectedCount={userSelection.selectedCount}
              visibleCount={deletableVisibleUserIds.length}
              allVisibleSelected={userSelection.areAllVisibleSelected(deletableVisibleUserIds)}
              onToggleSelectAll={() => userSelection.toggleAllVisible(deletableVisibleUserIds)}
              onClearSelection={userSelection.clearSelection}
              onDeleteSelected={handleBulkDeleteUsers}
              isDeleting={userSelection.isBulkDeleting}
              entityLabel="مستخدم"
            />

            {/* Users Table */}
            <div className="moi-table-container">
              <table className="moi-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }} title="تحديد الحسابات القابلة للحذف">
                      <input
                        type="checkbox"
                        checked={userSelection.areAllVisibleSelected(deletableVisibleUserIds)}
                        onChange={() => userSelection.toggleAllVisible(deletableVisibleUserIds)}
                        disabled={deletableVisibleUserIds.length === 0}
                        style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                      />
                    </th>
                    <th>المستخدم والصفة</th>
                    <th>اسم الدخول</th>
                    <th>مستوى الصلاحية</th>
                    <th>الأقسام المخولة</th>
                    <th>الحالة</th>
                    <th>آخر نشاط</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isProtectedUser = u.id === 1 || String(u.username || '').toLowerCase() === 'admin' || u.id === user?.id;
                    return (
                    <tr
                      key={u.id}
                      style={{ backgroundColor: userSelection.isSelected(u.id) ? '#fef2f2' : undefined }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          disabled={isProtectedUser}
                          checked={!isProtectedUser && userSelection.isSelected(u.id)}
                          onChange={() => userSelection.toggleItem(u.id)}
                          title={isProtectedUser ? 'حساب محمي من الحذف الجماعي' : `تحديد ${u.full_name}`}
                          style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: isProtectedUser ? 'not-allowed' : 'pointer' }}
                        />
                      </td>
                      <td>
                        <div className="table-user-cell">
                          <div className="user-table-avatar">
                            {u.avatar ? (
                              <img src={u.avatar} alt={u.full_name} className="user-avatar-img" />
                            ) : (
                              <span>{u.full_name ? u.full_name.charAt(0) : 'ض'}</span>
                            )}
                          </div>
                          <div className="table-user-meta">
                            <span className="user-name">{u.full_name}</span>
                            <span className="user-rank">{u.rank_title}</span>
                          </div>
                        </div>
                      </td>
                      <td style={{ direction: 'ltr', textAlign: 'right' }}>
                        <code style={{ background: '#f1f5f9', padding: '3px 8px', borderRadius: '5px', fontSize: '12px', color: '#0f172a', whiteSpace: 'nowrap' }}>{u.username}</code>
                      </td>
                      <td>
                        <span className={`role-badge ${u.role}`} style={{ whiteSpace: 'nowrap' }}>
                          {u.role_label || u.role}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
                          {u.allowed_sections && u.allowed_sections.includes('all') ? (
                            <span className="section-pill-badge all">كافة أقسام المنظومة (شامل)</span>
                          ) : (
                            <>
                              {u.allowed_sections && u.allowed_sections.slice(0, 2).map(secId => {
                                const sec = SECTIONS.find(s => s.id === secId);
                                return (
                                  <span key={secId} className="section-pill-badge">
                                    {sec ? sec.name : secId}
                                  </span>
                                );
                              })}
                              {u.allowed_sections && u.allowed_sections.length > 2 && (
                                <span
                                  className="section-pill-badge"
                                  style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 800 }}
                                  title={u.allowed_sections.map(id => SECTIONS.find(s => s.id === id)?.name || id).join('، ')}
                                >
                                  +{u.allowed_sections.length - 2} أقسام
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`status-pill ${u.status === 'active' ? 'active' : 'suspended'}`} style={{ whiteSpace: 'nowrap' }}>
                          {u.status === 'active' ? 'نشط ومصرح' : 'معلق مؤقتاً'}
                        </span>
                      </td>
                      <td style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                        {formatFriendlyDate(u.last_login)}
                      </td>
                      <td>
                        <div className="table-actions-container">
                          {/* زر العرض والاطلاع على الصلاحيات */}
                          <button
                            type="button"
                            className="btn-moi-action btn-moi-view"
                            onClick={() => handleOpenViewModal(u)}
                            title="عرض الملف الأمني والصلاحيات"
                          >
                            <Eye size={15} />
                            <span>عرض</span>
                          </button>

                          {/* زر التعديل وتحديث الصلاحيات */}
                          <button
                            type="button"
                            className="btn-moi-action btn-moi-edit"
                            onClick={() => {
                              setEditingUserData({ ...u });
                              setShowEditUserModal(true);
                            }}
                            title="تعديل البيانات ومستوى الصلاحية"
                          >
                            <Edit size={15} />
                            <span>تعديل</span>
                          </button>

                          {/* زر الحذف أو الشارة المحمية */}
                          {u.id !== 1 ? (
                            <button
                              type="button"
                              className="btn-moi-action btn-moi-delete"
                              onClick={() => handleOpenDeleteModal(u)}
                              title="حذف الحساب وإلغاء الصلاحيات"
                            >
                              <Trash2 size={15} />
                              <span>حذف</span>
                            </button>
                          ) : (
                            <span className="protected-commander-pill" title="حساب القيادة العامة محمي من الحذف">
                              <Lock size={13} />
                              <span>محمي</span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    // Default fallback to Dashboard
    return (
      <DashboardSection
        user={user}
        forceMembers={forceMembers}
        setForceMembers={setForceMembers}
        setActiveSection={setActiveSection}
        onTriggerImport={handleTriggerForceImport}
      />
    );
  };

  // If user is authenticated, render Main Dashboard Shell
  if (user) {
    return (
      <div className="dashboard-container">
        {/* Hidden File Input for Force Import (.xlsx, .xls, .csv, .json) */}
        <input
          type="file"
          ref={forceFileInputRef}
          accept=".xlsx, .xls, .csv, .json"
          style={{ display: 'none' }}
          onChange={handleForceFileChange}
        />

        {/* Categorized Sidebar Navigation */}
        <SidebarNav
          sections={userAllowedSections}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          user={user}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          onOpenProfileModal={handleOpenProfileModal}
        />

        {/* Main View Area */}
        <main className="dashboard-main">
          {/* Clean Streamlined Top Navigation Bar */}
          <header className="dashboard-topbar">
            <div className="topbar-right">
              <button
                className="mobile-menu-btn"
                onClick={() => setIsMobileMenuOpen(true)}
                aria-label="فتح القائمة"
              >
                <Menu size={20} />
              </button>

              {/* Active Section Breadcrumb */}
              {(() => {
                const currentSec = SECTIONS.find(s => s.id === activeSection) || SECTIONS[0];
                const IconComp = currentSec.icon;
                return (
                  <div className="topbar-breadcrumb-box">
                    <div className="topbar-breadcrumb-icon">
                      <IconComp size={19} />
                    </div>
                    <span className="topbar-breadcrumb-title">{currentSec.name}</span>
                  </div>
                );
              })()}
            </div>

            <div className="topbar-left">
              {/* Officer Profile Tab & Photo */}
              <button
                type="button"
                className="topbar-profile-btn"
                onClick={handleOpenProfileModal}
                title="الملف الشخصي وإعدادات الحساب - انقر لتعديل بياناتك ورفع صورتك"
              >
                <div className="topbar-avatar-circle" style={{ width: '40px', height: '40px', fontSize: '17px' }}>
                  {user.avatar ? (
                    <img src={user.avatar} alt="صورة المستخدم" className="topbar-avatar-img" />
                  ) : (
                    <span>{user.full_name ? user.full_name.charAt(0) : 'م'}</span>
                  )}
                </div>
                <div className="topbar-profile-info">
                  <span className="topbar-profile-name" style={{ fontSize: '14px' }}>{user.full_name || 'سيادة اللواء / موسى سعد محمد البدين'}</span>
                  <span className="topbar-profile-sub" style={{ fontSize: '11.5px', whiteSpace: 'nowrap' }}>الملف الشخصي والإعدادات</span>
                </div>
                <Settings size={16} style={{ color: '#64748b', flexShrink: 0 }} />
              </button>

              {/* Isolated Live Topbar Clock (no root App re-renders) */}
              <LiveTopbarClock />

              {/* Director-Only System Monitoring Notifications Bell */}
              <DirectorNotificationsBell
                user={user}
                onOpenMonitoring={() => setActiveSection('monitoring')}
                onNavigateSection={(secId) => setActiveSection(secId)}
              />

              {/* Quick Access: Employee Self-Service Inquiry Portal */}
              <button
                type="button"
                className="topbar-inquiry-btn"
                onClick={() => {
                  fetchForceFromServer(true);
                  setShowInquiryModal(true);
                }}
                title="بوابة استعلام وتحديث بيانات الموظفين والمنتسبين"
              >
                <Search size={15} />
                <span>استعلام المنتسبين</span>
              </button>

              <button onClick={handleLogout} className="logout-btn" title="تسجيل الخروج">
                <LogOut size={17} />
                <span>خروج</span>
              </button>
            </div>
          </header>

          {/* Clear non-silent alert when device is not connected to central SQLite server */}
          {(!serverSyncLive || !String(token || '').startsWith('eyJ')) && (
            <div style={{
              margin: '12px 24px 0',
              padding: '10px 16px',
              background: '#fef2f2',
              border: '1.5px solid #fecaca',
              borderRadius: '10px',
              color: '#991b1b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              fontSize: '13px',
              fontWeight: 700
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={17} color="#dc2626" />
                <span>
                  {!String(token || '').startsWith('eyJ')
                    ? 'تنبيه المزامنة: تم تسجيل الدخول محلياً دون خادم مركزي؛ التعديلات والحذف لن تنتقل للأجهزة الأخرى حتى إعادة تسجيل الدخول على الخادم.'
                    : 'تنبيه المزامنة: تعذر الاتصال بالخادم المركزي حالياً؛ قد لا تظهر تعديلات الأجهزة الأخرى حتى استعادة الاتصال.'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={async () => {
                    const info = await ensureLiveServerUrl(true);
                    if (info?.connected) {
                      setServerSyncLive(true);
                      if (!String(token || '').startsWith('eyJ')) {
                        handleLogout();
                        setShowAdminLogin(true);
                        setErrorMessage('تم اكتشاف الخادم المركزي بنجاح. يرجى تسجيل الدخول الآن لتفعيل المزامنة الفورية.');
                      } else {
                        await fetchForceFromServer(false);
                      }
                    } else {
                      promptConfigureServerUrl();
                    }
                  }}
                  style={{
                    background: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    padding: '6px 12px',
                    borderRadius: '7px',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  إعادة الربط والمزامنة الآن
                </button>
              </div>
            </div>
          )}

          {/* Dynamic Module View */}
          <div className={`dashboard-content${isReadOnlyDirector(user) ? ' moi-readonly-view' : ''}`}>
            {isReadOnlyDirector(user) && (
              <div
                style={{
                  marginBottom: '14px',
                  padding: '10px 16px',
                  borderRadius: '11px',
                  background: 'linear-gradient(135deg, #0a192f 0%, #1e3a8a 100%)',
                  color: '#ffffff',
                  borderRight: '4px solid #d4af37',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  fontSize: '13px',
                  fontWeight: 700
                }}
              >
                <span>حساب سيادة مدير الأمن — صلاحية المشاهدة والمتابعة القيادية فقط (للقراءة فقط) مع وصول كافة الإشعارات الفورية</span>
                <span style={{ color: '#facc15', fontSize: '12px' }}>عرض وطباعة فقط</span>
              </div>
            )}
            <Suspense fallback={<div style={{ padding: '48px', textAlign: 'center', fontWeight: 700, color: '#1e3a8a' }}>جارٍ تحميل القسم...</div>}>
              {renderContent()}
            </Suspense>
          </div>
        </main>

        {/* User Profile & Settings Modal */}
        {showProfileModal && (
          <div className="moi-modal-overlay" onClick={() => setShowProfileModal(false)}>
            <div className="moi-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="moi-modal-header">
                <h3>
                  <Settings size={20} />
                  <span>إعدادات المستخدم والملف الشخصي القيادي</span>
                </h3>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={() => setShowProfileModal(false)}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveProfile}>
                <div className="moi-modal-body">
                  {/* Photo Upload Zone */}
                  <div className="avatar-upload-container">
                    <div className="avatar-preview-circle">
                      {profileFormData.avatar ? (
                        <img src={profileFormData.avatar} alt="معاينة الصورة" />
                      ) : (
                        <span>{profileFormData.full_name ? profileFormData.full_name.charAt(0) : 'م'}</span>
                      )}
                    </div>
                    <div className="avatar-upload-info">
                      <h4>الصورة الشخصية للضابط</h4>
                      <p>قم برفع صورة رسمية لتظهر في الشريط الجانبي والترويسة وبطاقة التعريف (JPG, PNG, WEBP)</p>
                      <div className="avatar-upload-actions">
                        <label className="btn-upload-file">
                          <Camera size={16} />
                          <span>رفع صورة جديدة</span>
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={handleAvatarFileChange}
                          />
                        </label>
                        {profileFormData.avatar && (
                          <button
                            type="button"
                            className="btn-remove-avatar"
                            onClick={handleRemoveAvatar}
                          >
                            <Trash2 size={15} />
                            <span>إزالة الصورة</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Personal & Official Details */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                    <div className="input-field-group">
                      <label>الاسم الكامل والرتبة الرسمية</label>
                      <input
                        type="text"
                        value={profileFormData.full_name}
                        onChange={(e) => setProfileFormData({ ...profileFormData, full_name: e.target.value })}
                        required
                      />
                    </div>

                    <div className="input-field-group">
                      <label>الرتبة والصفة الوظيفية</label>
                      <input
                        type="text"
                        value={profileFormData.rank_title}
                        onChange={(e) => setProfileFormData({ ...profileFormData, rank_title: e.target.value })}
                      />
                    </div>

                    <div className="input-field-group">
                      <label>الجهة / الإدارة التابعة</label>
                      <input
                        type="text"
                        value={profileFormData.department}
                        onChange={(e) => setProfileFormData({ ...profileFormData, department: e.target.value })}
                      />
                    </div>

                    <div className="input-field-group">
                      <label>رقم الهاتف المعتمد</label>
                      <input
                        type="text"
                        value={profileFormData.phone}
                        onChange={(e) => setProfileFormData({ ...profileFormData, phone: e.target.value })}
                        placeholder="091-XXXXXXX"
                      />
                    </div>
                  </div>

                  {/* Security & Password */}
                  <div style={{
                    background: '#f8fafc',
                    borderRadius: '12px',
                    padding: '16px',
                    border: '1px solid #e2e8f0',
                    marginTop: '8px'
                  }}>
                    <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#0a192f', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Key size={16} />
                      <span>تغيير كلمة المرور (اختياري)</span>
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                      <div className="input-field-group">
                        <label>كلمة المرور الحالية</label>
                        <input
                          type="password"
                          value={profileFormData.current_password}
                          onChange={(e) => setProfileFormData({ ...profileFormData, current_password: e.target.value })}
                          placeholder="مطلوبة عند التغيير"
                          autoComplete="current-password"
                        />
                      </div>
                      <div className="input-field-group">
                        <label>كلمة المرور الجديدة</label>
                        <input
                          type="password"
                          value={profileFormData.new_password}
                          onChange={(e) => setProfileFormData({ ...profileFormData, new_password: e.target.value })}
                          placeholder="اتركها فارغة إن لم ترغب في التغيير"
                          autoComplete="new-password"
                        />
                      </div>
                      <div className="input-field-group">
                        <label>تأكيد كلمة المرور الجديدة</label>
                        <input
                          type="password"
                          value={profileFormData.confirm_password}
                          onChange={(e) => setProfileFormData({ ...profileFormData, confirm_password: e.target.value })}
                          placeholder="تأكيد كلمة المرور الجديدة"
                          autoComplete="new-password"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="moi-modal-footer">
                  <button type="submit" className="btn-toolbar-save">
                    <Save size={16} />
                    <span>حفظ وتحديث الملف الشخصي</span>
                  </button>
                  <button
                    type="button"
                    className="btn-official-secondary"
                    onClick={() => setShowProfileModal(false)}
                  >
                    <span>إلغاء</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Add User Modal */}
        {showAddUserModal && (
          <div className="moi-modal-overlay" onClick={() => { setShowAddUserModal(false); setShowNameSuggestions(false); }}>
            <div className="moi-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="moi-modal-header">
                <h3>
                  <UserPlus size={20} />
                  <span>إضافة مستخدم جديد ومنح الصلاحيات الأمنية</span>
                </h3>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={() => { setShowAddUserModal(false); setShowNameSuggestions(false); }}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveNewUser}>
                <div className="moi-modal-body">
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                    <div className="input-field-group name-autocomplete-field" ref={nameAutocompleteRef}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label style={{ margin: 0, fontWeight: 700 }}>الاسم الكامل والرتبة</label>
                        <span className="name-db-badge" title="قائمة الأسماء مستخرجة ومطابقة لقاعدة البيانات المركزية">
                          <Database size={11} />
                          <span>القاعدة المركزية</span>
                        </span>
                      </div>

                      <div className="name-input-wrapper">
                        <input
                          type="text"
                          placeholder="اكتب أول حرف لعرض الأسماء المطابقة..."
                          value={newUserFormData.full_name}
                          onChange={(e) => {
                            setNewUserFormData({ ...newUserFormData, full_name: e.target.value });
                            setShowNameSuggestions(true);
                            setSelectedForcePersonnel(null);
                          }}
                          onFocus={() => setShowNameSuggestions(true)}
                          autoComplete="off"
                          required
                        />
                        <button
                          type="button"
                          className={`btn-toggle-suggestions ${showNameSuggestions ? 'rotated' : ''}`}
                          onClick={() => setShowNameSuggestions(prev => !prev)}
                          title="عرض / إخفاء قائمة أسماء القوة العمومية"
                        >
                          <ChevronDown size={16} />
                        </button>
                      </div>

                      {/* Selected Force Member Confirmation Badge */}
                      {selectedForcePersonnel && (
                        <div className="selected-force-indicator">
                          <CheckCircle2 size={13} color="#16a34a" />
                          <span>تم ربط واستيراد بيانات ({selectedForcePersonnel.name}) بنجاح</span>
                          <span className="selected-force-pill">{selectedForcePersonnel.type}</span>
                        </div>
                      )}

                      {/* Dropdown Suggestions List */}
                      {showNameSuggestions && (
                        <div className="name-suggestions-dropdown">
                          <div className="name-suggestions-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Search size={13} />
                              <span>
                                {newUserFormData.full_name && newUserFormData.full_name.trim()
                                  ? `الأسماء المطابقة للحرف/الاسم (${filteredNameSuggestions.length})`
                                  : `قائمة الأسماء من قاعدة القوة العمومية (${forceMembers.length} فرد)`}
                              </span>
                            </div>
                            <span className="name-suggestions-counter">
                              {filteredNameSuggestions.length} اسم
                            </span>
                          </div>

                          <div className="name-suggestions-list">
                            {filteredNameSuggestions.length > 0 ? (
                              filteredNameSuggestions.map((m, idx) => (
                                <div
                                  key={m.id || idx}
                                  className="name-suggestion-item"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelectSuggestedMember(m);
                                  }}
                                >
                                  <div className="name-item-info">
                                    <div className="name-item-title-row">
                                      <span className="name-item-fullname">{m.name}</span>
                                      <span className={`name-item-type-badge ${m.type === 'شرطي' ? 'police' : 'civil'}`}>
                                        {m.type}
                                      </span>
                                    </div>
                                    <div className="name-item-meta-row">
                                      <span>{m.job_title || (m.type === 'شرطي' ? 'ضابط شرطة' : 'موظف مدني')}</span>
                                      {(m.financial_number || m.job_number) && (
                                        <span className="meta-sep">• ر.م: {m.financial_number || m.job_number}</span>
                                      )}
                                      {m.department && (
                                        <span className="meta-sep">• {m.department}</span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="name-item-pick-btn">
                                    <span>اختيار</span>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="name-suggestions-empty">
                                <AlertCircle size={16} color="#d97706" />
                                <span>لا توجد أسماء مطابقة لـ "{newUserFormData.full_name}" في قاعدة البيانات. يمكنك إكمال كتابة الاسم يدوياً.</span>
                              </div>
                            )}
                          </div>

                          <div className="name-suggestions-footer">
                            <span>* اكتب الحرف الأول للترشيح المباشر، أو انقر على أي اسم لتعبئة البيانات تلقائياً</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="input-field-group">
                      <label>اسم المستخدم للدخول (Username)</label>
                      <input
                        type="text"
                        placeholder="username..."
                        value={newUserFormData.username}
                        onChange={(e) => setNewUserFormData({ ...newUserFormData, username: e.target.value })}
                        required
                      />
                    </div>

                    <div className="input-field-group">
                      <label>الرتبة والصفة</label>
                      <input
                        type="text"
                        placeholder="ملازم / نقيب / مدني..."
                        value={newUserFormData.rank_title}
                        onChange={(e) => setNewUserFormData({ ...newUserFormData, rank_title: e.target.value })}
                      />
                    </div>

                    <div className="input-field-group">
                      <label>كلمة المرور الأولية</label>
                      <input
                        type="password"
                        placeholder="كلمة المرور..."
                        value={newUserFormData.password}
                        onChange={(e) => setNewUserFormData({ ...newUserFormData, password: e.target.value })}
                        required
                      />
                    </div>

                    <div className="input-field-group">
                      <label>مستوى الصلاحية / الدور</label>
                      <select
                        value={newUserFormData.role}
                        onChange={(e) => {
                          const val = e.target.value;
                          let label = 'مدخل بيانات';
                          let sections = ['dashboard', 'force'];
                          if (val === 'super_admin') { label = 'مدير عام المنظومة (صلاحيات كاملة)'; sections = ['all']; }
                          else if (val === 'director') { label = 'مدير الأمن (مراقبة وإشعارات المنظومة)'; sections = ['all']; }
                          else if (val === 'admin') { label = 'مدير نظام (صلاحيات شاملة)'; sections = ADMIN_ALL_SECTIONS; }
                          else if (val === 'force_manager') { label = 'مسؤول القوة العمومية والبيانات'; sections = ['dashboard', 'force', 'leaves', 'penalties']; }
                          else if (val === 'vehicles_manager') { label = 'مسؤول الآليات والمركبات'; sections = ['dashboard', 'vehicles', 'fuel']; }
                          else if (val === 'leaves_manager') { label = 'مسؤول سجل الإجازات'; sections = ['dashboard', 'leaves']; }
                          else if (val === 'penalties_manager') { label = 'مسؤول الانضباط والعقوبات'; sections = ['dashboard', 'penalties', 'force']; }
                          else if (val === 'data_entry') { label = 'مدخل بيانات'; sections = ['dashboard', 'force']; }
                          setNewUserFormData({ ...newUserFormData, role: val, role_label: label, allowed_sections: sections });
                        }}
                      >
                        <option value="force_manager">مسؤول القوة العمومية</option>
                        <option value="vehicles_manager">مسؤول الآليات والمركبات</option>
                        <option value="leaves_manager">مسؤول سجل الإجازات</option>
                        <option value="penalties_manager">مسؤول الانضباط والعقوبات</option>
                        <option value="data_entry">مدخل بيانات</option>
                        <option value="admin">مدير نظام (صلاحيات شاملة)</option>
                        <option value="director">مدير الأمن (مراقبة وإشعارات المنظومة)</option>
                        <option value="super_admin">مدير عام (صلاحيات كاملة)</option>
                      </select>
                    </div>

                    <div className="input-field-group">
                      <label>رقم الهاتف</label>
                      <input
                        type="text"
                        placeholder="091-XXXXXXX"
                        value={newUserFormData.phone}
                        onChange={(e) => setNewUserFormData({ ...newUserFormData, phone: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Permissions Selection Checklist */}
                  <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                      <label style={{ fontWeight: 800, color: '#0a192f', fontSize: '13.5px', margin: 0 }}>
                        الأقسام المأذون له بالدخول إليها:
                      </label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '3px 9px', borderRadius: '5px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                          onClick={() => setNewUserFormData({ ...newUserFormData, allowed_sections: ADMIN_ALL_SECTIONS })}
                        >
                          تحديد كافة الأقسام
                        </button>
                        <button
                          type="button"
                          style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', padding: '3px 9px', borderRadius: '5px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                          onClick={() => setNewUserFormData({ ...newUserFormData, allowed_sections: [] })}
                        >
                          إلغاء التحديد
                        </button>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '8px' }}>
                      {SECTIONS.filter(s => !s.engineerOnly).map(s => {
                        const isChecked = newUserFormData.allowed_sections && (newUserFormData.allowed_sections.includes('all') || newUserFormData.allowed_sections.includes(s.id));
                        return (
                          <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer', background: isChecked ? '#eff6ff' : '#ffffff', padding: '6px 10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <input
                              type="checkbox"
                              checked={!!isChecked}
                              onChange={(e) => {
                                let cur = (newUserFormData.allowed_sections || []).includes('all')
                                  ? [...ADMIN_ALL_SECTIONS]
                                  : [...(newUserFormData.allowed_sections || [])];
                                if (e.target.checked) {
                                  if (!cur.includes(s.id)) cur.push(s.id);
                                } else {
                                  cur = cur.filter(x => x !== s.id);
                                }
                                setNewUserFormData({ ...newUserFormData, allowed_sections: cur });
                              }}
                            />
                            <span>{s.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="moi-modal-footer">
                  <button type="submit" className="btn-toolbar-save">
                    <UserPlus size={16} />
                    <span>إنشاء المستخدم وتفعيل الحساب</span>
                  </button>
                  <button
                    type="button"
                    className="btn-official-secondary"
                    onClick={() => {
                      setShowAddUserModal(false);
                      setShowNameSuggestions(false);
                    }}
                  >
                    <span>إلغاء</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {showEditUserModal && editingUserData && (
          <div className="moi-modal-overlay" onClick={() => setShowEditUserModal(false)}>
            <div className="moi-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="moi-modal-header">
                <h3>
                  <Edit size={18} />
                  <span>تعديل بيانات وصلاحيات: {editingUserData.full_name}</span>
                </h3>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={() => setShowEditUserModal(false)}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveEditUser}>
                <div className="moi-modal-body">
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                    <div className="input-field-group">
                      <label>الاسم الكامل</label>
                      <input
                        type="text"
                        value={editingUserData.full_name}
                        onChange={(e) => setEditingUserData({ ...editingUserData, full_name: e.target.value })}
                        required
                      />
                    </div>

                    <div className="input-field-group">
                      <label>الرتبة والصفة</label>
                      <input
                        type="text"
                        value={editingUserData.rank_title}
                        onChange={(e) => setEditingUserData({ ...editingUserData, rank_title: e.target.value })}
                      />
                    </div>

                    <div className="input-field-group">
                      <label>مستوى الصلاحية / الدور</label>
                      <select
                        value={editingUserData.role}
                        onChange={(e) => {
                          const val = e.target.value;
                          let label = 'مدخل بيانات';
                          let sections = ['dashboard', 'force'];
                          if (val === 'super_admin') { label = 'مدير عام المنظومة (صلاحيات كاملة)'; sections = ['all']; }
                          else if (val === 'director') { label = 'مدير الأمن (مراقبة وإشعارات المنظومة)'; sections = ['all']; }
                          else if (val === 'admin') { label = 'مدير نظام (صلاحيات شاملة)'; sections = ADMIN_ALL_SECTIONS; }
                          else if (val === 'force_manager') { label = 'مسؤول القوة العمومية والبيانات'; sections = ['dashboard', 'force', 'leaves', 'penalties']; }
                          else if (val === 'vehicles_manager') { label = 'مسؤول الآليات والمركبات'; sections = ['dashboard', 'vehicles', 'fuel']; }
                          else if (val === 'leaves_manager') { label = 'مسؤول سجل الإجازات'; sections = ['dashboard', 'leaves']; }
                          else if (val === 'penalties_manager') { label = 'مسؤول الانضباط والعقوبات'; sections = ['dashboard', 'penalties', 'force']; }
                          else if (val === 'data_entry') { label = 'مدخل بيانات'; sections = ['dashboard', 'force']; }
                          setEditingUserData({ ...editingUserData, role: val, role_label: label, allowed_sections: sections });
                        }}
                      >
                        <option value="force_manager">مسؤول القوة العمومية</option>
                        <option value="vehicles_manager">مسؤول الآليات والمركبات</option>
                        <option value="leaves_manager">مسؤول سجل الإجازات</option>
                        <option value="penalties_manager">مسؤول الانضباط والعقوبات</option>
                        <option value="data_entry">مدخل بيانات</option>
                        <option value="admin">مدير نظام (صلاحيات شاملة)</option>
                        <option value="director">مدير الأمن (مراقبة وإشعارات المنظومة)</option>
                        <option value="super_admin">مدير عام (صلاحيات كاملة)</option>
                      </select>
                    </div>

                    <div className="input-field-group">
                      <label>حالة الحساب</label>
                      <select
                        value={editingUserData.status}
                        onChange={(e) => setEditingUserData({ ...editingUserData, status: e.target.value })}
                      >
                        <option value="active">نشط ومصرح</option>
                        <option value="suspended">معلق مؤقتاً</option>
                      </select>
                    </div>

                    <div className="input-field-group">
                      <label>رقم الهاتف</label>
                      <input
                        type="text"
                        value={editingUserData.phone || ''}
                        onChange={(e) => setEditingUserData({ ...editingUserData, phone: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Permissions Selection Checklist */}
                  <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                      <label style={{ fontWeight: 800, color: '#0a192f', fontSize: '13.5px', margin: 0 }}>
                        الأقسام المأذون له بالدخول إليها:
                      </label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '3px 9px', borderRadius: '5px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                          onClick={() => setEditingUserData({ ...editingUserData, allowed_sections: ADMIN_ALL_SECTIONS })}
                        >
                          تحديد كافة الأقسام
                        </button>
                        <button
                          type="button"
                          style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', padding: '3px 9px', borderRadius: '5px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                          onClick={() => setEditingUserData({ ...editingUserData, allowed_sections: [] })}
                        >
                          إلغاء التحديد
                        </button>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '8px' }}>
                      {SECTIONS.filter(s => !s.engineerOnly).map(s => {
                        const isChecked = editingUserData.allowed_sections && (editingUserData.allowed_sections.includes('all') || editingUserData.allowed_sections.includes(s.id));
                        return (
                          <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer', background: isChecked ? '#eff6ff' : '#ffffff', padding: '6px 10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <input
                              type="checkbox"
                              checked={!!isChecked}
                              onChange={(e) => {
                                let cur = (editingUserData.allowed_sections || []).includes('all')
                                  ? [...ADMIN_ALL_SECTIONS]
                                  : [...(editingUserData.allowed_sections || [])];
                                if (e.target.checked) {
                                  if (!cur.includes(s.id)) cur.push(s.id);
                                } else {
                                  cur = cur.filter(x => x !== s.id);
                                }
                                setEditingUserData({ ...editingUserData, allowed_sections: cur });
                              }}
                            />
                            <span>{s.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="moi-modal-footer">
                  <button type="submit" className="btn-toolbar-save">
                    <Save size={16} />
                    <span>حفظ التعديلات والصلاحيات</span>
                  </button>
                  <button
                    type="button"
                    className="btn-official-secondary"
                    onClick={() => setShowEditUserModal(false)}
                  >
                    <span>إلغاء</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* View User Security Dossier Modal */}
        {showViewUserModal && viewingUserData && (
          <div className="moi-modal-overlay" onClick={() => setShowViewUserModal(false)}>
            <div className="moi-modal-box" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
              <div className="moi-modal-header">
                <h3>
                  <ShieldCheck size={20} color="#1d4ed8" />
                  <span>الملف الأمني وصلاحيات المستخدم: {viewingUserData.full_name}</span>
                </h3>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={() => setShowViewUserModal(false)}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="moi-modal-body">
                {/* Official ID Header Card */}
                <div className="view-dossier-card">
                  <div className="dossier-avatar-box">
                    {viewingUserData.avatar ? (
                      <img src={viewingUserData.avatar} alt={viewingUserData.full_name} className="dossier-avatar-img" />
                    ) : (
                      <span>{viewingUserData.full_name ? viewingUserData.full_name.charAt(0) : 'م'}</span>
                    )}
                  </div>
                  <div className="dossier-header-info">
                    <h2>{viewingUserData.full_name}</h2>
                    <p>{viewingUserData.rank_title} | {viewingUserData.department || 'مديرية أمن أوباري'}</p>
                    <div className="dossier-badges-row">
                      <span className="dossier-badge-pill" style={{ background: viewingUserData.status === 'active' ? '#10b981' : '#ef4444', color: '#ffffff' }}>
                        {viewingUserData.status === 'active' ? '● نشط ومصرح' : '● حساب معلق'}
                      </span>
                      <span className="dossier-badge-pill" style={{ background: '#f59e0b', color: '#000000' }}>
                        {viewingUserData.role_label || viewingUserData.role}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="dossier-meta-grid">
                  <div className="dossier-meta-item">
                    <span className="dossier-meta-label">اسم المستخدم (الدخول)</span>
                    <span className="dossier-meta-val" style={{ direction: 'ltr', textAlign: 'right' }}>
                      <code style={{ background: '#e2e8f0', padding: '2px 8px', borderRadius: '4px' }}>{viewingUserData.username}</code>
                    </span>
                  </div>
                  <div className="dossier-meta-item">
                    <span className="dossier-meta-label">الجهة / الإدارة التابعة</span>
                    <span className="dossier-meta-val">{viewingUserData.department || 'مديرية أمن أوباري'}</span>
                  </div>
                  <div className="dossier-meta-item">
                    <span className="dossier-meta-label">رقم الهاتف المعتمد</span>
                    <span className="dossier-meta-val">{viewingUserData.phone || 'غير مسجل'}</span>
                  </div>
                  <div className="dossier-meta-item">
                    <span className="dossier-meta-label">آخر تسجيل دخول للمنظومة</span>
                    <span className="dossier-meta-val">{viewingUserData.last_login || 'مؤخراً'}</span>
                  </div>
                  <div className="dossier-meta-item">
                    <span className="dossier-meta-label">مستوى الحماية والتشفير</span>
                    <span className="dossier-meta-val" style={{ color: '#059669' }}>
                      مشفر ومعتمد أمنياً (AES-256)
                    </span>
                  </div>
                </div>

                {/* Detailed Clearances & Permissions Breakdown */}
                <div className="permissions-dossier-box">
                  <h4 className="permissions-dossier-title">
                    <Key size={16} />
                    <span>سجل الصلاحيات وتراخيص الدخول للأقسام:</span>
                    {viewingUserData.allowed_sections && viewingUserData.allowed_sections.includes('all') && (
                      <span style={{ fontSize: '11px', background: '#ecfdf5', color: '#059669', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                        تفويض سيادي شامل
                      </span>
                    )}
                  </h4>

                  {viewingUserData.allowed_sections && viewingUserData.allowed_sections.includes('all') ? (
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '14px', color: '#166534', fontSize: '13px', lineHeight: 1.7 }}>
                      <strong>تفويض قيادي استثنائي كامل:</strong> يمتلك هذا الحساب صلاحيات سيادية غير مقيدة للوصول لغرفة العمليات المركزية، منظومة القوة العمومية، إدارة الحضور والمناوبات، المرتبات، الأرشيف السري، وإدارة حسابات المستخدمين.
                    </div>
                  ) : (
                    <div className="permissions-grid-list">
                      {SECTIONS.map(s => {
                        const hasAccess = viewingUserData.allowed_sections && viewingUserData.allowed_sections.includes(s.id);
                        const SecIcon = s.icon;
                        return (
                          <div key={s.id} className={`permission-grid-item ${hasAccess ? 'granted' : 'denied'}`}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <SecIcon size={15} />
                              <span>{s.name}</span>
                            </div>
                            <span className={`permission-state-tag ${hasAccess ? 'granted' : 'denied'}`}>
                              {hasAccess ? (
                                <>
                                  <CheckCircle2 size={12} />
                                  <span>مأذون</span>
                                </>
                              ) : (
                                <>
                                  <Lock size={12} />
                                  <span>محظور</span>
                                </>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="moi-modal-footer">
                <button
                  type="button"
                  className="btn-toolbar-save"
                  onClick={() => handleEditFromView(viewingUserData)}
                >
                  <Edit size={15} />
                  <span>تعديل الصلاحيات</span>
                </button>
                <button
                  type="button"
                  className="btn-toolbar-print"
                  onClick={() => window.print()}
                >
                  <Printer size={15} />
                  <span>طباعة بطاقة الصلاحيات</span>
                </button>
                <button
                  type="button"
                  className="btn-official-secondary"
                  onClick={() => setShowViewUserModal(false)}
                >
                  <span>إغلاق</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Security Modal */}
        {showDeleteUserModal && userToDelete && (
          <div className="moi-modal-overlay" onClick={() => setShowDeleteUserModal(false)}>
            <div className="moi-modal-box" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
              <div className="moi-modal-header" style={{ background: '#fef2f2', borderBottom: '1px solid #fee2e2' }}>
                <h3 style={{ color: '#991b1b' }}>
                  <AlertCircle size={20} color="#dc2626" />
                  <span>تأكيد حذف الحساب وإلغاء الصلاحيات</span>
                </h3>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={() => setShowDeleteUserModal(false)}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="moi-modal-body">
                <div className="delete-warning-box">
                  <div className="delete-warning-header">
                    <Trash2 size={18} />
                    <span>تحذير أمني: إلغاء حساب معتمد</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '13px', color: '#991b1b', lineHeight: 1.6 }}>
                    هل أنت متأكد من رغبتك في حذف هذا الحساب الأمني بشكل نهائي؟ سيتم سحب صلاحيات الدخول فوراً وإلغاء السجل من المنظومة.
                  </p>
                </div>

                <div className="delete-user-details-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>الاسم الكامل:</span>
                    <strong style={{ color: '#0f172a' }}>{userToDelete.full_name}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>الرتبة والصفة:</span>
                    <strong style={{ color: '#0f172a' }}>{userToDelete.rank_title}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontWeight: 700 }}>اسم الدخول:</span>
                    <code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', color: '#0f172a' }}>{userToDelete.username}</code>
                  </div>
                </div>
              </div>

              <div className="moi-modal-footer">
                <button
                  type="button"
                  className="btn-danger-confirm"
                  onClick={handleConfirmDeleteUser}
                >
                  <Trash2 size={16} />
                  <span>نعم، تأكيد الحذف النهائي</span>
                </button>
                <button
                  type="button"
                  className="btn-official-secondary"
                  onClick={() => setShowDeleteUserModal(false)}
                >
                  <span>إلغاء التراجع</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Force Import Append & Merge Confirmation Modal */}
        {showImportConfirmModal && pendingImportData && (
          <div className="moi-modal-overlay" onClick={handleCancelImport}>
            <div className="moi-modal-box" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
              <div className="moi-modal-header" style={{ background: '#f0fdf4', borderBottom: '1px solid #bbf7d0' }}>
                <h3 style={{ color: '#166534', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                  <UploadCloud size={22} color="#16a34a" />
                  <span>تأكيد إضافة ودمج الأفراد الجدد مع القوة العمومية</span>
                </h3>
                <button
                  type="button"
                  className="moi-modal-close-btn"
                  onClick={handleCancelImport}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="moi-modal-body" style={{ padding: '20px' }}>
                {/* Safe Append Notice */}
                <div style={{
                  background: '#f0fdf4',
                  border: '1.5px solid #86efac',
                  borderRadius: '12px',
                  padding: '14px 18px',
                  marginBottom: '18px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#15803d', fontWeight: 800, fontSize: '14px', marginBottom: '6px' }}>
                    <CheckCircle2 size={18} />
                    <span>حفظ تام للقوة القديمة وإضافة السجلات الجديدة:</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '13px', color: '#166534', lineHeight: 1.6 }}>
                    <strong>لن يتم حذف أي سجل قديم إطلاقاً</strong>. سيتم إضافة الأفراد الجدد الواردين بالملف <code>({importFileName})</code> وإلحاقهم بالقوة العمومية الحالية وحفظ السجلات القديمة والجديدة معاً.
                  </p>
                </div>

                {/* Comparison Stats */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '18px' }}>
                  <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>القوة القديمة الحالية</div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#1e3a8a' }}>{forceMembers.length.toLocaleString('ar-LY')} <span style={{ fontSize: '11px' }}>فرد</span></div>
                    <div style={{ fontSize: '10px', color: '#059669', fontWeight: 700 }}>✓ محفوظة بالكامل</div>
                  </div>

                  <div style={{ background: '#eff6ff', padding: '12px', borderRadius: '10px', border: '1px solid #bfdbfe', textAlign: 'center' }}>
                    <div style={{ fontSize: '11px', color: '#1e40af', fontWeight: 700 }}>الأفراد الجدد بالملف</div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#0284c7' }}>+{pendingImportData.length.toLocaleString('ar-LY')} <span style={{ fontSize: '11px' }}>فرد</span></div>
                    <div style={{ fontSize: '10px', color: '#0284c7', fontWeight: 700 }}>+ ستتم إضافتهم</div>
                  </div>

                  <div style={{ background: '#f0fdf4', padding: '12px', borderRadius: '10px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
                    <div style={{ fontSize: '11px', color: '#166534', fontWeight: 700 }}>الإجمالي الكلي بعد الإضافة</div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#16a34a' }}>
                      {(forceMembers.length + pendingImportData.length).toLocaleString('ar-LY')} <span style={{ fontSize: '11px' }}>فرد</span>
                    </div>
                    <div style={{ fontSize: '10px', color: '#16a34a', fontWeight: 700 }}>قوة موحدة مكتملة</div>
                  </div>
                </div>

                {/* Preview Table of First 5 rows */}
                <div style={{ marginBottom: '10px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                    <span>معاينة عينة من السجلات المستوردة (أول 5 أفراد):</span>
                    <span style={{ color: '#64748b', fontWeight: 600 }}>إجمالي: {pendingImportData.length} فرد</span>
                  </div>
                  <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', textAlign: 'right' }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                          <th style={{ padding: '6px 8px' }}>#</th>
                          <th style={{ padding: '6px 8px' }}>الاسم الكامل</th>
                          <th style={{ padding: '6px 8px' }}>الرتبة / الوظيفة</th>
                          <th style={{ padding: '6px 8px' }}>الرقم المالي</th>
                          <th style={{ padding: '6px 8px' }}>النوع</th>
                          <th style={{ padding: '6px 8px' }}>جهة العمل / المركز</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingImportData.slice(0, 5).map((m, i) => (
                          <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '6px 8px', color: '#64748b' }}>{i + 1}</td>
                            <td style={{ padding: '6px 8px', fontWeight: 700 }}>{m.name || '---'}</td>
                            <td style={{ padding: '6px 8px' }}>{m.job_title || '---'}</td>
                            <td style={{ padding: '6px 8px', direction: 'ltr', textAlign: 'right' }}>{m.job_number || '---'}</td>
                            <td style={{ padding: '6px 8px' }}>
                              <span style={{
                                padding: '2px 6px',
                                borderRadius: '4px',
                                fontSize: '10px',
                                fontWeight: 700,
                                background: m.type === 'مدني' ? '#f3e8ff' : '#eff6ff',
                                color: m.type === 'مدني' ? '#7c3aed' : '#1e3a8a'
                              }}>
                                {m.type}
                              </span>
                            </td>
                            <td style={{ padding: '6px 8px', color: '#475569' }}>{m.department}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pendingImportData.length > 5 && (
                    <div style={{ fontSize: '11px', color: '#166534', marginTop: '6px', textAlign: 'center', fontWeight: 700 }}>
                      ... بالإضافة إلى ({(pendingImportData.length - 5).toLocaleString('ar-LY')}) فرداً آخرين سيتم إضافتهم وإلحاقهم بالقوة العمومية دون المساس بالقوة السابقة.
                    </div>
                  )}
                </div>
              </div>

              <div className="moi-modal-footer" style={{ borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '10px', padding: '14px 20px' }}>
                <button
                  type="button"
                  className="btn-moi-secondary"
                  onClick={handleCancelImport}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  إلغاء الأمر
                </button>

                <button
                  type="button"
                  onClick={handleConfirmReplaceForce}
                  style={{
                    padding: '9px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                    boxShadow: '0 2px 10px rgba(22, 163, 74, 0.35)'
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>تأكيد إضافة الأفراد وحفظ القوة كاملة (إضافة ع القديمة)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Personnel Preview Modal (بطاقة المعاينة الشاملة والهوية الأمنية المعتمدة) */}
        {showPreviewModal && previewMember && (
          <Suspense fallback={null}>
            <OfficerCardModal
              member={previewMember}
              onClose={() => setShowPreviewModal(false)}
              onEdit={(m) => handleOpenEdit(m)}
              onUpdatePhoto={handleUpdateMemberPhoto}
            />
          </Suspense>
        )}

        {/* Global Command Palette / Quick Search (Ctrl + K) - lazy loaded only when opened */}
        {isCommandPaletteOpen && (
          <Suspense fallback={null}>
            <CommandPaletteModal
              isOpen={isCommandPaletteOpen}
              onClose={() => setIsCommandPaletteOpen(false)}
              sections={userAllowedSections}
              forceMembers={forceMembers}
              onSelectSection={(secId) => {
                setActiveSection(secId);
                setIsCommandPaletteOpen(false);
              }}
              onViewOfficer={(member) => {
                setPreviewMember(member);
                setShowPreviewModal(true);
                setIsCommandPaletteOpen(false);
              }}
            />
          </Suspense>
        )}

        {/* Global Sovereign Toast Notification */}
        <GlobalToast
          message={notificationMsg}
          onClose={() => setNotificationMsg('')}
        />

        {/* Employee Self-Service Inquiry Portal Modal */}
        {showInquiryModal && (
          <Suspense fallback={null}>
            <EmployeeInquiryModal
              isOpen={showInquiryModal}
              onClose={() => {
                setShowInquiryModal(false);
              }}
              forceMembers={forceMembers}
              onUpdateMember={handleSelfUpdateForceMember}
              onMemberVerified={handleMemberVerifiedBindRecord}
              onOpenProfile={(memberObj) => {
                setShowInquiryModal(false);
                handleOpenPreview(memberObj);
              }}
            />
          </Suspense>
        )}
      </div>
    );
  }

  // Login Screen
  const currentSlide = SLIDES[activeSlide];

  return (
    <div className="login-page-wrapper">
      <div className="bg-ambient-pattern" />

      <div className="auth-card">
        {/* Left Side: Visual Media Banner */}
        <div className="auth-visual-panel">
          <div
            className="visual-slide-bg"
            style={{
              backgroundImage: `url(${currentSlide.image})`,
              backgroundPosition: currentSlide.bgPosition || 'center',
              transform: 'scale(1.02)'
            }}
          />
          <div className="visual-overlay" />

          <div className="visual-content-top">
            <div
              className="visual-logo-badge"
              onClick={handleLogoClick}
              title="شعار وزارة الداخلية"
              style={{ cursor: 'pointer', userSelect: 'none', transition: 'transform 0.15s ease' }}
            >
              <img src="./moi-logo.png" onError={handleLogoImgError} alt="شعار وزارة الداخلية" />
            </div>
            <div className="visual-title-wrap">
              <h2>وزارة الداخلية</h2>
              <p>مديرية أمن أوباري</p>
            </div>
          </div>

          <div className="visual-content-bottom">
            <div className="visual-pill-badge">
              <Shield size={14} />
              <span>{currentSlide.badge}</span>
            </div>
            <h1 className="visual-heading">
              {currentSlide.title.split('\n').map((line, idx) => (
                <span key={idx}>
                  {line}
                  <br />
                </span>
              ))}
            </h1>
            <p className="visual-desc">{currentSlide.desc}</p>

            <div className="visual-slider-dots">
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  className={`dot-indicator ${activeSlide === i ? 'active' : ''}`}
                  onClick={() => setActiveSlide(i)}
                  aria-label={`الشريحة ${i + 1}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Left Side in RTL: Authentication Panel */}
        <div className="auth-form-panel">
          <div className="form-card-inner">
            {/* Top Subtle Utility Row (Matches reference clean top action link) */}
            <div className="auth-top-utility-row">
              <div
                className="national-crest-tag"
                onClick={handleLogoClick}
                title="شعار وزارة الداخلية"
                style={{ cursor: 'pointer', userSelect: 'none' }}
              >
                <span className="crest-dot" />
                <span>دولة ليبيا • وزارة الداخلية</span>
              </div>

              <button
                type="button"
                className="auth-top-back-link"
                onClick={() => {
                  if (showAdminLogin) {
                    setShowAdminLogin(false);
                  } else {
                    fetchForceFromServer(true);
                    setShowInquiryModal(true);
                  }
                }}
              >
                <span>{showAdminLogin ? 'العودة للبوابة' : 'بوابة الاستعلام'}</span>
                <ChevronLeft size={14} />
              </button>
            </div>

            <div className="form-header-block">
              {/* Sovereign Ministry of Interior Emblem - Click 4 Times to Unlock Login */}
              <div
                className="auth-emblem-box"
                onClick={handleLogoClick}
                title="شعار وزارة الداخلية"
                onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.92)'; }}
                onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <img
                  src="./moi-logo.png"
                  onError={handleLogoImgError}
                  alt="شعار وزارة الداخلية"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>

              <h2 className="portal-title">
                {showAdminLogin ? 'تسجيل دخول المشرف والقيادة' : 'منظومة مديرية أمن أوباري'}
              </h2>
              <p className="portal-subtitle">
                {showAdminLogin ? 'أدخل بيانات الاعتماد الرسمية للوصول إلى لوحة التحكم' : 'البوابة الرقمية المعتمدة للخدمات والاستعلام'}
              </p>
            </div>

            {errorMessage && (
              <div className="error-alert-banner">
                <AlertCircle size={16} />
                <span>{errorMessage}</span>
              </div>
            )}

            {!showAdminLogin ? (
              /* Public View: Public Services & Inquiry Portal */
              <div className="auth-public-portal-wrap">
                <div className="auth-portal-summary-box">
                  <div className="auth-portal-summary-icon">
                    <Shield size={24} />
                  </div>
                  <h3>بوابة منتسبي وزارة الداخلية</h3>
                  <p>
                    للوصول إلى بوابة الاستعلام وتحديث بيانات المنتسب، يرجى إدخال الرقم الوطني أو الإداري مربوطاً برقم القيد المعتمد.
                  </p>
                </div>

                {/* Direct Inquiry Portal Button */}
                <button
                  type="button"
                  className="submit-btn auth-inquiry-cta-btn"
                  onClick={() => {
                    fetchForceFromServer(true);
                    setShowInquiryModal(true);
                  }}
                  title="استعلام عن بيانات المنتسب وتحديث البيانات الناقصة"
                >
                  <Search size={19} />
                  <span>دخول بوابة الاستعلام وتحديث البيانات</span>
                </button>
              </div>
            ) : (
              /* Admin Login Form (Revealed after 4 clicks on Ministry Logo) */
              <form onSubmit={handleLogin} className="auth-form" noValidate style={{ animation: 'fadeIn 0.3s ease-in' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="identifier">
                    اسم المستخدم
                  </label>
                  <div className="input-container">
                    <input
                      id="identifier"
                      type="text"
                      className="form-input"
                      placeholder="أدخل اسم المستخدم..."
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      autoComplete="username"
                      autoFocus
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="password">
                    كلمة المرور
                  </label>
                  <div className="password-input-wrap">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      className="form-input"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className={`toggle-pwd-btn ${showPassword ? 'active' : ''}`}
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="form-auxiliary-row">
                  <label className="remember-checkbox-label">
                    <input type="checkbox" defaultChecked />
                    <span>تذكرني</span>
                  </label>

                  <button
                    type="button"
                    className="auth-aux-link-btn"
                    onClick={() => {
                      fetchForceFromServer(true);
                      setShowInquiryModal(true);
                    }}
                  >
                    بوابة استعلام المنتسبين
                  </button>
                </div>

                <button
                  type="submit"
                  className={`submit-btn ${isLoading ? 'btn-loading' : ''}`}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <span className="spinner-loader" />
                  ) : (
                    <>
                      <span>تسجيل الدخول</span>
                    </>
                  )}
                </button>

                <div className="auth-sub-action-row">
                  <span>للوصول السريع لبيانات المنتسبين؟</span>
                  <button
                    type="button"
                    onClick={() => {
                      fetchForceFromServer(true);
                      setShowInquiryModal(true);
                    }}
                  >
                    استعلم من هنا
                  </button>
                </div>
              </form>
            )}

            {/* Directorate Social */}
            <div className="auth-footer" style={{ gap: '10px', flexWrap: 'wrap' }}>
              <a
                href="https://www.facebook.com/share/1CYt5jTzG7/?mibextid=wwXIfr"
                target="_blank"
                rel="noopener noreferrer"
                className="social-circle-btn"
                title="الصفحة الرسمية لمديرية أمن أوباري على فيسبوك"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Employee Self-Service Inquiry Portal Modal */}
      {showInquiryModal && (
        <Suspense fallback={null}>
          <EmployeeInquiryModal
            isOpen={showInquiryModal}
            onClose={() => {
              setShowInquiryModal(false);
            }}
            forceMembers={forceMembers}
            onUpdateMember={handleSelfUpdateForceMember}
            onMemberVerified={handleMemberVerifiedBindRecord}
          />
        </Suspense>
      )}
    </div>
  );
}
