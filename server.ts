import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_SITE, HERO_PORTRAIT_URL } from './src/data/defaultSite.ts';
import type {
  AuditEntry,
  EnquiryItem,
  MediaAsset,
  SiteContent,
  SiteDb,
} from './src/types.ts';

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

interface AuthStore {
  pinSalt: string | null;
  pinHash: string | null;
  recoverySalt: string | null;
  recoveryHash: string | null;
  failedAttempts: number;
  lockedUntil: number | null;
}

interface AiStore {
  provider: 'gemini' | 'openai' | 'claude';
  model: string;
  keys: Record<string, string>;
}

interface PersistentStore {
  auth: AuthStore;
  db: SiteDb;
  enquiries: EnquiryItem[];
  audit: AuditEntry[];
  ai: AiStore;
}

function makeDefaultDb(): SiteDb {
  const clone = structuredClone(DEFAULT_SITE);
  return {
    draft: clone,
    published: structuredClone(clone),
    versions: [
      {
        id: 'v-init',
        label: 'Initial Studio Seed',
        createdAt: new Date().toISOString(),
        snapshot: structuredClone(clone),
      },
    ],
  };
}

function hydrateDemoImages(db: SiteDb): SiteDb {
  const map = new Map(DEFAULT_SITE.demos.map((d) => [d.id, d.image]));
  for (const target of [db.draft, db.published]) {
    if (!target?.demos) continue;
    target.demos = target.demos.map((dm) => ({
      ...dm,
      image: dm.image || map.get(dm.id),
    }));
  }
  return db;
}

function loadStore(): PersistentStore {
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      return {
        auth: {
          pinSalt: raw.auth?.pinSalt ?? null,
          pinHash: raw.auth?.pinHash ?? null,
          recoverySalt: raw.auth?.recoverySalt ?? null,
          recoveryHash: raw.auth?.recoveryHash ?? null,
          failedAttempts: Number(raw.auth?.failedAttempts || 0),
          lockedUntil: raw.auth?.lockedUntil ?? null,
        },
        db: raw.db?.published ? hydrateDemoImages(raw.db) : makeDefaultDb(),
        enquiries: Array.isArray(raw.enquiries) ? raw.enquiries : [],
        audit: Array.isArray(raw.audit) ? raw.audit : [],
        ai: {
          provider: raw.ai?.provider || 'gemini',
          model: raw.ai?.model || 'gemini-2.5-flash',
          keys: raw.ai?.keys || {},
        },
      };
    } catch {
      // fallback to fresh store if corrupted
    }
  }
  const fresh: PersistentStore = {
    auth: {
      pinSalt: null,
      pinHash: null,
      recoverySalt: null,
      recoveryHash: null,
      failedAttempts: 0,
      lockedUntil: null,
    },
    db: makeDefaultDb(),
    enquiries: [],
    audit: [
      {
        id: 'aud-init',
        action: 'SYSTEM_INIT',
        detail: 'Initialized AAC Royal Art Creation studio datastore',
        timestamp: new Date().toISOString(),
      },
    ],
    ai: {
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      keys: {},
    },
  };
  saveStore(fresh);
  return fresh;
}

function saveStore(store: PersistentStore): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

const store = loadStore();

function addAudit(action: string, detail: string): void {
  store.audit.unshift({
    id: 'aud-' + crypto.randomUUID(),
    action,
    detail,
    timestamp: new Date().toISOString(),
  });
  store.audit = store.audit.slice(0, 120);
  saveStore(store);
}

function hashSecret(secret: string, salt?: string): { salt: string; hash: string } {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(secret, s, 64).toString('hex');
  return { salt: s, hash: h };
}

function verifyScrypt(secret: string, salt: string | null, expectedHex: string | null): boolean {
  if (!salt || !expectedHex) return false;
  const computed = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function getEnvAdminPin(): string | null {
  const raw = (process.env.ADMIN_PIN || '').trim();
  return /^\d{4,12}$/.test(raw) ? raw : null;
}

function isInitialized(): boolean {
  return Boolean(getEnvAdminPin() || (store.auth.pinSalt && store.auth.pinHash));
}

function verifyPin(pin: string): boolean {
  const envPin = getEnvAdminPin();
  if (envPin) {
    const a = Buffer.from(pin, 'utf8');
    const b = Buffer.from(envPin, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verifyScrypt(pin, store.auth.pinSalt, store.auth.pinHash);
}

// In-memory session store (2-hour TTL)
const sessions = new Map<string, { expiresAt: number; createdAt: number }>();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function purgeExpiredSessions(): void {
  const now = Date.now();
  for (const [tok, meta] of sessions.entries()) {
    if (meta.expiresAt <= now) sessions.delete(tok);
  }
}

function createSession(): string {
  purgeExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  sessions.set(token, { createdAt: now, expiresAt: now + SESSION_TTL_MS });
  return token;
}

function getTokenFromReq(req: express.Request): string | null {
  const hdr = req.headers.authorization;
  if (!hdr || !hdr.startsWith('Bearer ')) return null;
  const tok = hdr.slice(7).trim();
  return tok || null;
}

function isAuthenticated(req: express.Request): boolean {
  purgeExpiredSessions();
  const tok = getTokenFromReq(req);
  if (!tok) return false;
  const sess = sessions.get(tok);
  if (!sess || sess.expiresAt <= Date.now()) {
    sessions.delete(tok);
    return false;
  }
  return true;
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!isAuthenticated(req)) {
    res.status(401).json({ error: 'Unauthorized. Please authenticate with your PIN.' });
    return;
  }
  next();
}

function maskKey(val: string | undefined): string {
  if (!val) return '';
  if (val.length <= 8) return '••••••••';
  return val.slice(0, 4) + '••••' + val.slice(-4);
}

function listMediaAssets(): { media: MediaAsset[]; storageBytes: number } {
  const files = fs.readdirSync(UPLOAD_DIR);
  const media: MediaAsset[] = [];
  let storageBytes = 0;

  // Include built-in attached portrait
  const builtInPath = path.resolve(ROOT_DIR, 'public', HERO_PORTRAIT_URL.replace(/^\//, ''));
  if (fs.existsSync(builtInPath)) {
    const st = fs.statSync(builtInPath);
    media.push({
      name: 'Studio Portrait (Default Hero)',
      url: HERO_PORTRAIT_URL,
      size: st.size,
      builtIn: true,
    });
  }

  for (const f of files) {
    const resolved = path.resolve(UPLOAD_DIR, f);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep)) continue;
    const st = fs.statSync(resolved);
    if (!st.isFile()) continue;
    storageBytes += st.size;
    media.push({
      name: f,
      url: `/uploads/${encodeURIComponent(f)}`,
      size: st.size,
    });
  }
  return { media, storageBytes };
}

function buildAdminStatePayload() {
  purgeExpiredSessions();
  const { media, storageBytes } = listMediaAssets();
  const maskedKeys: Record<string, string> = {};
  for (const [k, v] of Object.entries(store.ai.keys)) {
    maskedKeys[k] = maskKey(v);
  }
  if (!maskedKeys.gemini && process.env.GEMINI_API_KEY) {
    maskedKeys.gemini = 'Server Env Key Active';
  }
  return {
    db: store.db,
    enquiries: store.enquiries,
    audit: store.audit,
    media,
    storageBytes,
    activeSessions: sessions.size,
    aiConfig: {
      provider: store.ai.provider,
      model: store.ai.model,
      maskedKeys,
    },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use('/uploads', express.static(UPLOAD_DIR));

  // --- Public API ---
  app.get('/api/site', (_req, res) => {
    res.json({ published: store.db.published });
  });

  app.post('/api/enquiries', (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 120);
    const phone = String(body.phone || '').trim().slice(0, 40);
    const brief = String(body.brief || '').trim().slice(0, 2000);
    if (!name || !phone || !brief) {
      res.status(400).json({ error: 'Name, WhatsApp/Phone, and Project Brief are required.' });
      return;
    }
    const item: EnquiryItem = {
      id: 'enq-' + crypto.randomUUID(),
      name,
      phone,
      email: String(body.email || '').trim().slice(0, 160),
      businessName: String(body.businessName || '').trim().slice(0, 160),
      preferredLanguage: String(body.preferredLanguage || 'English').slice(0, 40),
      serviceCategory: String(body.serviceCategory || 'Business Website Studio').slice(0, 120),
      budgetRange: String(body.budgetRange || 'Custom Quotation').slice(0, 80),
      targetDate: String(body.targetDate || '').slice(0, 40),
      referenceLink: String(body.referenceLink || '').trim().slice(0, 300),
      brief,
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    store.enquiries.unshift(item);
    store.enquiries = store.enquiries.slice(0, 250);
    addAudit('ENQUIRY_RECEIVED', `${item.name} (${item.serviceCategory})`);
    res.status(201).json({ ok: true, id: item.id });
  });

  // --- Admin Auth ---
  app.get('/api/admin/status', (req, res) => {
    const now = Date.now();
    if (store.auth.lockedUntil && store.auth.lockedUntil <= now) {
      store.auth.lockedUntil = null;
      store.auth.failedAttempts = 0;
      saveStore(store);
    }
    res.json({
      initialized: isInitialized(),
      authenticated: isAuthenticated(req),
      lockedUntil: store.auth.lockedUntil,
      envControlled: Boolean(getEnvAdminPin()),
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (isInitialized()) {
      res.status(403).json({ error: 'Admin PIN is already configured.' });
      return;
    }
    const pin = String(req.body?.pin || '').trim();
    if (!/^\d{4,12}$/.test(pin)) {
      res.status(400).json({ error: 'PIN must be 4 to 12 numeric digits.' });
      return;
    }
    const recoveryKey = 'AAC-' + crypto.randomBytes(12).toString('hex').toUpperCase();
    const hashedPin = hashSecret(pin);
    const hashedRec = hashSecret(recoveryKey);
    store.auth = {
      pinSalt: hashedPin.salt,
      pinHash: hashedPin.hash,
      recoverySalt: hashedRec.salt,
      recoveryHash: hashedRec.hash,
      failedAttempts: 0,
      lockedUntil: null,
    };
    const token = createSession();
    addAudit('ADMIN_SETUP', 'Initial owner numeric PIN configured');
    res.json({ ok: true, token, recoveryKey });
  });

  app.post('/api/admin/login', (req, res) => {
    const now = Date.now();
    if (store.auth.lockedUntil && store.auth.lockedUntil > now) {
      const mins = Math.ceil((store.auth.lockedUntil - now) / 60000);
      res.status(429).json({ error: `Vault temporarily locked. Try again in ${mins} min.` });
      return;
    }
    if (!isInitialized()) {
      res.status(400).json({ error: 'Vault not initialized yet.' });
      return;
    }
    const pin = String(req.body?.pin || '').trim();
    if (!/^\d{4,12}$/.test(pin) || !verifyPin(pin)) {
      store.auth.failedAttempts += 1;
      if (store.auth.failedAttempts >= 5) {
        store.auth.lockedUntil = now + 15 * 60 * 1000;
        addAudit('AUTH_LOCKOUT', '5 failed PIN attempts triggered 15-minute lockout');
      } else {
        saveStore(store);
      }
      const left = Math.max(0, 5 - store.auth.failedAttempts);
      res.status(401).json({
        error: left > 0 ? `Invalid PIN. ${left} attempt(s) left before lockout.` : 'Vault locked for 15 minutes.',
      });
      return;
    }
    store.auth.failedAttempts = 0;
    store.auth.lockedUntil = null;
    const token = createSession();
    addAudit('ADMIN_LOGIN', 'Authenticated Master Admin Vault session');
    res.json({ ok: true, token });
  });

  app.post('/api/admin/recover', (req, res) => {
    if (getEnvAdminPin()) {
      res.status(400).json({ error: 'ADMIN_PIN environment secret overrides local recovery.' });
      return;
    }
    const recoveryKey = String(req.body?.recoveryKey || '').trim();
    const newPin = String(req.body?.newPin || '').trim();
    if (!/^\d{4,12}$/.test(newPin)) {
      res.status(400).json({ error: 'New PIN must be 4 to 12 numeric digits.' });
      return;
    }
    if (!verifyScrypt(recoveryKey, store.auth.recoverySalt, store.auth.recoveryHash)) {
      res.status(401).json({ error: 'Invalid Owner Recovery Key.' });
      return;
    }
    const nextRecoveryKey = 'AAC-' + crypto.randomBytes(12).toString('hex').toUpperCase();
    const hashedPin = hashSecret(newPin);
    const hashedRec = hashSecret(nextRecoveryKey);
    store.auth = {
      pinSalt: hashedPin.salt,
      pinHash: hashedPin.hash,
      recoverySalt: hashedRec.salt,
      recoveryHash: hashedRec.hash,
      failedAttempts: 0,
      lockedUntil: null,
    };
    sessions.clear();
    addAudit('PIN_RECOVERED', 'Owner PIN reset via recovery key');
    res.json({ ok: true, newRecoveryKey: nextRecoveryKey });
  });

  app.post('/api/admin/logout', (req, res) => {
    const tok = getTokenFromReq(req);
    if (tok) sessions.delete(tok);
    res.json({ ok: true });
  });

  // --- Protected Admin Endpoints ---
  app.get('/api/admin/state', requireAdmin, (_req, res) => {
    res.json(buildAdminStatePayload());
  });

  app.put('/api/admin/draft', requireAdmin, (req, res) => {
    const draft = req.body?.draft as SiteContent | undefined;
    if (!draft || !draft.settings || !draft.i18n) {
      res.status(400).json({ error: 'Invalid draft payload.' });
      return;
    }
    store.db.draft = draft;
    if (!req.body?.silent) {
      addAudit('DRAFT_SAVED', 'Saved draft changes');
    } else {
      saveStore(store);
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/publish', requireAdmin, (req, res) => {
    const content = (req.body?.content as SiteContent | undefined) || store.db.draft;
    if (!content || !content.settings || !content.i18n) {
      res.status(400).json({ error: 'Invalid site payload.' });
      return;
    }
    store.db.draft = structuredClone(content);
    store.db.published = structuredClone(content);
    store.db.versions.unshift({
      id: 'v-' + crypto.randomUUID(),
      label: `Published Snapshot (${new Date().toLocaleTimeString()})`,
      createdAt: new Date().toISOString(),
      snapshot: structuredClone(content),
    });
    store.db.versions = store.db.versions.slice(0, 20);
    addAudit('SITE_PUBLISHED', 'Published draft to live site');
    res.json({ ok: true, db: store.db });
  });

  app.post('/api/admin/rollback', requireAdmin, (req, res) => {
    const versionId = String(req.body?.versionId || '');
    const found = store.db.versions.find((v) => v.id === versionId);
    if (!found) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }
    store.db.draft = structuredClone(found.snapshot);
    store.db.published = structuredClone(found.snapshot);
    addAudit('VERSION_ROLLBACK', `Restored ${found.label}`);
    res.json({ ok: true, db: store.db });
  });

  app.post('/api/admin/restore', requireAdmin, (req, res) => {
    const incoming = req.body?.db as SiteDb | undefined;
    if (!incoming?.published?.settings || !incoming?.draft?.settings) {
      res.status(400).json({ error: 'Invalid backup JSON structure.' });
      return;
    }
    store.db = incoming;
    addAudit('BACKUP_RESTORED', 'Restored site database from backup JSON');
    res.json({ ok: true, db: store.db });
  });

  app.post('/api/admin/change-pin', requireAdmin, (req, res) => {
    if (getEnvAdminPin()) {
      res.status(400).json({ error: 'ADMIN_PIN environment secret controls access.' });
      return;
    }
    const currentPin = String(req.body?.currentPin || '').trim();
    const newPin = String(req.body?.newPin || '').trim();
    if (!verifyPin(currentPin)) {
      res.status(401).json({ error: 'Current PIN is incorrect.' });
      return;
    }
    if (!/^\d{4,12}$/.test(newPin)) {
      res.status(400).json({ error: 'New PIN must be 4 to 12 numeric digits.' });
      return;
    }
    const hashed = hashSecret(newPin);
    store.auth.pinSalt = hashed.salt;
    store.auth.pinHash = hashed.hash;
    addAudit('PIN_CHANGED', 'Updated owner numeric PIN');
    res.json({ ok: true });
  });

  app.post('/api/admin/revoke-all', requireAdmin, (_req, res) => {
    sessions.clear();
    addAudit('SESSIONS_REVOKED', 'Revoked all active admin sessions');
    res.json({ ok: true });
  });

  // Media Upload / Delete with strict path confinement
  app.post('/api/admin/media', requireAdmin, (req, res) => {
    const rawName = String(req.body?.filename || 'upload.png');
    const dataUrl = String(req.body?.dataUrl || '');
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Unsupported media format. Upload PNG, JPG, WEBP, GIF, MP4, or WEBM.' });
      return;
    }
    const mime = match[1];
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'File exceeds 8MB limit.' });
      return;
    }
    const extMap: Record<string, string> = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/webp': '.webp',
      'image/gif': '.gif',
      'video/mp4': '.mp4',
      'video/webm': '.webm',
    };
    const safeBase = path.basename(rawName, path.extname(rawName)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'asset';
    const fileName = `${safeBase}-${Date.now()}${extMap[mime]}`;
    const targetPath = path.resolve(UPLOAD_DIR, fileName);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    fs.writeFileSync(targetPath, buf);
    addAudit('MEDIA_UPLOADED', fileName);
    res.status(201).json({ ok: true, url: `/uploads/${encodeURIComponent(fileName)}`, name: fileName });
  });

  app.delete('/api/admin/media', requireAdmin, (req, res) => {
    const name = path.basename(String(req.query.name || ''));
    if (!name) {
      res.status(400).json({ error: 'Filename required.' });
      return;
    }
    const targetPath = path.resolve(UPLOAD_DIR, name);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
    fs.unlinkSync(targetPath);
    addAudit('MEDIA_DELETED', name);
    res.json({ ok: true });
  });

  // Enquiries management
  app.put('/api/admin/enquiries', requireAdmin, (req, res) => {
    const id = String(req.body?.id || '');
    const status = req.body?.status;
    if (!['new', 'quoted', 'archived'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const found = store.enquiries.find((e) => e.id === id);
    if (!found) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    found.status = status;
    addAudit('ENQUIRY_UPDATED', `${found.name} marked ${status}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/enquiries', requireAdmin, (req, res) => {
    const id = String(req.query.id || '');
    const before = store.enquiries.length;
    store.enquiries = store.enquiries.filter((e) => e.id !== id);
    if (store.enquiries.length === before) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    addAudit('ENQUIRY_DELETED', `Deleted enquiry ${id}`);
    res.json({ ok: true });
  });

  // AI Integration (Server-side only)
  app.post('/api/admin/ai-config', requireAdmin, (req, res) => {
    const provider = req.body?.provider;
    if (!['gemini', 'openai', 'claude'].includes(provider)) {
      res.status(400).json({ error: 'Invalid AI provider.' });
      return;
    }
    store.ai.provider = provider;
    if (req.body?.model) store.ai.model = String(req.body.model).trim().slice(0, 80);
    const newKey = String(req.body?.apiKey || '').trim();
    if (newKey) store.ai.keys[provider] = newKey;
    addAudit('AI_CONFIG_UPDATED', `Configured ${provider} (${store.ai.model})`);
    res.json({ ok: true, aiConfig: buildAdminStatePayload().aiConfig });
  });

  app.post('/api/admin/ai-generate', requireAdmin, async (req, res) => {
    const provider = (req.body?.provider || store.ai.provider) as 'gemini' | 'openai' | 'claude';
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    try {
      if (provider === 'gemini') {
        const apiKey = store.ai.keys.gemini || process.env.GEMINI_API_KEY;
        if (!apiKey) {
          res.status(400).json({ error: 'Gemini API key is not configured.' });
          return;
        }
        const ai = new GoogleGenAI({ apiKey });
        const model = store.ai.model || 'gemini-2.5-flash';
        const response = await ai.models.generateContent({
          model,
          contents: `You are a copywriter for AAC Royal Art Creation (a Sri Lankan digital design, business website, and multilingual wedding studio). Respond concisely.\n\nRequest: ${prompt}`,
        });
        res.json({ text: response.text || '' });
        return;
      }

      if (provider === 'openai') {
        const apiKey = store.ai.keys.openai;
        if (!apiKey) {
          res.status(400).json({ error: 'OpenAI API key is not saved.' });
          return;
        }
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: store.ai.model || 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
          }),
        });
        const j = (await r.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
        if (!r.ok) {
          res.status(r.status).json({ error: j.error?.message || 'OpenAI request failed.' });
          return;
        }
        res.json({ text: j.choices?.[0]?.message?.content || '' });
        return;
      }

      if (provider === 'claude') {
        const apiKey = store.ai.keys.claude;
        if (!apiKey) {
          res.status(400).json({ error: 'Anthropic API key is not saved.' });
          return;
        }
        const r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: store.ai.model || 'claude-3-5-sonnet-latest',
            max_tokens: 600,
            messages: [{ role: 'user', content: prompt }],
          }),
        });
        const j = (await r.json()) as { content?: Array<{ text?: string }>; error?: { message?: string } };
        if (!r.ok) {
          res.status(r.status).json({ error: j.error?.message || 'Anthropic request failed.' });
          return;
        }
        res.json({ text: j.content?.[0]?.text || '' });
        return;
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'AI generation failed.' });
    }
  });

  // --- Vite / Static Mounting ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AAC Royal Art Creation running on http://0.0.0.0:${port}`);
  });
}

startServer();
