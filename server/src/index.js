import './config/env.js';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { initDatabase, getDb } from './config/db.js';
import { apiLimiter } from './middleware/rateLimitMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import forceRoutes from './routes/forceRoutes.js';
import userRoutes from './routes/userRoutes.js';
import vehicleRoutes from './routes/vehicleRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import leaveRoutes from './routes/leaveRoutes.js';
import mailRoutes from './routes/mailRoutes.js';
import weaponsRoutes from './routes/weaponsRoutes.js';
import penaltiesRoutes from './routes/penaltiesRoutes.js';
import departmentRoutes from './routes/departmentRoutes.js';
import fuelRoutes from './routes/fuelRoutes.js';
import operationsRoutes from './routes/operationsRoutes.js';
import decisionsRoutes from './routes/decisionsRoutes.js';
import clinicRoutes from './routes/clinicRoutes.js';
import monitoringRoutes from './routes/monitoringRoutes.js';
import { authenticateToken } from './middleware/authMiddleware.js';
import { getDashboardLiveStats } from './controllers/dashboardController.js';
import { writeAuditLog } from './utils/controllerUtils.js';

const app = express();
const PORT = process.env.PORT || 5050;
app.set('trust proxy', 1);

const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5050',
  'http://127.0.0.1:5050',
  'https://bika20032003-sudo.github.io',
  'https://ubarighatroad.ly',
  'http://ubarighatroad.ly',
  'https://www.ubarighatroad.ly',
  'http://www.ubarighatroad.ly'
];

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (curl, server-to-server, Electron, mobile)
    if (!origin) return callback(null, true);

    // Check against explicit allowed list, LAN IPs, or secure tunnel domains
    const isPrivateLan = /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(origin);
    const isAllowed =
      allowedOrigins.includes(origin) ||
      isPrivateLan ||
      origin.endsWith('.ts.net') ||
      origin.endsWith('.trycloudflare.com') ||
      origin.includes('localhost') ||
      origin.includes('127.0.0.1');

    if (isAllowed) {
      callback(null, true);
    } else {
      console.warn(`[CORS Blocked] Origin not allowed: ${origin}`);
      callback(new Error('غير مصرح بهذا النطاق للوصول إلى خوادم وزارة الداخلية'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Security Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
});

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Lightweight Gzip compression for JSON responses >= 1KB (dramatically accelerates large lists over LAN/WAN)
app.use((req, res, next) => {
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (!acceptEnc.includes('gzip')) return next();

  const origJson = res.json.bind(res);
  res.json = (payload) => {
    try {
      const jsonStr = JSON.stringify(payload);
      if (Buffer.byteLength(jsonStr, 'utf8') < 1024) {
        return origJson(payload);
      }
      zlib.gzip(jsonStr, { level: 6 }, (err, compressed) => {
        if (err || res.headersSent) return origJson(payload);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Length', compressed.length);
        res.end(compressed);
      });
      return res;
    } catch (_) {
      return origJson(payload);
    }
  };
  next();
});

app.use('/api', apiLimiter);

// Global mutation audit hook for modules without bespoke writeAuditLog calls
const SELF_AUDITED_PREFIXES = [
  '/auth',
  '/force',
  '/users',
  '/vehicles',
  '/leaves',
  '/weapons',
  '/penalties',
  '/departments',
  '/decisions',
  '/clinic',
  '/fuel',
  '/mail',
  '/monitoring'
];
const DOMAIN_ARABIC_LABELS = {
  '/force': 'شؤون القوة والمنتسبين',
  '/users': 'المستخدمين والصلاحيات',
  '/vehicles': 'المركبات والآليات',
  '/attendance': 'التمام اليومي والحضور',
  '/leaves': 'الإجازات والعطلات',
  '/weapons': 'السلاح والذخيرة',
  '/penalties': 'المخالفات والجزاءات',
  '/departments': 'الأقسام والمراكز',
  '/operations': 'البلاغات والعمليات'
};

app.use('/api', (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const reqPath = req.path || '';
  if (SELF_AUDITED_PREFIXES.some((prefix) => reqPath.startsWith(prefix))) return next();

  const startedAt = Date.now();
  res.on('finish', () => {
    const matchedPrefix = Object.keys(DOMAIN_ARABIC_LABELS).find((p) => reqPath.startsWith(p));
    const domainLabel = matchedPrefix ? DOMAIN_ARABIC_LABELS[matchedPrefix] : 'النظام الإداري';
    const verbAr = req.method === 'DELETE' ? 'حذف' : req.method === 'PUT' || req.method === 'PATCH' ? 'تعديل' : 'إضافة / تحديث';
    const ok = res.statusCode >= 200 && res.statusCode < 400;
    const status = ok ? 'success' : 'failed';
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';
    const { db } = getDb();
    if (!db) return;

    writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: `${verbAr} في ${domainLabel}`,
      ipAddress,
      status,
      details: `${req.method} /api${reqPath} (HTTP ${res.statusCode} • ${Date.now() - startedAt}ms)`
    });
  });

  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/force', forceRoutes);
app.use('/api/users', userRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/mail', mailRoutes);
app.use('/api/weapons', weaponsRoutes);
app.use('/api/penalties', penaltiesRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/fuel', fuelRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/decisions', decisionsRoutes);
app.use('/api/clinic', clinicRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.get('/api/dashboard/stats', authenticateToken, getDashboardLiveStats);

// Health check route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    ministry: 'وزارة الداخلية - Libya Ministry of Interior',
    serverTime: new Date().toISOString()
  });
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Serve Static Frontend Assets (Single Page App) if present
const possibleStaticDirs = [
  process.cwd(),
  path.join(__dirname, '..'),
  path.join(__dirname, '../public'),
  path.join(__dirname, '../dist'),
  path.join(__dirname, '../../client/dist'),
  path.join(process.cwd(), 'dist'),
  path.join(process.cwd(), 'public_html')
];

let staticDir = possibleStaticDirs.find((d) => fs.existsSync(d) && fs.existsSync(path.join(d, 'index.html')));

if (staticDir) {
  const gzipAssetCache = new Map();
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!acceptEnc.includes('gzip') || !/\.(js|css|json|svg)$/i.test(req.path)) return next();

    const relPath = decodeURIComponent(req.path).replace(/^\/+/, '');
    const absPath = path.resolve(staticDir, relPath);
    if (!absPath.startsWith(path.resolve(staticDir)) || !fs.existsSync(absPath)) return next();

    const cached = gzipAssetCache.get(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const mime =
      ext === '.js' ? 'application/javascript; charset=utf-8'
        : ext === '.css' ? 'text/css; charset=utf-8'
          : ext === '.svg' ? 'image/svg+xml'
            : 'application/json; charset=utf-8';
    const cacheHeader = req.path.includes('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=300';

    if (cached) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', cacheHeader);
      res.setHeader('Content-Length', cached.length);
      return res.end(cached);
    }

    fs.readFile(absPath, (err, raw) => {
      if (err || !raw || raw.length < 1024) return next();
      zlib.gzip(raw, { level: 6 }, (zErr, gz) => {
        if (zErr || res.headersSent) return next();
        if (gzipAssetCache.size < 80) gzipAssetCache.set(absPath, gz);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', cacheHeader);
        res.setHeader('Content-Length', gz.length);
        res.end(gz);
      });
    });
  });

  app.use(express.static(staticDir, {
    maxAge: '7d',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    }
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(staticDir, 'index.html'));
  });
}

// 404 Route handler for API
app.use('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'المسار المطلوب غير موجود في خوادم المنظومة'
  });
});

// Centralized Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  const status = err.status || 500;
  const showDetails = process.env.NODE_ENV === 'development';
  res.status(status).json({
    success: false,
    message: (!showDetails && status >= 500) ? 'حدث خطأ داخلي في مخدم المنظومة' : (err.message || 'حدث خطأ داخلي في مخدم المنظومة')
  });
});

// Start Server
async function startServer() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`🚀 خادم منظومة وزارة الداخلية يعمل بنجاح على المنفذ: http://localhost:${PORT}`);
  });
}

startServer();
