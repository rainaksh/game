import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import {WebSocket, WebSocketServer} from 'ws';
import {
  ACTIVENESS_CHEST_CATALOG,
  DAILY_CHECKIN_REWARDS,
  DEFAULT_ROOM_LAYOUT,
  GAME_CATALOG,
  GIFT_CATALOG,
  ROOM_DECOR_CATALOG,
  SHOP_ITEMS,
  TASK_CATALOG,
} from './src/data/weplayCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = path.resolve(__dirname, 'registry.db');

const CUSTOM_USER_ID_REGEX = /^[A-Z0-9]{5,16}$/;
const USERNAME_REGEX = /^[a-zA-Z0-9]{3,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_TIERS = new Set(['standard', 'creator', 'vip', 'staff']);

const ENV_SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : '';
let SESSION_SECRET = ENV_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

interface MemberRow {
  uid: string;
  custom_user_id: string;
  username: string;
  username_lower: string;
  full_name: string;
  email: string;
  phone: string;
  phone_normalized: string | null;
  tier: string;
  bio: string;
  password_hash: string;
  security_question: string;
  security_answer_hash: string;
  recovery_code_hash: string;
  status: 'pending' | 'approved' | 'rejected' | 'banned';
  status_reason: string;
  reviewed_by: string;
  created_at: string;
  updated_at: string;
}

interface AuditRow {
  id: string;
  target_uid: string;
  custom_user_id: string;
  action: string;
  reason: string;
  actor_email: string;
  created_at: string;
}

interface TokenPayload {
  sub: string;
  role: 'member' | 'admin' | 'admin_control';
  exp: number;
}

interface AuthedRequest extends Request {
  authPayload?: TokenPayload;
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    uid TEXT PRIMARY KEY,
    custom_user_id TEXT UNIQUE NOT NULL,
    username TEXT NOT NULL,
    username_lower TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL,
    phone_normalized TEXT UNIQUE,
    tier TEXT NOT NULL,
    bio TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    security_question TEXT NOT NULL,
    security_answer_hash TEXT NOT NULL,
    recovery_code_hash TEXT NOT NULL,
    status TEXT NOT NULL,
    status_reason TEXT NOT NULL,
    reviewed_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    passcode_hash TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_trail (
    id TEXT PRIMARY KEY,
    target_uid TEXT NOT NULL,
    custom_user_id TEXT NOT NULL,
    action TEXT NOT NULL,
    reason TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS member_connections (
    owner_uid TEXT NOT NULL,
    friend_uid TEXT NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY (owner_uid, friend_uid)
  );

  CREATE TABLE IF NOT EXISTS app_secrets (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

if (!ENV_SESSION_SECRET) {
  const existingSecret = db
    .prepare("SELECT value FROM app_secrets WHERE key = 'session_secret' LIMIT 1")
    .get() as {value: string} | undefined;
  if (existingSecret?.value && existingSecret.value.length >= 32) {
    SESSION_SECRET = existingSecret.value;
  } else {
    db.prepare(
      "INSERT OR REPLACE INTO app_secrets (key, value, updated_at) VALUES ('session_secret', ?, ?)"
    ).run(SESSION_SECRET, new Date().toISOString());
  }
}

db.exec(`

  CREATE TABLE IF NOT EXISTS form_responses (
    response_id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    custom_user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    username_lower TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    tier TEXT NOT NULL,
    bio TEXT NOT NULL,
    invite_ref TEXT NOT NULL DEFAULT '',
    device_label TEXT NOT NULL DEFAULT 'Web Browser',
    origin_host TEXT NOT NULL DEFAULT 'Local Server',
    status TEXT NOT NULL,
    status_reason TEXT NOT NULL DEFAULT '',
    reviewed_by TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_notifications (
    notif_id TEXT PRIMARY KEY,
    response_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    custom_user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    full_name TEXT NOT NULL,
    applicant_email TEXT NOT NULL,
    device_label TEXT NOT NULL DEFAULT 'Web Browser',
    origin_host TEXT NOT NULL DEFAULT 'Local Server',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`);

db.exec(`
  INSERT OR IGNORE INTO form_responses (
    response_id, uid, custom_user_id, username, username_lower, full_name,
    email, phone, tier, bio, invite_ref, device_label, origin_host,
    status, status_reason, reviewed_by, submitted_at, updated_at
  )
  SELECT
    'resp_' || uid, uid, custom_user_id, username, username_lower, full_name,
    email, phone, tier, bio, '', 'Saved Member Record', 'Primary Server',
    status, status_reason, reviewed_by, created_at, updated_at
  FROM members;
`);

const safeMemberMigrations = [
  "ALTER TABLE members ADD COLUMN invited_by_uid TEXT NOT NULL DEFAULT '';",
  'ALTER TABLE members ADD COLUMN invite_reward_count INTEGER NOT NULL DEFAULT 0;',
];
for (const sql of safeMemberMigrations) {
  try {
    db.exec(sql);
  } catch {
    // column already exists
  }
}

const PREV_DEFAULT_ADMIN_PASSCODE_HASH =
  'f2e12c37aa5eadeec8c92741604f139a:60cddce79799796353df8fd433ee3670669726e406dae3ffebfd8a87fcc0b68cf69266b8aea06583333f03572779e8bcf3792bf5d0bd135ab93c5cdbe7b9184d';

const DEFAULT_ADMIN_PASSCODE_HASH =
  '18a090ad94992ad6d13bb92c71c311df:924c37364804cf5285e972a0e3f766df6fe2a2f98614669da8a52d6087e4154346fade8b69a58b15df3b3f81f8a496915c9707ec093aa43d2f4746a9c0c1db38';

db.prepare(
  'INSERT OR IGNORE INTO admin_config (id, passcode_hash, updated_at) VALUES (1, ?, ?)'
).run(DEFAULT_ADMIN_PASSCODE_HASH, new Date().toISOString());

db.prepare(
  'UPDATE admin_config SET passcode_hash = ?, updated_at = ? WHERE id = 1 AND passcode_hash = ?'
).run(DEFAULT_ADMIN_PASSCODE_HASH, new Date().toISOString(), PREV_DEFAULT_ADMIN_PASSCODE_HASH);

try {
  db.exec("ALTER TABLE admin_config ADD COLUMN admin_user_id TEXT NOT NULL DEFAULT 'ADMIN';");
} catch {
  // column already exists
}

const adminLoginAttempts = new Map<string, {count: number; lockedUntil: number}>();
const MAX_ADMIN_FAILURES = 5;
const ADMIN_LOCKOUT_MS = 60 * 1000;

function hashSecret(raw: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(raw: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const candidate = crypto.scryptSync(raw, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

const DUMMY_HASH = hashSecret('dummy_constant_time_check_secret');

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function signToken(sub: string, role: TokenPayload['role']): string {
  const payload: TokenPayload = {
    sub,
    role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('hex');
  return `${payloadB64}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigHex] = parts;
  if (!payloadB64 || !sigHex) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('hex');

  if (!timingSafeCompareStrings(sigHex, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (
      parsed.role !== 'member' &&
      parsed.role !== 'admin' &&
      parsed.role !== 'admin_control'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'RC';
  for (let i = 0; i < 8; i++) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}

function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 15);
}

function sanitizeText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLength);
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function maskPhone(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length < 4) return 'Not set';
  return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

function toMemberDto(row: MemberRow) {
  return {
    uid: row.uid,
    customUserId: row.custom_user_id,
    username: row.username,
    usernameLower: row.username_lower,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    tier: row.tier,
    bio: row.bio,
    status: row.status,
    statusReason: row.status_reason,
    reviewedBy: row.reviewed_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toAuditDto(row: AuditRow) {
  return {
    id: row.id,
    targetUid: row.target_uid,
    customUserId: row.custom_user_id,
    action: row.action,
    reason: row.reason,
    actorEmail: row.actor_email,
    createdAt: row.created_at,
  };
}

function findMemberByIdentifier(identifier: string): MemberRow | undefined {
  const trimmed = identifier.trim();
  if (!trimmed) return undefined;

  const upperId = trimmed.toUpperCase();
  const lowerVal = trimmed.toLowerCase();
  const digits = normalizePhone(trimmed);
  const phoneLookup = digits.length >= 7 ? digits : '__NO_PHONE_MATCH__';

  return db
    .prepare(
      `SELECT * FROM members
       WHERE custom_user_id = ?
          OR username_lower = ?
          OR email = ?
          OR phone_normalized = ?
       LIMIT 1`
    )
    .get(upperId, lowerVal, lowerVal, phoneLookup) as MemberRow | undefined;
}

function insertAuditLog(
  targetUid: string,
  customUserId: string,
  action: string,
  reason: string,
  actorEmail: string
): void {
  const id = `log_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  db.prepare(
    `INSERT INTO audit_trail (id, target_uid, custom_user_id, action, reason, actor_email, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    targetUid,
    customUserId,
    action,
    reason.slice(0, 240),
    actorEmail.slice(0, 120),
    new Date().toISOString()
  );
}

function requireAuth(role: 'member' | 'admin') {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const token = header.slice(7).trim();
    const payload = verifyToken(token);
    if (!payload || payload.role !== role) {
      res.status(403).json({error: 'Invalid or expired session token.'});
      return;
    }
    req.authPayload = payload;
    next();
  };
}

function requireControlAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({error: 'Administrator authentication required.'});
    return;
  }
  const adminToken = header.slice(7).trim();
  const adminPayload = verifyToken(adminToken);
  if (!adminPayload || adminPayload.role !== 'admin') {
    res.status(403).json({error: 'Invalid or expired administrator session.'});
    return;
  }

  const controlHeader = req.headers['x-admin-control-token'];
  const controlToken = typeof controlHeader === 'string' ? controlHeader.trim() : '';
  const controlPayload = controlToken ? verifyToken(controlToken) : null;
  if (!controlPayload || controlPayload.role !== 'admin_control') {
    res.status(403).json({error: 'Control Center is locked. Enter control password to unlock.'});
    return;
  }
  req.authPayload = adminPayload;
  next();
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function getConfiguredAdminUserId(): string {
  const envId = (process.env.ADMIN_USER_ID || '').trim().toUpperCase();
  if (envId) return envId;
  const stored = db
    .prepare('SELECT admin_user_id FROM admin_config WHERE id = 1 LIMIT 1')
    .get() as {admin_user_id?: string} | undefined;
  return (stored?.admin_user_id || 'ADMIN').trim().toUpperCase() || 'ADMIN';
}

function verifyStoredAdminHash(passcode: string): boolean {
  const stored = db
    .prepare('SELECT passcode_hash FROM admin_config WHERE id = 1 LIMIT 1')
    .get() as {passcode_hash: string} | undefined;
  const hashToCheck = stored ? stored.passcode_hash : DEFAULT_ADMIN_PASSCODE_HASH;
  return verifySecret(passcode, hashToCheck);
}

function verifyAdminPasscodeCandidate(passcode: string): boolean {
  const envPass = getEnvAdminPasscode();
  const envOk = envPass ? timingSafeCompareStrings(passcode, envPass) : false;
  const dbOk = verifyStoredAdminHash(passcode);
  return envOk || dbOk;
}

function verifyControlPasscodeCandidate(passcode: string): boolean {
  const controlEnv = (process.env.ADMIN_CONTROL_PASSCODE || '').trim();
  if (controlEnv) {
    return timingSafeCompareStrings(passcode, controlEnv);
  }
  return verifyStoredAdminHash(passcode);
}

const app = express();
app.use(express.json({limit: '10mb'}));

// --- Public Availability Check (No PII) ---
app.get('/api/check-availability', (req: Request, res: Response) => {
  const rawId = typeof req.query.customUserId === 'string' ? req.query.customUserId.trim() : '';
  const rawUsername = typeof req.query.username === 'string' ? req.query.username.trim() : '';

  let customUserIdStatus: 'idle' | 'invalid' | 'available' | 'taken' | 'banned' = 'idle';
  if (rawId) {
    const upper = rawId.toUpperCase();
    if (!CUSTOM_USER_ID_REGEX.test(upper)) {
      customUserIdStatus = 'invalid';
    } else {
      const existing = db
        .prepare('SELECT status FROM members WHERE custom_user_id = ? LIMIT 1')
        .get(upper) as {status: string} | undefined;
      if (!existing) {
        customUserIdStatus = 'available';
      } else {
        customUserIdStatus = existing.status === 'banned' ? 'banned' : 'taken';
      }
    }
  }

  let usernameStatus: 'idle' | 'invalid' | 'available' | 'taken' = 'idle';
  if (rawUsername) {
    if (!USERNAME_REGEX.test(rawUsername)) {
      usernameStatus = 'invalid';
    } else {
      const existing = db
        .prepare('SELECT uid FROM members WHERE username_lower = ? LIMIT 1')
        .get(rawUsername.toLowerCase()) as {uid: string} | undefined;
      usernameStatus = existing ? 'taken' : 'available';
    }
  }

  res.json({customUserIdStatus, usernameStatus});
});

// --- Member Registration ---
app.post('/api/auth/register', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const rawCustomUserId = sanitizeText(body.customUserId, 16).toUpperCase();
  const rawUsername = sanitizeText(body.username, 20);
  const fullName = sanitizeText(body.fullName, 80);
  const email = sanitizeText(body.email, 120).toLowerCase();
  const phone = sanitizeText(body.phone, 20);
  const phoneNorm = normalizePhone(phone);
  const tier = VALID_TIERS.has(String(body.tier)) ? String(body.tier) : 'standard';
  const bio = sanitizeText(body.bio, 280);
  const password = typeof body.password === 'string' ? body.password : '';
  const securityQuestion = sanitizeText(body.securityQuestion, 140);
  const securityAnswer = sanitizeText(body.securityAnswer, 120).toLowerCase();
  const rawInviteRef = sanitizeText(body.inviteRef, 32);

  if (!CUSTOM_USER_ID_REGEX.test(rawCustomUserId)) {
    res.status(400).json({
      error: 'User ID must be 5-16 letters and numbers only (no symbols or spaces).',
    });
    return;
  }
  if (!USERNAME_REGEX.test(rawUsername)) {
    res.status(400).json({
      error: 'Username must be 3-20 letters and numbers only (no symbols or spaces).',
    });
    return;
  }
  if (fullName.length < 2) {
    res.status(400).json({error: 'Full Name must be at least 2 characters.'});
    return;
  }
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({error: 'Please enter a valid email address.'});
    return;
  }
  if (phoneNorm.length < 7 || phoneNorm.length > 15) {
    res.status(400).json({
      error: 'Please enter a valid mobile number (7 to 15 digits) for login & recovery.',
    });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({error: 'Password must be between 8 and 128 characters.'});
    return;
  }
  if (securityQuestion.length < 5 || securityAnswer.length < 2) {
    res.status(400).json({
      error: 'Security question and recovery answer (min 2 characters) are required.',
    });
    return;
  }

  let inviter: MemberRow | undefined;
  if (rawInviteRef) {
    inviter = db
      .prepare(
        `SELECT * FROM members
         WHERE (custom_user_id = ? OR username_lower = ?)
           AND status != 'banned'
         LIMIT 1`
      )
      .get(rawInviteRef.toUpperCase(), rawInviteRef.toLowerCase()) as
      | MemberRow
      | undefined;
    if (!inviter) {
      res.status(404).json({
        error: `Invite User ID or Username "${rawInviteRef}" was not found. Leave blank or enter a valid member ID/username.`,
      });
      return;
    }
  }

  const conflictId = db
    .prepare('SELECT status FROM members WHERE custom_user_id = ? LIMIT 1')
    .get(rawCustomUserId) as {status: string} | undefined;
  if (conflictId) {
    res.status(409).json({
      error:
        conflictId.status === 'banned'
          ? `User ID "${rawCustomUserId}" is permanently banned.`
          : `User ID "${rawCustomUserId}" is already registered.`,
    });
    return;
  }

  const usernameLower = rawUsername.toLowerCase();
  if (
    db
      .prepare('SELECT uid FROM members WHERE username_lower = ? LIMIT 1')
      .get(usernameLower)
  ) {
    res.status(409).json({error: `Username "${rawUsername}" is already taken.`});
    return;
  }
  if (
    db.prepare('SELECT uid FROM members WHERE email = ? LIMIT 1').get(email)
  ) {
    res.status(409).json({
      error: 'An account with this email already exists. Try logging in or recovering.',
    });
    return;
  }
  if (
    db
      .prepare('SELECT uid FROM members WHERE phone_normalized = ? LIMIT 1')
      .get(phoneNorm)
  ) {
    res.status(409).json({
      error: 'This mobile number is already linked to another member account.',
    });
    return;
  }

  const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();
  const recoveryCode = generateRecoveryCode();
  const passwordHash = hashSecret(password);
  const answerHash = hashSecret(securityAnswer);
  const recoveryCodeHash = hashSecret(recoveryCode);

  try {
    db.exec('BEGIN');
    db.prepare(
      `INSERT INTO members (
        uid, custom_user_id, username, username_lower, full_name, email,
        phone, phone_normalized, tier, bio, password_hash,
        security_question, security_answer_hash, recovery_code_hash,
        status, status_reason, reviewed_by, invited_by_uid, invite_reward_count,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, 0, ?, ?)`
    ).run(
      uid,
      rawCustomUserId,
      rawUsername,
      usernameLower,
      fullName,
      email,
      phone,
      phoneNorm,
      tier,
      bio,
      passwordHash,
      securityQuestion,
      answerHash,
      recoveryCodeHash,
      inviter ? inviter.uid : '',
      now,
      now
    );

    insertAuditLog(
      uid,
      rawCustomUserId,
      'register',
      inviter
        ? `Self-registered via invite from ${inviter.custom_user_id} (${inviter.username}).`
        : 'Self-registered with symbol-free User ID and recovery credentials.',
      email
    );

    const reqDevice = sanitizeText(
      body.deviceLabel || req.headers['user-agent'],
      120
    ) || 'Web Device';
    const reqOrigin = sanitizeText(
      body.originHost || req.headers.host,
      120
    ) || 'rainaksh-verse';
    const responseId = `resp_${uid}`;
    const notifId = `notif_${crypto.randomBytes(6).toString('hex')}`;

    db.prepare(
      `INSERT OR REPLACE INTO form_responses (
        response_id, uid, custom_user_id, username, username_lower,
        full_name, email, phone, tier, bio, invite_ref,
        device_label, origin_host, status, status_reason, reviewed_by,
        submitted_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, ?)`
    ).run(
      responseId,
      uid,
      rawCustomUserId,
      rawUsername,
      usernameLower,
      fullName,
      email,
      phone,
      tier,
      bio,
      rawInviteRef,
      reqDevice,
      reqOrigin,
      now,
      now
    );

    db.prepare(
      `INSERT INTO admin_notifications (
        notif_id, response_id, kind, title, message,
        custom_user_id, username, full_name, applicant_email,
        device_label, origin_host, is_read, created_at
      ) VALUES (?, ?, 'new_registration', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      notifId,
      responseId,
      `New Form Filled: ${fullName} (@${rawUsername})`,
      `${fullName} submitted registration for ID ${rawCustomUserId} (${tier.toUpperCase()}) from ${reqOrigin}.`,
      rawCustomUserId,
      rawUsername,
      fullName,
      email,
      reqDevice,
      reqOrigin,
      now
    );

    if (inviter) {
      db.prepare(
        'UPDATE members SET invite_reward_count = invite_reward_count + 1, updated_at = ? WHERE uid = ?'
      ).run(now, inviter.uid);

      const createdMember = db
        .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
        .get(uid) as unknown as MemberRow;
      const newProfile = ensurePlayerProfileForMember(createdMember);
      const inviterProfile = ensurePlayerProfileForMember(inviter);

      db.prepare(
        'UPDATE player_profiles SET gold = gold + 150, orange_coins = orange_coins + 100, updated_at = ? WHERE profile_id = ?'
      ).run(now, newProfile.profile_id);
      db.prepare(
        'UPDATE player_profiles SET gold = gold + 250, orange_coins = orange_coins + 150, updated_at = ? WHERE profile_id = ?'
      ).run(now, inviterProfile.profile_id);

      db.prepare(
        'INSERT OR IGNORE INTO member_connections (owner_uid, friend_uid, added_at) VALUES (?, ?, ?)'
      ).run(inviter.uid, uid, now);
      db.prepare(
        'INSERT OR IGNORE INTO member_connections (owner_uid, friend_uid, added_at) VALUES (?, ?, ?)'
      ).run(uid, inviter.uid, now);
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Registration failed.',
    });
    return;
  }

  const row = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as unknown as MemberRow;
  ensurePlayerProfileForMember(row);
  const token = signToken(uid, 'member');

  res.status(201).json({
    token,
    member: toMemberDto(row),
    recoveryCode,
    invitedBy: inviter ? inviter.custom_user_id : null,
  });
});

// --- Multi-Identifier Member Login (Username / User ID / Mobile Number / Email + Password) ---
app.post('/api/auth/login', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const identifier = sanitizeText(body.identifier, 120);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!identifier || !password) {
    res.status(400).json({
      error: 'Enter your Username, User ID, Mobile Number, or Email and Password.',
    });
    return;
  }

  const member = findMemberByIdentifier(identifier);
  if (!member) {
    verifySecret(password, DUMMY_HASH);
    res.status(401).json({error: 'Invalid credentials. Please check your details.'});
    return;
  }

  const passwordValid =
    member.password_hash !== '__CLOUD_SYNCED_PENDING_LOGIN__' &&
    verifySecret(password, member.password_hash);
  if (!passwordValid) {
    res.status(401).json({error: 'Invalid password. Use Account Recovery if forgotten.'});
    return;
  }

  if (member.status === 'banned') {
    res.status(403).json({
      error: `User ID ${member.custom_user_id} is banned: ${
        member.status_reason || 'Suspended by administrator.'
      }`,
      status: 'banned',
    });
    return;
  }

  const token = signToken(member.uid, 'member');
  ensurePlayerProfileForMember(member);
  res.json({
    token,
    member: toMemberDto(member),
  });
});

// --- Cross-Device Cloud Vault Exchange (Syncs Firestore-verified logins to local server & mints real session token) ---
app.post('/api/auth/cloud-exchange', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const password = typeof body.password === 'string' ? body.password : '';
  const saltHex = typeof body.saltHex === 'string' ? body.saltHex.trim() : '';
  const verifierHex = typeof body.verifierHex === 'string' ? body.verifierHex.trim() : '';
  const cloudMember = (body.cloudMember || {}) as Record<string, unknown>;

  if (!password || password.length < 8) {
    res.status(400).json({error: 'Valid account password required for cross-device exchange.'});
    return;
  }

  const rawCustomUserId = sanitizeText(cloudMember.customUserId, 16).toUpperCase();
  const rawUsername = sanitizeText(cloudMember.username, 20);
  const fullName = sanitizeText(cloudMember.fullName, 80);
  const email = sanitizeText(cloudMember.email, 120).toLowerCase();
  const phone = sanitizeText(cloudMember.phone, 20);
  const phoneNorm = normalizePhone(phone);
  const tier = VALID_TIERS.has(String(cloudMember.tier)) ? String(cloudMember.tier) : 'standard';
  const bio = sanitizeText(cloudMember.bio, 280);
  const cloudUid = sanitizeText(cloudMember.uid, 128).replace(/[^a-zA-Z0-9_-]/g, '_');
  const cloudStatusRaw = String(cloudMember.status || 'pending');
  const cloudStatus: MemberRow['status'] =
    cloudStatusRaw === 'approved' ||
    cloudStatusRaw === 'rejected' ||
    cloudStatusRaw === 'banned'
      ? cloudStatusRaw
      : 'pending';
  const statusReason = sanitizeText(cloudMember.statusReason, 240);
  const reviewedBy = sanitizeText(cloudMember.reviewedBy, 120);

  if (
    !CUSTOM_USER_ID_REGEX.test(rawCustomUserId) ||
    !USERNAME_REGEX.test(rawUsername) ||
    !EMAIL_REGEX.test(email) ||
    !cloudUid
  ) {
    res.status(400).json({error: 'Incomplete cloud member payload.'});
    return;
  }

  // Verify the client proved possession of the Firestore cloudVault secret before trusting payload
  if (saltHex && verifierHex) {
    const computed = crypto
      .createHash('sha256')
      .update(`${saltHex}:${password}`)
      .digest('hex');
    if (!timingSafeCompareStrings(computed, verifierHex)) {
      res.status(401).json({error: 'Cloud credential verification failed.'});
      return;
    }
  } else {
    res.status(401).json({error: 'Missing cryptographic vault proof.'});
    return;
  }

  const usernameLower = rawUsername.toLowerCase();
  const phoneLookup = phoneNorm.length >= 7 ? phoneNorm : '__NO_PHONE_MATCH__';
  let existing = db
    .prepare(
      `SELECT * FROM members
       WHERE uid = ? OR custom_user_id = ? OR username_lower = ? OR email = ? OR phone_normalized = ?
       LIMIT 1`
    )
    .get(cloudUid, rawCustomUserId, usernameLower, email, phoneLookup) as MemberRow | undefined;

  const now = new Date().toISOString();

  if (existing) {
    if (existing.password_hash === '__CLOUD_SYNCED_PENDING_LOGIN__') {
      const upgradedHash = hashSecret(password);
      db.prepare('UPDATE members SET password_hash = ?, updated_at = ? WHERE uid = ?').run(
        upgradedHash,
        now,
        existing.uid
      );
      existing = db
        .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
        .get(existing.uid) as unknown as MemberRow;
    } else if (!verifySecret(password, existing.password_hash)) {
      res.status(401).json({error: 'Invalid password for existing member account.'});
      return;
    }
    if (existing.status === 'banned' || cloudStatus === 'banned') {
      res.status(403).json({
        error: `User ID ${existing.custom_user_id} is banned: ${
          existing.status_reason || statusReason || 'Suspended by administrator.'
        }`,
        status: 'banned',
      });
      return;
    }
    if (
      cloudStatus !== existing.status &&
      (existing.status === 'pending' || cloudStatus === 'approved' || cloudStatus === 'rejected')
    ) {
      db.prepare(
        `UPDATE members SET status = ?, status_reason = ?, reviewed_by = ?, updated_at = ? WHERE uid = ?`
      ).run(cloudStatus, statusReason, reviewedBy || 'Cloud Sync', now, existing.uid);
      existing = db
        .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
        .get(existing.uid) as unknown as MemberRow;
    }
    const profileRow = ensurePlayerProfileForMember(existing);
    maybeApplyCloudSnapshot(profileRow, body.profileSnapshot, false);
    if (Array.isArray(body.cloudGifts)) {
      mergeCloudGiftLogs(profileRow, body.cloudGifts, false);
    }
    const token = signToken(existing.uid, 'member');
    res.json({token, member: toMemberDto(existing), syncedFromCloud: false});
    return;
  }

  if (cloudStatus === 'banned') {
    res.status(403).json({error: 'This account has been suspended by Admin Control.'});
    return;
  }

  const passwordHash = hashSecret(password);
  const fallbackAnswerHash = hashSecret(rawCustomUserId.toLowerCase());
  const fallbackRecoveryHash = hashSecret(generateRecoveryCode());
  const createdAt =
    typeof cloudMember.createdAt === 'string' && cloudMember.createdAt
      ? cloudMember.createdAt
      : now;

  try {
    db.exec('BEGIN');
    db.prepare(
      `INSERT INTO members (
        uid, custom_user_id, username, username_lower, full_name, email,
        phone, phone_normalized, tier, bio, password_hash,
        security_question, security_answer_hash, recovery_code_hash,
        status, status_reason, reviewed_by, invited_by_uid, invite_reward_count,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)`
    ).run(
      cloudUid,
      rawCustomUserId,
      rawUsername,
      usernameLower,
      fullName || rawUsername,
      email,
      phone,
      phoneNorm.length >= 7 ? phoneNorm : null,
      tier,
      bio,
      passwordHash,
      'Cloud synced account verification',
      fallbackAnswerHash,
      fallbackRecoveryHash,
      cloudStatus,
      statusReason,
      reviewedBy,
      createdAt,
      now
    );

    db.prepare(
      `INSERT OR IGNORE INTO form_responses (
        response_id, uid, custom_user_id, username, username_lower,
        full_name, email, phone, tier, bio, invite_ref,
        device_label, origin_host, status, status_reason, reviewed_by,
        submitted_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'Multi-Device Cloud Sync', 'Cloud Vault', ?, ?, ?, ?, ?)`
    ).run(
      `resp_${cloudUid}`,
      cloudUid,
      rawCustomUserId,
      rawUsername,
      usernameLower,
      fullName || rawUsername,
      email,
      phone,
      tier,
      bio,
      cloudStatus,
      statusReason,
      reviewedBy,
      createdAt,
      now
    );

    insertAuditLog(
      cloudUid,
      rawCustomUserId,
      'register',
      'Cross-device Cloud Vault login hydrated member profile cleanly.',
      email
    );
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Cross-device account sync failed.',
    });
    return;
  }

  const hydrated = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(cloudUid) as unknown as MemberRow;
  const profileRow = ensurePlayerProfileForMember(hydrated);
  maybeApplyCloudSnapshot(profileRow, body.profileSnapshot, true);
  if (Array.isArray(body.cloudGifts)) {
    mergeCloudGiftLogs(profileRow, body.cloudGifts, true);
  }
  const token = signToken(hydrated.uid, 'member');

  res.json({
    token,
    member: toMemberDto(hydrated),
    syncedFromCloud: true,
  });
});

// --- Authenticated Member Profile & Pending Edits ---
app.get('/api/member/me', requireAuth('member'), (req: AuthedRequest, res: Response) => {
  const uid = req.authPayload!.sub;
  const member = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as MemberRow | undefined;
  if (!member) {
    res.status(404).json({error: 'Member record not found.'});
    return;
  }
  res.json({member: toMemberDto(member)});
});

app.patch('/api/member/me', requireAuth('member'), (req: AuthedRequest, res: Response) => {
  const uid = req.authPayload!.sub;
  const member = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as MemberRow | undefined;
  if (!member) {
    res.status(404).json({error: 'Member record not found.'});
    return;
  }
  if (member.status !== 'pending') {
    res.status(403).json({
      error: 'Profile details are locked after final administrator review.',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const fullName = sanitizeText(body.fullName, 80);
  const phone = sanitizeText(body.phone, 20);
  const phoneNorm = normalizePhone(phone);
  const tier = VALID_TIERS.has(String(body.tier)) ? String(body.tier) : member.tier;
  const bio = sanitizeText(body.bio, 280);

  if (fullName.length < 2) {
    res.status(400).json({error: 'Full Name must be at least 2 characters.'});
    return;
  }
  if (phoneNorm.length < 7 || phoneNorm.length > 15) {
    res.status(400).json({error: 'Mobile number must be 7 to 15 digits.'});
    return;
  }

  const conflictPhone = db
    .prepare('SELECT uid FROM members WHERE phone_normalized = ? AND uid != ? LIMIT 1')
    .get(phoneNorm, uid);
  if (conflictPhone) {
    res.status(409).json({error: 'Mobile number is already linked to another member.'});
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE members
     SET full_name = ?, phone = ?, phone_normalized = ?, tier = ?, bio = ?, updated_at = ?
     WHERE uid = ?`
  ).run(fullName, phone, phoneNorm, tier, bio, now, uid);

  const updated = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as unknown as MemberRow;
  res.json({member: toMemberDto(updated)});
});

// --- Forgot User ID, Password & Member Details Recovery ---
app.post('/api/auth/recover/lookup', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const queryVal = sanitizeText(body.query, 120);
  if (!queryVal) {
    res.status(400).json({
      error: 'Enter your registered Email, Mobile Number, Username, or User ID.',
    });
    return;
  }

  const member = findMemberByIdentifier(queryVal);
  if (!member) {
    res.status(404).json({error: 'No registered member matched that Email, Number, or ID.'});
    return;
  }

  res.json({
    found: true,
    maskedEmail: maskEmail(member.email),
    maskedPhone: maskPhone(member.phone),
    securityQuestion: member.security_question,
  });
});

app.post('/api/auth/recover/verify', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const queryVal = sanitizeText(body.query, 120);
  const method = body.method === 'recovery_code' ? 'recovery_code' : 'security_answer';
  const verificationInput =
    typeof body.verificationInput === 'string' ? body.verificationInput.trim() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!queryVal || !verificationInput) {
    res.status(400).json({error: 'Account lookup and verification input are required.'});
    return;
  }

  const member = findMemberByIdentifier(queryVal);
  if (!member) {
    verifySecret(verificationInput, DUMMY_HASH);
    res.status(404).json({error: 'Account not found.'});
    return;
  }

  const verified =
    method === 'recovery_code'
      ? verifySecret(verificationInput.toUpperCase(), member.recovery_code_hash)
      : verifySecret(verificationInput.toLowerCase(), member.security_answer_hash);

  if (!verified) {
    res.status(401).json({
      error:
        method === 'recovery_code'
          ? 'Recovery backup code did not match.'
          : 'Security question answer did not match.',
    });
    return;
  }

  if (newPassword && (newPassword.length < 8 || newPassword.length > 128)) {
    res.status(400).json({
      error: 'New password must be between 8 and 128 characters.',
    });
    return;
  }

  const now = new Date().toISOString();
  let passwordUpdated = false;

  try {
    db.exec('BEGIN');
    if (newPassword) {
      const nextHash = hashSecret(newPassword);
      db.prepare('UPDATE members SET password_hash = ?, updated_at = ? WHERE uid = ?').run(
        nextHash,
        now,
        member.uid
      );
      passwordUpdated = true;
    }
    insertAuditLog(
      member.uid,
      member.custom_user_id,
      'recover',
      passwordUpdated
        ? `Recovered User ID/details and reset password via ${method}.`
        : `Recovered User ID and account details via ${method}.`,
      member.email
    );
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Recovery update failed.',
    });
    return;
  }

  const refreshed = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(member.uid) as unknown as MemberRow;

  res.json({
    recovered: true,
    passwordUpdated,
    member: toMemberDto(refreshed),
  });
});

// --- Admin Authentication (Platform Admin User ID + Password) ---
app.get('/api/admin/status', (_req: Request, res: Response) => {
  const envPass = getEnvAdminPasscode();
  if (envPass) {
    res.json({configured: true, usingEnv: true, requiresAdminId: true});
    return;
  }
  const stored = db
    .prepare('SELECT id FROM admin_config WHERE id = 1 LIMIT 1')
    .get() as {id: number} | undefined;
  res.json({configured: Boolean(stored), usingEnv: false, requiresAdminId: true});
});

app.post('/api/admin/bootstrap', (_req: Request, res: Response) => {
  res.status(403).json({
    error: 'Administrator access is already configured. Sign in with your Admin User ID and Password.',
  });
});

app.post('/api/admin/login', (req: Request, res: Response) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const attempt = adminLoginAttempts.get(clientIp);
  if (attempt && attempt.lockedUntil > Date.now()) {
    const waitSec = Math.ceil((attempt.lockedUntil - Date.now()) / 1000);
    res.status(429).json({
      error: `Too many invalid admin attempts. Try again in ${waitSec}s.`,
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const adminId = sanitizeText(body.adminId, 24).toUpperCase();
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  if (!adminId || !passcode) {
    res.status(400).json({error: 'Administrator User ID and password are required.'});
    return;
  }

  const recordFailure = () => {
    const prev = adminLoginAttempts.get(clientIp) || {count: 0, lockedUntil: 0};
    const nextCount = prev.count + 1;
    adminLoginAttempts.set(clientIp, {
      count: nextCount,
      lockedUntil: nextCount >= MAX_ADMIN_FAILURES ? Date.now() + ADMIN_LOCKOUT_MS : 0,
    });
  };

  const expectedAdminId = getConfiguredAdminUserId();
  const idMatched = timingSafeCompareStrings(adminId, expectedAdminId);
  const passMatched = verifyAdminPasscodeCandidate(passcode);

  if (!idMatched || !passMatched) {
    recordFailure();
    res.status(401).json({error: 'Invalid Administrator User ID or password.'});
    return;
  }

  adminLoginAttempts.delete(clientIp);
  const token = signToken('admin', 'admin');
  res.json({token, adminLabel: `Administrator (${expectedAdminId})`});
});

app.get('/api/admin/control/credentials', requireControlAuth, (_req: AuthedRequest, res: Response) => {
  const stored = db
    .prepare('SELECT updated_at FROM admin_config WHERE id = 1 LIMIT 1')
    .get() as {updated_at?: string} | undefined;
  res.json({
    adminUserId: getConfiguredAdminUserId(),
    updatedAt: stored?.updated_at || new Date().toISOString(),
  });
});

app.post('/api/admin/control/credentials', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const nextAdminId = sanitizeText(body.adminUserId, 24).toUpperCase();
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

  if (!/^[A-Z0-9]{3,20}$/.test(nextAdminId)) {
    res.status(400).json({
      error: 'Admin User ID must be 3–20 English letters or numbers (zero symbols).',
    });
    return;
  }
  if (newPassword && (newPassword.length < 8 || newPassword.length > 128)) {
    res.status(400).json({
      error: 'New Admin Password must be between 8 and 128 characters.',
    });
    return;
  }

  const now = new Date().toISOString();
  if (newPassword) {
    const nextHash = hashSecret(newPassword);
    db.prepare(
      'UPDATE admin_config SET admin_user_id = ?, passcode_hash = ?, updated_at = ? WHERE id = 1'
    ).run(nextAdminId, nextHash, now);
  } else {
    db.prepare(
      'UPDATE admin_config SET admin_user_id = ?, updated_at = ? WHERE id = 1'
    ).run(nextAdminId, now);
  }

  insertAuditLog(
    'admin',
    nextAdminId,
    'admin_update',
    newPassword
      ? 'Updated Administrator User ID and Password.'
      : 'Updated Administrator User ID.',
    nextAdminId
  );

  res.json({
    updated: true,
    adminUserId: nextAdminId,
    message: newPassword
      ? `Saved Admin User ID (${nextAdminId}) and updated Admin Password.`
      : `Saved Admin User ID (${nextAdminId}).`,
  });
});

app.post('/api/admin/control/unlock', requireAuth('admin'), (req: AuthedRequest, res: Response) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const attempt = adminLoginAttempts.get(clientIp);
  if (attempt && attempt.lockedUntil > Date.now()) {
    const waitSec = Math.ceil((attempt.lockedUntil - Date.now()) / 1000);
    res.status(429).json({
      error: `Too many invalid control password attempts. Try again in ${waitSec}s.`,
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  if (!passcode) {
    res.status(400).json({error: 'Control password is required.'});
    return;
  }

  if (!verifyControlPasscodeCandidate(passcode)) {
    const prev = adminLoginAttempts.get(clientIp) || {count: 0, lockedUntil: 0};
    const nextCount = prev.count + 1;
    adminLoginAttempts.set(clientIp, {
      count: nextCount,
      lockedUntil: nextCount >= MAX_ADMIN_FAILURES ? Date.now() + ADMIN_LOCKOUT_MS : 0,
    });
    res.status(401).json({error: 'Invalid control password.'});
    return;
  }

  adminLoginAttempts.delete(clientIp);
  const controlToken = signToken('admin_control', 'admin_control');
  res.json({unlocked: true, controlToken});
});

// --- Protected Admin Routes ---
app.get('/api/admin/members', requireAuth('admin'), (_req: AuthedRequest, res: Response) => {
  const members = db
    .prepare('SELECT * FROM members ORDER BY created_at DESC')
    .all() as unknown as MemberRow[];
  const logs = db
    .prepare('SELECT * FROM audit_trail ORDER BY created_at DESC LIMIT 60')
    .all() as unknown as AuditRow[];

  res.json({
    members: members.map(toMemberDto),
    auditLogs: logs.map(toAuditDto),
  });
});

app.post('/api/admin/enroll', requireAuth('admin'), (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const rawCustomUserId = sanitizeText(body.customUserId, 16).toUpperCase();
  const rawUsername = sanitizeText(body.username, 20);
  const fullName = sanitizeText(body.fullName, 80);
  const email = sanitizeText(body.email, 120).toLowerCase();
  const phone = sanitizeText(body.phone, 20);
  const phoneNormRaw = normalizePhone(phone);
  const phoneNorm = phoneNormRaw.length >= 7 ? phoneNormRaw : null;
  const tier = VALID_TIERS.has(String(body.tier)) ? String(body.tier) : 'standard';
  const initialStatus = body.initialStatus === 'approved' ? 'approved' : 'pending';
  const tempPassword =
    typeof body.password === 'string' && body.password.length >= 8
      ? body.password
      : `Pass${crypto.randomInt(10000, 99999)}`;

  if (!CUSTOM_USER_ID_REGEX.test(rawCustomUserId)) {
    res.status(400).json({error: 'User ID must be 5-16 alphanumeric characters.'});
    return;
  }
  if (!USERNAME_REGEX.test(rawUsername)) {
    res.status(400).json({error: 'Username must be 3-20 alphanumeric characters.'});
    return;
  }
  if (fullName.length < 2 || !EMAIL_REGEX.test(email)) {
    res.status(400).json({error: 'Valid Full Name and Email address are required.'});
    return;
  }

  const usernameLower = rawUsername.toLowerCase();
  if (
    db
      .prepare('SELECT uid FROM members WHERE custom_user_id = ? LIMIT 1')
      .get(rawCustomUserId)
  ) {
    res.status(409).json({error: `User ID "${rawCustomUserId}" is already reserved.`});
    return;
  }
  if (
    db
      .prepare('SELECT uid FROM members WHERE username_lower = ? LIMIT 1')
      .get(usernameLower)
  ) {
    res.status(409).json({error: `Username "${rawUsername}" is already taken.`});
    return;
  }
  if (db.prepare('SELECT uid FROM members WHERE email = ? LIMIT 1').get(email)) {
    res.status(409).json({error: 'Email is already registered.'});
    return;
  }
  if (
    phoneNorm &&
    db
      .prepare('SELECT uid FROM members WHERE phone_normalized = ? LIMIT 1')
      .get(phoneNorm)
  ) {
    res.status(409).json({error: 'Phone number is already registered.'});
    return;
  }

  const uid = `mem_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const recoveryCode = generateRecoveryCode();
  const reason =
    initialStatus === 'approved'
      ? 'Pre-approved by administrator during direct intake.'
      : 'Enrolled directly by administrator.';

  try {
    db.exec('BEGIN');
    db.prepare(
      `INSERT INTO members (
        uid, custom_user_id, username, username_lower, full_name, email,
        phone, phone_normalized, tier, bio, password_hash,
        security_question, security_answer_hash, recovery_code_hash,
        status, status_reason, reviewed_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      uid,
      rawCustomUserId,
      rawUsername,
      usernameLower,
      fullName,
      email,
      phone,
      phoneNorm,
      tier,
      'Enrolled via Administrator Console.',
      hashSecret(tempPassword),
      'What is your assigned recovery code?',
      hashSecret(recoveryCode.toLowerCase()),
      hashSecret(recoveryCode),
      initialStatus,
      initialStatus === 'approved' ? reason : '',
      initialStatus === 'approved' ? 'Administrator' : '',
      now,
      now
    );

    insertAuditLog(uid, rawCustomUserId, 'enroll', reason, 'Administrator');
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Enrollment failed.',
    });
    return;
  }

  const created = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as unknown as MemberRow;
  res.status(201).json({
    member: toMemberDto(created),
    tempPassword,
    recoveryCode,
  });
});

app.post('/api/admin/moderate', requireAuth('admin'), (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const uid = sanitizeText(body.uid, 128);
  const action = String(body.action);
  const statusMap: Record<string, MemberRow['status']> = {
    approve: 'approved',
    reject: 'rejected',
    ban: 'banned',
    unban: 'approved',
  };
  const nextStatus = statusMap[action];
  if (!uid || !nextStatus) {
    res.status(400).json({error: 'Valid member UID and moderation action required.'});
    return;
  }

  const member = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as MemberRow | undefined;
  if (!member) {
    res.status(404).json({error: 'Member not found.'});
    return;
  }

  const defaultReasons: Record<string, string> = {
    approve: 'Identity and unique User ID verified by administrator.',
    reject: 'Registration did not meet verification requirements.',
    ban: 'User ID and account banned by administrator.',
    unban: 'Ban lifted and User ID restored by administrator.',
  };
  const reason = sanitizeText(body.reason, 240) || defaultReasons[action];
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE members
       SET status = ?, status_reason = ?, reviewed_by = 'Administrator', updated_at = ?
       WHERE uid = ?`
    ).run(nextStatus, reason, now, uid);

    db.prepare(
      `UPDATE form_responses
       SET status = ?, status_reason = ?, reviewed_by = 'Administrator', updated_at = ?
       WHERE uid = ?`
    ).run(nextStatus, reason, now, uid);

    insertAuditLog(uid, member.custom_user_id, action, reason, 'Administrator');
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Moderation failed.',
    });
    return;
  }

  res.json({ok: true});
});

app.post(
  '/api/admin/moderate-batch',
  requireAuth('admin'),
  (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawUids = Array.isArray(body.uids) ? body.uids : [];
    const action = String(body.action);
    const statusMap: Record<string, MemberRow['status']> = {
      approve: 'approved',
      reject: 'rejected',
      ban: 'banned',
    };
    const nextStatus = statusMap[action];

    if (!nextStatus || rawUids.length === 0) {
      res.status(400).json({error: 'Select at least one member and a valid batch action.'});
      return;
    }

    const uids = Array.from(
      new Set(
        rawUids
          .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
          .slice(0, 500)
      )
    );

    const defaultReasons: Record<string, string> = {
      approve: 'Batch approved by administrator.',
      reject: 'Batch rejected during administrator review.',
      ban: 'User ID and account batch-banned by administrator.',
    };
    const reason = sanitizeText(body.reason, 240) || defaultReasons[action];
    const now = new Date().toISOString();

    const selectStmt = db.prepare('SELECT * FROM members WHERE uid = ? LIMIT 1');
    const updateStmt = db.prepare(
      `UPDATE members
       SET status = ?, status_reason = ?, reviewed_by = 'Administrator', updated_at = ?
       WHERE uid = ?`
    );

    let updatedCount = 0;
    db.exec('BEGIN');
    try {
      for (const uid of uids) {
        const row = selectStmt.get(uid) as MemberRow | undefined;
        if (!row || row.status === nextStatus) continue;
        updateStmt.run(nextStatus, reason, now, uid);
        db.prepare(
          `UPDATE form_responses
           SET status = ?, status_reason = ?, reviewed_by = 'Administrator', updated_at = ?
           WHERE uid = ?`
        ).run(nextStatus, reason, now, uid);
        insertAuditLog(uid, row.custom_user_id, action, reason, 'Administrator');
        updatedCount++;
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Batch moderation failed.',
      });
      return;
    }

    res.json({updatedCount});
  }
);

app.get('/api/admin/responses', requireAuth('admin'), (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM form_responses ORDER BY submitted_at DESC LIMIT 300')
    .all() as Array<Record<string, unknown>>;

  res.json({
    responses: rows.map((r) => ({
      responseId: String(r.response_id),
      uid: String(r.uid),
      customUserId: String(r.custom_user_id),
      username: String(r.username),
      usernameLower: String(r.username_lower),
      fullName: String(r.full_name),
      email: String(r.email),
      phone: String(r.phone),
      tier: String(r.tier),
      bio: String(r.bio),
      inviteRef: String(r.invite_ref || ''),
      deviceLabel: String(r.device_label || 'Web Browser'),
      originHost: String(r.origin_host || 'Local Server'),
      status: String(r.status),
      statusReason: String(r.status_reason || ''),
      reviewedBy: String(r.reviewed_by || ''),
      submittedAt: String(r.submitted_at),
      updatedAt: String(r.updated_at),
    })),
  });
});

app.get('/api/admin/notifications', requireAuth('admin'), (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM admin_notifications ORDER BY created_at DESC LIMIT 150')
    .all() as Array<Record<string, unknown>>;

  res.json({
    notifications: rows.map((r) => ({
      notifId: String(r.notif_id),
      responseId: String(r.response_id),
      kind: String(r.kind),
      title: String(r.title),
      message: String(r.message),
      customUserId: String(r.custom_user_id),
      username: String(r.username),
      fullName: String(r.full_name),
      applicantEmail: String(r.applicant_email),
      deviceLabel: String(r.device_label || 'Web Browser'),
      originHost: String(r.origin_host || 'Local Server'),
      isRead: Boolean(r.is_read),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/admin/notifications/read', requireAuth('admin'), (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  if (body.markAll) {
    db.prepare('UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0').run();
  } else if (typeof body.notifId === 'string' && body.notifId.trim()) {
    db.prepare('UPDATE admin_notifications SET is_read = 1 WHERE notif_id = ?').run(
      body.notifId.trim()
    );
  }
  res.json({ok: true});
});

app.post('/api/admin/sync-cloud-responses', requireAuth('admin'), (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const rawResponses = Array.isArray(body.responses) ? body.responses : [];
  if (rawResponses.length === 0) {
    res.json({syncedCount: 0, updatedCount: 0});
    return;
  }

  let syncedCount = 0;
  let updatedCount = 0;
  const now = new Date().toISOString();

  try {
    db.exec('BEGIN');
    for (const item of rawResponses.slice(0, 200)) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const rawCustomUserId = sanitizeText(r.customUserId, 16).toUpperCase();
      const rawUsername = sanitizeText(r.username, 20);
      const email = sanitizeText(r.email, 120).toLowerCase();
      const fullName = sanitizeText(r.fullName, 80) || rawUsername;
      const phone = sanitizeText(r.phone, 20);
      const phoneNorm = normalizePhone(phone);
      const tier = VALID_TIERS.has(String(r.tier)) ? String(r.tier) : 'standard';
      const bio = sanitizeText(r.bio, 280);
      const inviteRef = sanitizeText(r.inviteRef, 32);
      const deviceLabel = sanitizeText(r.deviceLabel, 120) || 'Multi-Device Cloud';
      const originHost = sanitizeText(r.originHost, 120) || 'Cloud Sync';
      const cloudStatusRaw = String(r.status || 'pending');
      const cloudStatus: MemberRow['status'] =
        cloudStatusRaw === 'approved' ||
        cloudStatusRaw === 'rejected' ||
        cloudStatusRaw === 'banned'
          ? cloudStatusRaw
          : 'pending';
      const statusReason = sanitizeText(r.statusReason, 240);
      const reviewedBy = sanitizeText(r.reviewedBy, 120);
      const uidRaw = sanitizeText(r.uid, 128).replace(/[^a-zA-Z0-9_-]/g, '_');
      const uid = uidRaw || `usr_${crypto.createHash('md5').update(`${rawCustomUserId}:${email}`).digest('hex').slice(0, 16)}`;
      const responseId = sanitizeText(r.responseId, 128).replace(/[^a-zA-Z0-9_-]/g, '_') || `resp_${uid}`;
      const submittedAt =
        typeof r.submittedAt === 'string' && r.submittedAt ? r.submittedAt : now;

      if (
        !CUSTOM_USER_ID_REGEX.test(rawCustomUserId) ||
        !USERNAME_REGEX.test(rawUsername) ||
        !EMAIL_REGEX.test(email)
      ) {
        continue;
      }

      const usernameLower = rawUsername.toLowerCase();
      const phoneLookup = phoneNorm.length >= 7 ? phoneNorm : '__NO_PHONE_MATCH__';
      const existing = db
        .prepare(
          `SELECT * FROM members
           WHERE uid = ? OR custom_user_id = ? OR username_lower = ? OR email = ? OR phone_normalized = ?
           LIMIT 1`
        )
        .get(uid, rawCustomUserId, usernameLower, email, phoneLookup) as MemberRow | undefined;

      if (!existing) {
        const fallbackAnswerHash = hashSecret(rawCustomUserId.toLowerCase());
        const fallbackRecoveryHash = hashSecret(generateRecoveryCode());
        db.prepare(
          `INSERT INTO members (
            uid, custom_user_id, username, username_lower, full_name, email,
            phone, phone_normalized, tier, bio, password_hash,
            security_question, security_answer_hash, recovery_code_hash,
            status, status_reason, reviewed_by, invited_by_uid, invite_reward_count,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '__CLOUD_SYNCED_PENDING_LOGIN__', 'Cloud synced account verification', ?, ?, ?, ?, ?, '', 0, ?, ?)`
        ).run(
          uid,
          rawCustomUserId,
          rawUsername,
          usernameLower,
          fullName,
          email,
          phone,
          phoneNorm.length >= 7 ? phoneNorm : null,
          tier,
          bio,
          fallbackAnswerHash,
          fallbackRecoveryHash,
          cloudStatus,
          statusReason,
          reviewedBy,
          submittedAt,
          now
        );

        db.prepare(
          `INSERT OR IGNORE INTO form_responses (
            response_id, uid, custom_user_id, username, username_lower,
            full_name, email, phone, tier, bio, invite_ref,
            device_label, origin_host, status, status_reason, reviewed_by,
            submitted_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          responseId,
          uid,
          rawCustomUserId,
          rawUsername,
          usernameLower,
          fullName,
          email,
          phone,
          tier,
          bio,
          inviteRef,
          deviceLabel,
          originHost,
          cloudStatus,
          statusReason,
          reviewedBy,
          submittedAt,
          now
        );

        const inserted = db
          .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
          .get(uid) as unknown as MemberRow;
        if (inserted) {
          ensurePlayerProfileForMember(inserted);
        }
        syncedCount++;
      } else {
        if (
          cloudStatus !== existing.status &&
          (existing.status === 'pending' || cloudStatus === 'banned')
        ) {
          db.prepare(
            `UPDATE members SET status = ?, status_reason = ?, reviewed_by = ?, updated_at = ? WHERE uid = ?`
          ).run(cloudStatus, statusReason, reviewedBy || 'Cloud Sync', now, existing.uid);
          db.prepare(
            `UPDATE form_responses SET status = ?, status_reason = ?, reviewed_by = ?, updated_at = ? WHERE uid = ?`
          ).run(cloudStatus, statusReason, reviewedBy || 'Cloud Sync', now, existing.uid);
          updatedCount++;
        }
        ensurePlayerProfileForMember(existing);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not sync cloud responses.',
    });
    return;
  }

  res.json({syncedCount, updatedCount});
});

// =========================================================================
// QuestKart / WePlay Social Gaming Persistence & Endpoints
// =========================================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS player_profiles (
    profile_id TEXT PRIMARY KEY,
    member_uid TEXT UNIQUE,
    name TEXT NOT NULL,
    numeric_id TEXT NOT NULL,
    gender TEXT NOT NULL,
    level INTEGER NOT NULL,
    exp INTEGER NOT NULL,
    exp_max INTEGER NOT NULL,
    charm INTEGER NOT NULL,
    next_charm_target INTEGER NOT NULL,
    badge TEXT NOT NULL,
    location TEXT NOT NULL,
    signature TEXT NOT NULL,
    orange_coins INTEGER NOT NULL,
    blue_coins INTEGER NOT NULL,
    gold INTEGER NOT NULL,
    activeness_daily INTEGER NOT NULL,
    family_activeness INTEGER NOT NULL,
    family_fund INTEGER NOT NULL,
    family_name TEXT NOT NULL,
    family_id TEXT NOT NULL,
    moments_count INTEGER NOT NULL,
    gifts_count INTEGER NOT NULL,
    stars_count INTEGER NOT NULL,
    online_status TEXT NOT NULL,
    equipped_frame TEXT NOT NULL,
    equipped_bubble TEXT NOT NULL,
    equipped_bg TEXT NOT NULL,
    relations_json TEXT NOT NULL,
    guard_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS moments (
    id TEXT PRIMARY KEY,
    author_profile_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    tag TEXT NOT NULL,
    content TEXT NOT NULL,
    likes INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS gift_logs (
    id TEXT PRIMARY KEY,
    sender_profile_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    recipient_profile_id TEXT NOT NULL,
    gift_key TEXT NOT NULL,
    gift_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    total_gold INTEGER NOT NULL,
    charm_gained INTEGER NOT NULL,
    stars_gained INTEGER NOT NULL,
    bonus_gold INTEGER NOT NULL,
    is_private INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS owned_items (
    id TEXT PRIMARY KEY,
    owner_profile_id TEXT NOT NULL,
    item_key TEXT NOT NULL,
    item_category TEXT NOT NULL,
    item_name TEXT NOT NULL,
    acquired_at TEXT NOT NULL,
    UNIQUE(owner_profile_id, item_key)
  );

  CREATE TABLE IF NOT EXISTS claimed_tasks (
    owner_profile_id TEXT NOT NULL,
    task_key TEXT NOT NULL,
    claimed_at TEXT NOT NULL,
    PRIMARY KEY(owner_profile_id, task_key)
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    thread_profile_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    body TEXT NOT NULL,
    is_gift_note INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS applied_cloud_gifts (
    profile_id TEXT NOT NULL,
    gift_id TEXT NOT NULL,
    applied_at TEXT NOT NULL,
    PRIMARY KEY(profile_id, gift_id)
  );

  CREATE INDEX IF NOT EXISTS idx_player_profiles_charm ON player_profiles(charm DESC);
  CREATE INDEX IF NOT EXISTS idx_gift_logs_recipient ON gift_logs(recipient_profile_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_gift_logs_sender ON gift_logs(sender_profile_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_gift_logs_created ON gift_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_moments_created ON moments(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_owned_items_owner ON owned_items(owner_profile_id);
  CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(thread_profile_id, created_at ASC);
`);

interface SocialProfileRow {
  profile_id: string;
  member_uid: string | null;
  name: string;
  numeric_id: string;
  gender: string;
  level: number;
  exp: number;
  exp_max: number;
  charm: number;
  next_charm_target: number;
  badge: string;
  location: string;
  signature: string;
  orange_coins: number;
  blue_coins: number;
  gold: number;
  activeness_daily: number;
  family_activeness: number;
  family_fund: number;
  family_name: string;
  family_id: string;
  moments_count: number;
  gifts_count: number;
  stars_count: number;
  online_status: string;
  equipped_frame: string;
  equipped_bubble: string;
  equipped_bg: string;
  relations_json: string;
  guard_json: string;
  checkin_streak?: number;
  last_checkin_date?: string;
  energy?: number;
  last_energy_checkin_date?: string;
  room_layout_json?: string;
  room_lighting?: string;
  avatar_url?: string;
  cover_url?: string;
  birthday?: string;
  show_play_show?: number;
  name_glow_style?: string;
  updated_at: string;
}

const safeProfileMigrations = [
  'ALTER TABLE player_profiles ADD COLUMN checkin_streak INTEGER NOT NULL DEFAULT 0;',
  "ALTER TABLE player_profiles ADD COLUMN last_checkin_date TEXT NOT NULL DEFAULT '';",
  'ALTER TABLE player_profiles ADD COLUMN energy INTEGER NOT NULL DEFAULT 100;',
  "ALTER TABLE player_profiles ADD COLUMN last_energy_checkin_date TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE player_profiles ADD COLUMN room_layout_json TEXT NOT NULL DEFAULT '[]';",
  "ALTER TABLE player_profiles ADD COLUMN room_lighting TEXT NOT NULL DEFAULT 'cozy';",
  "ALTER TABLE player_profiles ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE player_profiles ADD COLUMN name_glow_style TEXT NOT NULL DEFAULT 'royal';",
  "ALTER TABLE player_profiles ADD COLUMN birthday TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE player_profiles ADD COLUMN cover_url TEXT NOT NULL DEFAULT '';",
  'ALTER TABLE player_profiles ADD COLUMN show_play_show INTEGER NOT NULL DEFAULT 1;',
  "ALTER TABLE gift_logs ADD COLUMN custom_message TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE gift_logs ADD COLUMN recipient_name TEXT NOT NULL DEFAULT '';",
  'ALTER TABLE gift_logs ADD COLUMN combo_coins_returned INTEGER NOT NULL DEFAULT 0;',
  'ALTER TABLE gift_logs ADD COLUMN combo_gold_returned INTEGER NOT NULL DEFAULT 0;',
];
for (const sql of safeProfileMigrations) {
  try {
    db.exec(sql);
  } catch {
    // column already exists
  }
}

try {
  db.exec(`
    UPDATE gift_logs
    SET recipient_name = COALESCE(
      (SELECT name FROM player_profiles WHERE player_profiles.profile_id = gift_logs.recipient_profile_id),
      recipient_profile_id
    )
    WHERE recipient_name = '';
  `);
} catch {
  // ignore backfill failure
}

function getUtcDateString(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function seedSocialCommunity() {
  const now = new Date().toISOString();
  const insertProfile = db.prepare(`
    INSERT OR IGNORE INTO player_profiles (
      profile_id, member_uid, name, numeric_id, gender, level, exp, exp_max,
      charm, next_charm_target, badge, location, signature,
      orange_coins, blue_coins, gold, activeness_daily, family_activeness,
      family_fund, family_name, family_id, moments_count, gifts_count, stars_count,
      online_status, equipped_frame, equipped_bubble, equipped_bg,
      relations_json, guard_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const devGuards = [
    {name: 'Kashika', points: 1250},
    {name: 'Heart', points: 879},
    {name: 'Suhana', points: 855},
    {name: 'KESHAVI', points: 801},
    {name: '-o-Krish-o-', points: 445},
    {name: 'mika9', points: 260},
    {name: 'Inaya', points: 200},
    {name: 'totoro', points: 165},
    {name: 'Thakurain', points: 152},
    {name: 'Aysha', points: 62},
  ];
  const heartGuards = [
    {name: 'Cherry', points: 12800},
    {name: 'Sim', points: 9176},
    {name: 'KARAN', points: 7642},
    {name: 'rkive7', points: 7547},
    {name: 'SARKAR', points: 4894},
    {name: 'KING', points: 4705},
    {name: 'Shruti', points: 3881},
    {name: 'Prince cheema', points: 3843},
    {name: 'Know~me', points: 3637},
  ];

  const seeds: Array<Array<string | number | null>> = [
    [
      'prof_guest',
      null,
      'QuestChallenger',
      '20260001',
      'Player',
      18,
      240,
      500,
      2450,
      4000,
      'QUESTKARTER',
      'India',
      'Exploring QuestKart Voice Rooms, Who is the Spy & Gift Wall!',
      660,
      194,
      5500,
      35,
      45,
      69300,
      'SHADOW-UNIT',
      '12302',
      4,
      18,
      24,
      'Online',
      'Rainbow Unicorn Frame',
      'Chick Chat Bubble',
      'Shining Stage Room BG',
      JSON.stringify(['Besties', 'Bro']),
      JSON.stringify([{name: 'Heart❤️', points: 620}, {name: '✧D e v✧', points: 410}]),
      now,
    ],
    [
      'prof_superadmin',
      null,
      'Super Admin · Rainaksh',
      '10000001',
      'Admin',
      99,
      900,
      1000,
      98500,
      100000,
      'SUPER ADMIN',
      'India HQ',
      'Founder & Master Administrator of RAINAKSH WORLD.',
      25000,
      12000,
      150000,
      100,
      100,
      500000,
      'RAINAKSH OFFICIAL',
      '10001',
      64,
      320,
      480,
      'Online',
      'Rose Scepter Frame',
      'Neon Diamonds Bubble',
      'Emperor Castle Room BG',
      JSON.stringify(['Founder', 'Partner', 'Mentor']),
      JSON.stringify([{name: 'Heart❤️', points: 14500}, {name: '✧D e v✧', points: 9200}]),
      now,
    ],
    [
      'prof_dev',
      null,
      '✧D e v✧',
      '248603849',
      'Male',
      30,
      490,
      700,
      8357,
      12000,
      'REVENGE',
      'India',
      'Single Life is Freedoms Choice | Searching for my gaming task & gift exchange ACC partner...',
      1420,
      280,
      14800,
      80,
      90,
      84500,
      "R'Y'R ReVeNG...",
      '10844',
      95,
      74,
      89,
      'In Voice Room',
      'ASHU OP Custom Frame',
      'Neon Diamonds Bubble',
      'Emperor Castle Room BG',
      JSON.stringify(['Bro and sis', 'Besties', 'Bro', 'Confidant', 'Apprentice', 'Sibling']),
      JSON.stringify(devGuards),
      now,
    ],
    [
      'prof_heart',
      null,
      'Heart❤️',
      '48429662',
      'Female',
      81,
      217,
      860,
      15667,
      30000,
      'MAD MAX',
      'India',
      'This person says nothing!',
      2850,
      420,
      26400,
      100,
      100,
      69300,
      'SHADOW-UNIT',
      '12302',
      15,
      95,
      109,
      'In Voice Room',
      'Rose Scepter Frame',
      'Fire Dragon Bubble',
      'Mystic Clocks Room BG',
      JSON.stringify(['BFF Lv.3', 'Besties', 'Soulmate']),
      JSON.stringify(heartGuards),
      now,
    ],
    [
      'prof_yukti',
      null,
      'YUKTI..',
      '39104421',
      'Female',
      42,
      310,
      600,
      6210,
      12000,
      'STARLIGHT',
      'India',
      'Mic Grab & Space Werewolf squad daily at 9 PM!',
      910,
      150,
      4200,
      60,
      75,
      69300,
      'SHADOW-UNIT',
      '12302',
      28,
      48,
      54,
      'In Voice Room',
      'Foxie Frame',
      'Rainbow of Dreams Bubble',
      'Summer Breeze Room BG',
      JSON.stringify(['Besties', 'Confidant']),
      JSON.stringify([{name: 'Shreya', points: 920}, {name: 'Jenni', points: 540}]),
      now,
    ],
    [
      'prof_ami',
      null,
      'ámi',
      '55019283',
      'Female',
      37,
      180,
      550,
      4880,
      12000,
      'DREAMER',
      'India',
      'Paint to Hide & Guess My Drawing artist.',
      740,
      120,
      3100,
      50,
      65,
      69300,
      'SHADOW-UNIT',
      '12302',
      19,
      36,
      41,
      'In Voice Room',
      'Iced Bubble Tea Frame',
      'Star Witch Bubble',
      'Shining Stage Room BG',
      JSON.stringify(['Besties', 'Sibling']),
      JSON.stringify([{name: 'wype', points: 710}]),
      now,
    ],
    [
      'prof_jenni',
      null,
      'Jenni',
      '61904822',
      'Female',
      49,
      420,
      650,
      9120,
      12000,
      'VIP STAR',
      'India',
      'Oh My Card champion & Gift Wall collector.',
      1180,
      190,
      6900,
      70,
      80,
      69300,
      'SHADOW-UNIT',
      '12302',
      41,
      62,
      77,
      'In Voice Room',
      'Rainbow Unicorn Frame',
      'Chick Chat Bubble',
      'Summer Breeze Room BG',
      JSON.stringify(['Besties', 'Bro and sis']),
      JSON.stringify([{name: 'YUKTI..', points: 640}]),
      now,
    ],
    [
      'prof_wype',
      null,
      'wype',
      '77320194',
      'Male',
      33,
      200,
      520,
      3900,
      4000,
      'SHADOW',
      'India',
      'Ludo & Jackaroo 2v2 partner wanted!',
      680,
      110,
      2800,
      40,
      55,
      69300,
      'SHADOW-UNIT',
      '12302',
      12,
      29,
      31,
      'In Voice Room',
      'ASHU OP Custom Frame',
      'Neon Diamonds Bubble',
      'Mystic Clocks Room BG',
      JSON.stringify(['Bro', 'Confidant']),
      JSON.stringify([{name: 'ámi', points: 490}]),
      now,
    ],
    [
      'prof_shreya',
      null,
      'Shreya',
      '84209115',
      'Female',
      54,
      510,
      720,
      11450,
      12000,
      'MOONLIGHT',
      'India',
      'Voice Room host every evening · Gift exchange open!',
      1650,
      210,
      9800,
      90,
      85,
      69300,
      'SHADOW-UNIT',
      '12302',
      52,
      81,
      96,
      'In Voice Room',
      'Rose Scepter Frame',
      'Fire Dragon Bubble',
      'Emperor Castle Room BG',
      JSON.stringify(['Besties', 'Apprentice']),
      JSON.stringify([{name: 'Heart❤️', points: 1120}]),
      now,
    ],
  ];

  for (const row of seeds) {
    insertProfile.run(...row);
  }

  const momentCount = (
    db.prepare('SELECT COUNT(*) as c FROM moments').get() as {c: number}
  ).c;
  if (momentCount === 0) {
    const insertMoment = db.prepare(
      'INSERT INTO moments (id, author_profile_id, author_name, tag, content, likes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insertMoment.run(
      'mom_1',
      'prof_dev',
      '✧D e v✧',
      'PK Friendship Forever',
      'Need 3,643 more Charm to hit 12k Emerald Star tier! Hosting Mic Grab & Gift Exchange tonight with the squad.',
      48,
      now
    );
    insertMoment.run(
      'mom_2',
      'prof_dev',
      '✧D e v✧',
      'Study / GK Notes',
      'Quick GK Tip for Who is the Spy & Quiz rooms: Always listen to adjective pauses in round one before casting a vote.',
      34,
      now
    );
    insertMoment.run(
      'mom_3',
      'prof_heart',
      'Heart❤️',
      'SHADOW-UNIT Family',
      'Family Activeness hit 100,000! Shoutout to Leader OK, Deputy Honey, and Admins spamzz- & Maxx !!',
      92,
      now
    );
    insertMoment.run(
      'mom_4',
      'prof_shreya',
      'Shreya',
      'Voice Room Live',
      'Evening Voice Room open now! Free Bingo power-ups after two Space Werewolf rounds.',
      27,
      now
    );
  }

  const chatCount = (
    db.prepare('SELECT COUNT(*) as c FROM chat_messages').get() as {c: number}
  ).c;
  if (chatCount === 0) {
    const insertChat = db.prepare(
      'INSERT INTO chat_messages (id, thread_profile_id, sender_name, body, is_gift_note, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertChat.run(
      'chat_1',
      'prof_dev',
      '✧D e v✧',
      'Hey! Looking for a gaming task & gift exchange partner. Down for Who is the Spy or Mic Grab?',
      0,
      now
    );
    insertChat.run(
      'chat_2',
      'prof_heart',
      'Heart❤️',
      'Welcome to SHADOW-UNIT (ID: 12302). Check Family Tasks to collect your daily Blue Coins!',
      0,
      now
    );
    insertChat.run(
      'chat_3',
      'prof_yukti',
      'YUKTI..',
      'Voice Room Mic seat 3 is open if you want to join our Paint to Hide squad.',
      0,
      now
    );
  }

  const giftLogCount = (
    db.prepare('SELECT COUNT(*) as c FROM gift_logs').get() as {c: number}
  ).c;
  if (giftLogCount === 0) {
    const insertGift = db.prepare(
      'INSERT INTO gift_logs (id, sender_profile_id, sender_name, recipient_profile_id, gift_key, gift_name, quantity, total_gold, charm_gained, stars_gained, bonus_gold, is_private, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insertGift.run('glog_1', 'prof_heart', 'Heart❤️', 'prof_dev', 'fireworks', 'Fireworks', 1, 500, 100, 1, 1500, 0, now);
    insertGift.run('glog_2', 'prof_shreya', 'Shreya', 'prof_dev', 'golden_rose', 'Golden Rose', 10, 1000, 200, 2, 0, 0, now);
    insertGift.run('glog_3', 'prof_yukti', 'YUKTI..', 'prof_dev', 'motorcycle', 'Motorcycle', 1, 1500, 300, 1, 3000, 0, now);
    insertGift.run('glog_4', 'prof_dev', '✧D e v✧', 'prof_heart', 'sacred_crown', 'Sacred Crown', 1, 2500, 500, 1, 5000, 0, now);
  }
}

seedSocialCommunity();

function ensurePlayerProfileForMember(member: MemberRow): SocialProfileRow {
  const existing = db
    .prepare('SELECT * FROM player_profiles WHERE member_uid = ? LIMIT 1')
    .get(member.uid) as unknown as SocialProfileRow | undefined;
  if (existing) return existing;

  const profileId = `prof_${member.uid}`;
  const numericId = String(
    20000000 + (crypto.createHash('md5').update(member.uid).digest().readUInt32BE(0) % 79999999)
  );
  const initialEpoch = '1970-01-01T00:00:00.000Z';
  db.prepare(`
    INSERT OR IGNORE INTO player_profiles (
      profile_id, member_uid, name, numeric_id, gender, level, exp, exp_max,
      charm, next_charm_target, badge, location, signature,
      orange_coins, blue_coins, gold, activeness_daily, family_activeness,
      family_fund, family_name, family_id, moments_count, gifts_count, stars_count,
      online_status, equipped_frame, equipped_bubble, equipped_bg,
      relations_json, guard_json, updated_at
    ) VALUES (?, ?, ?, ?, 'Player', 12, 120, 400, 1250, 4000, ?, 'India', ?, 660, 194, 5500, 20, 30, 69300, 'SHADOW-UNIT', '12302', 0, 0, 0, 'Online', 'Rainbow Unicorn Frame', 'Chick Chat Bubble', 'Shining Stage Room BG', '["Besties"]', '[{"name":"Heart❤️","points":350}]', ?)
  `).run(
    profileId,
    member.uid,
    member.full_name || member.username,
    numericId,
    member.tier.toUpperCase(),
    member.bio || `${member.custom_user_id} · Ready for RAINAKSH WORLD games & gifts!`,
    initialEpoch
  );
  return db
    .prepare('SELECT * FROM player_profiles WHERE profile_id = ? LIMIT 1')
    .get(profileId) as unknown as SocialProfileRow;
}

function maybeApplyCloudSnapshot(
  profile: SocialProfileRow,
  rawSnapshot: unknown,
  isFreshHydration = false
): void {
  if (!rawSnapshot || typeof rawSnapshot !== 'object') return;
  const s = rawSnapshot as Record<string, unknown>;
  const now = new Date().toISOString();

  const remoteUpdatedMs =
    typeof s.updatedAt === 'string' && s.updatedAt
      ? Date.parse(s.updatedAt) || 0
      : 0;
  const localUpdatedMs = Date.parse(profile.updated_at || '') || 0;
  const preferRemote = isFreshHydration || remoteUpdatedMs > localUpdatedMs;

  const pickInt = (remoteVal: unknown, localVal: number, minVal = 0, maxVal = 99999999) => {
    const parsed = Number(remoteVal);
    if (!Number.isFinite(parsed)) return localVal;
    const bounded = Math.max(minVal, Math.min(maxVal, Math.round(parsed)));
    return preferRemote ? bounded : localVal;
  };

  const level = pickInt(s.level, profile.level, 1, 999);
  const exp = preferRemote
    ? Math.max(0, Math.min(10000, Math.round(Number(s.exp ?? profile.exp) || 0)))
    : profile.exp;
  const expMax = pickInt(s.expMax, profile.exp_max, 100, 10000);
  const charm = pickInt(s.charm, profile.charm, 0, 99999999);
  const nextCharmTarget = pickInt(s.nextCharmTarget, profile.next_charm_target, 100, 99999999);
  const gold = pickInt(s.gold, profile.gold, 0, 99999999);
  const orangeCoins = pickInt(s.orangeCoins, profile.orange_coins, 0, 99999999);
  const blueCoins = pickInt(s.blueCoins, profile.blue_coins, 0, 99999999);
  const energy = pickInt(s.energy, profile.energy ?? 100, 0, 999999);
  const activenessDaily = pickInt(s.activenessDaily, profile.activeness_daily, 0, 100);
  const familyActiveness = pickInt(s.familyActiveness, profile.family_activeness, 0, 100);
  const familyFund = pickInt(s.familyFund, profile.family_fund, 0, 99999999);
  const momentsCount = pickInt(s.momentsCount, profile.moments_count, 0, 999999);
  const giftsCount = pickInt(s.giftsCount, profile.gifts_count, 0, 999999);
  const starsCount = pickInt(s.starsCount, profile.stars_count, 0, 999999);
  const checkinStreak = pickInt(s.checkinStreak, profile.checkin_streak ?? 0, 0, 9999);

  const lastCheckinDate =
    typeof s.lastCheckinDate === 'string' && s.lastCheckinDate > (profile.last_checkin_date || '')
      ? s.lastCheckinDate.slice(0, 20)
      : profile.last_checkin_date || '';
  const lastEnergyCheckinDate =
    typeof s.lastEnergyCheckinDate === 'string' &&
    s.lastEnergyCheckinDate > (profile.last_energy_checkin_date || '')
      ? s.lastEnergyCheckinDate.slice(0, 20)
      : profile.last_energy_checkin_date || '';

  const avatarUrl =
    typeof s.avatarUrl === 'string' && s.avatarUrl.length <= 200000 && (preferRemote || !profile.avatar_url)
      ? s.avatarUrl
      : profile.avatar_url || '';
  const signature =
    typeof s.signature === 'string' && s.signature.trim() && (preferRemote || !profile.signature)
      ? sanitizeText(s.signature, 200)
      : profile.signature;
  const displayName =
    typeof s.displayName === 'string' && s.displayName.trim()
      ? sanitizeText(s.displayName, 40)
      : typeof s.name === 'string' && s.name.trim()
        ? sanitizeText(s.name, 40)
        : profile.name;

  const equippedFrame =
    preferRemote && typeof s.equippedFrame === 'string' && s.equippedFrame.trim()
      ? sanitizeText(s.equippedFrame, 80)
      : profile.equipped_frame;
  const equippedBubble =
    preferRemote && typeof s.equippedBubble === 'string' && s.equippedBubble.trim()
      ? sanitizeText(s.equippedBubble, 80)
      : profile.equipped_bubble;
  const equippedBg =
    preferRemote && typeof s.equippedBg === 'string' && s.equippedBg.trim()
      ? sanitizeText(s.equippedBg, 80)
      : profile.equipped_bg;
  const roomLighting =
    preferRemote && (s.roomLighting === 'cozy' || s.roomLighting === 'daylight' || s.roomLighting === 'neon')
      ? s.roomLighting
      : profile.room_lighting || 'cozy';
  const roomDecorJson =
    preferRemote && Array.isArray(s.roomDecorLayout) && s.roomDecorLayout.length > 0
      ? JSON.stringify(s.roomDecorLayout.slice(0, 32))
      : profile.room_layout_json || '[]';

  const validGlowStyles = new Set(['royal', 'gold', 'cyber', 'emerald', 'sunset']);
  let remoteGlow = typeof s.nameGlowStyle === 'string' ? s.nameGlowStyle : '';
  if (!remoteGlow && Array.isArray(s.ownedItems)) {
    for (const item of s.ownedItems) {
      if (item && typeof item === 'object') {
        const key = String((item as Record<string, unknown>).itemKey || '');
        if (key.startsWith('__pref_glow:')) {
          remoteGlow = key.slice('__pref_glow:'.length);
          break;
        }
      }
    }
  }
  const nameGlowStyle =
    validGlowStyles.has(remoteGlow) && (preferRemote || !profile.name_glow_style)
      ? remoteGlow
      : validGlowStyles.has(String(profile.name_glow_style))
        ? String(profile.name_glow_style)
        : 'royal';

  db.prepare(
    `UPDATE player_profiles
     SET name = ?, level = ?, exp = ?, exp_max = ?, charm = ?, next_charm_target = ?,
         gold = ?, orange_coins = ?, blue_coins = ?, energy = ?,
         activeness_daily = ?, family_activeness = ?, family_fund = ?,
         moments_count = ?, gifts_count = ?, stars_count = ?,
         checkin_streak = ?, last_checkin_date = ?, last_energy_checkin_date = ?,
         avatar_url = ?, name_glow_style = ?, signature = ?, equipped_frame = ?, equipped_bubble = ?, equipped_bg = ?,
         room_lighting = ?, room_layout_json = ?, updated_at = ?
     WHERE profile_id = ?`
  ).run(
    displayName,
    level,
    exp,
    expMax,
    charm,
    nextCharmTarget,
    gold,
    orangeCoins,
    blueCoins,
    energy,
    activenessDaily,
    familyActiveness,
    familyFund,
    momentsCount,
    giftsCount,
    starsCount,
    checkinStreak,
    lastCheckinDate,
    lastEnergyCheckinDate,
    avatarUrl,
    nameGlowStyle,
    signature,
    equippedFrame,
    equippedBubble,
    equippedBg,
    roomLighting,
    roomDecorJson,
    remoteUpdatedMs > localUpdatedMs && typeof s.updatedAt === 'string' ? s.updatedAt : now,
    profile.profile_id
  );

  // Merge owned items additively (skip synthetic preference markers)
  if (Array.isArray(s.ownedItems)) {
    const insertOwned = db.prepare(
      'INSERT OR IGNORE INTO owned_items (id, owner_profile_id, item_key, item_category, item_name, acquired_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const item of s.ownedItems.slice(0, 120)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const itemKey = sanitizeText(o.itemKey, 80);
      if (!itemKey || itemKey.startsWith('__pref_glow:')) continue;
      insertOwned.run(
        sanitizeText(o.id, 80) || `own_${crypto.randomBytes(5).toString('hex')}`,
        profile.profile_id,
        itemKey,
        sanitizeText(o.itemCategory, 40) || 'item',
        sanitizeText(o.itemName, 80) || itemKey,
        typeof o.acquiredAt === 'string' && o.acquiredAt ? o.acquiredAt : now
      );
    }
  }

  // Merge claimed tasks additively
  if (Array.isArray(s.claimedTasks)) {
    const insertClaimed = db.prepare(
      'INSERT OR IGNORE INTO claimed_tasks (owner_profile_id, task_key, claimed_at) VALUES (?, ?, ?)'
    );
    for (const tk of s.claimedTasks.slice(0, 120)) {
      const cleanKey = sanitizeText(tk, 80);
      if (cleanKey) {
        insertClaimed.run(profile.profile_id, cleanKey, now);
      }
    }
  }
}

function mergeCloudGiftLogs(
  activeProfile: SocialProfileRow,
  rawGifts: unknown[],
  creditUnappliedRecipientRewards: boolean
): Array<{
  id: string;
  senderProfileId: string;
  senderName: string;
  recipientProfileId: string;
  recipientName: string;
  giftKey: string;
  giftName: string;
  quantity: number;
  totalGold: number;
  charmGained: number;
  starsGained: number;
  bonusGold: number;
  comboCoinsReturned: number;
  comboGoldReturned: number;
  customMessage: string;
  isPrivate: boolean;
  createdAt: string;
}> {
  const newlyCredited: Array<{
    id: string;
    senderProfileId: string;
    senderName: string;
    recipientProfileId: string;
    recipientName: string;
    giftKey: string;
    giftName: string;
    quantity: number;
    totalGold: number;
    charmGained: number;
    starsGained: number;
    bonusGold: number;
    comboCoinsReturned: number;
    comboGoldReturned: number;
    customMessage: string;
    isPrivate: boolean;
    createdAt: string;
  }> = [];

  const now = new Date().toISOString();
  const findGiftStmt = db.prepare('SELECT id FROM gift_logs WHERE id = ? LIMIT 1');
  const findAppliedStmt = db.prepare(
    'SELECT gift_id FROM applied_cloud_gifts WHERE profile_id = ? AND gift_id = ? LIMIT 1'
  );
  const insertAppliedStmt = db.prepare(
    'INSERT OR IGNORE INTO applied_cloud_gifts (profile_id, gift_id, applied_at) VALUES (?, ?, ?)'
  );
  const insertGiftStmt = db.prepare(
    `INSERT OR IGNORE INTO gift_logs (
      id, sender_profile_id, sender_name, recipient_profile_id, recipient_name,
      gift_key, gift_name, quantity, total_gold, charm_gained, stars_gained,
      bonus_gold, combo_coins_returned, combo_gold_returned, custom_message,
      is_private, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const item of rawGifts.slice(0, 120)) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    const id = sanitizeText(g.id, 80);
    if (!id) continue;
    const senderProfileId = sanitizeText(g.senderProfileId, 80);
    const senderName = sanitizeText(g.senderName, 60) || 'Player';
    const recipientProfileId = sanitizeText(g.recipientProfileId, 80);
    const recipientName = sanitizeText(g.recipientName, 60) || activeProfile.name;
    const giftKey = sanitizeText(g.giftKey, 60) || 'golden_rose';
    const giftName = sanitizeText(g.giftName, 60) || 'Gift';
    const quantity = Math.max(1, Math.min(99, Math.round(Number(g.quantity) || 1)));
    const totalGold = Math.max(0, Math.min(99999999, Math.round(Number(g.totalGold) || 0)));
    const charmGained = Math.max(0, Math.min(9999999, Math.round(Number(g.charmGained) || 0)));
    const starsGained = Math.max(0, Math.min(99, Math.round(Number(g.starsGained) || 1)));
    const bonusGold = Math.max(0, Math.min(9999999, Math.round(Number(g.bonusGold) || 0)));
    const comboCoinsReturned = Math.max(0, Math.min(9999999, Math.round(Number(g.comboCoinsReturned) || 0)));
    const comboGoldReturned = Math.max(0, Math.min(9999999, Math.round(Number(g.comboGoldReturned) || 0)));
    const customMessage = sanitizeText(g.customMessage, 160);
    const isPrivate = Boolean(g.isPrivate);
    const createdAt =
      typeof g.createdAt === 'string' && g.createdAt ? g.createdAt : now;

    if (!senderProfileId || !recipientProfileId) continue;

    const existingGift = findGiftStmt.get(id);
    if (!existingGift) {
      insertGiftStmt.run(
        id,
        senderProfileId,
        senderName,
        recipientProfileId,
        recipientName,
        giftKey,
        giftName,
        quantity,
        totalGold,
        charmGained,
        starsGained,
        bonusGold,
        comboCoinsReturned,
        comboGoldReturned,
        customMessage,
        isPrivate ? 1 : 0,
        createdAt
      );

      if (
        creditUnappliedRecipientRewards &&
        recipientProfileId === activeProfile.profile_id &&
        senderProfileId !== activeProfile.profile_id
      ) {
        const alreadyApplied = findAppliedStmt.get(activeProfile.profile_id, id);
        if (!alreadyApplied) {
          insertAppliedStmt.run(activeProfile.profile_id, id, now);
          db.prepare(
            `UPDATE player_profiles
             SET charm = charm + ?, gold = gold + ?, gifts_count = gifts_count + 1, stars_count = stars_count + ?, updated_at = ?
             WHERE profile_id = ?`
          ).run(charmGained, bonusGold, starsGained, now, activeProfile.profile_id);

          newlyCredited.push({
            id,
            senderProfileId,
            senderName,
            recipientProfileId,
            recipientName,
            giftKey,
            giftName,
            quantity,
            totalGold,
            charmGained,
            starsGained,
            bonusGold,
            comboCoinsReturned,
            comboGoldReturned,
            customMessage,
            isPrivate,
            createdAt,
          });
        }
      }
    }
  }

  return newlyCredited;
}

function resolveActiveSocialProfile(req: Request): SocialProfileRow {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    const payload = verifyToken(header.slice(7).trim());
    if (payload && payload.role === 'member') {
      const existing = db
        .prepare('SELECT * FROM player_profiles WHERE member_uid = ? LIMIT 1')
        .get(payload.sub) as unknown as SocialProfileRow | undefined;
      if (existing) return existing;

      const member = db
        .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
        .get(payload.sub) as unknown as MemberRow | undefined;
      if (member) {
        return ensurePlayerProfileForMember(member);
      }
    }
  }

  return db
    .prepare("SELECT * FROM player_profiles WHERE profile_id = 'prof_guest' LIMIT 1")
    .get() as unknown as SocialProfileRow;
}

const PUBLIC_SHOWCASE_PROFILE_IDS = new Set([
  'prof_dev',
  'prof_heart',
  'prof_yukti',
  'prof_ami',
  'prof_jenni',
  'prof_wype',
  'prof_shreya',
  'prof_guest',
]);

const VALID_NAME_GLOW_STYLES = new Set(['royal', 'gold', 'cyber', 'emerald', 'sunset']);

function toSocialProfileDto(row: SocialProfileRow, isOwner = true) {
  let relations: string[] = [];
  let guardLeaders: Array<{name: string; points: number}> = [];
  let roomDecorLayout = DEFAULT_ROOM_LAYOUT;
  try {
    relations = JSON.parse(row.relations_json) as string[];
  } catch {
    relations = [];
  }
  try {
    guardLeaders = JSON.parse(row.guard_json) as Array<{name: string; points: number}>;
  } catch {
    guardLeaders = [];
  }
  if (isOwner) {
    try {
      const parsedLayout = JSON.parse(row.room_layout_json || '[]') as Array<{
        instanceId: string;
        decorKey: string;
        x: number;
        z: number;
        rotationY: number;
        colorHex: string;
      }>;
      if (Array.isArray(parsedLayout) && parsedLayout.length > 0) {
        roomDecorLayout = parsedLayout;
      }
    } catch {
      roomDecorLayout = DEFAULT_ROOM_LAYOUT;
    }
  } else {
    roomDecorLayout = [];
  }

  const today = getUtcDateString(0);
  const yesterday = getUtcDateString(-1);
  const rawLastDate = row.last_checkin_date || '';
  const rawStreak = typeof row.checkin_streak === 'number' ? row.checkin_streak : 0;
  const effectiveStreak =
    rawLastDate === today || rawLastDate === yesterday ? rawStreak : 0;
  const roomLighting =
    isOwner && (row.room_lighting === 'daylight' || row.room_lighting === 'neon')
      ? row.room_lighting
      : 'cozy';
  const rawGlow = String(row.name_glow_style || 'royal');
  const nameGlowStyle = (VALID_NAME_GLOW_STYLES.has(rawGlow) ? rawGlow : 'royal') as
    | 'royal'
    | 'gold'
    | 'cyber'
    | 'emerald'
    | 'sunset';

  return {
    profileId: row.profile_id,
    memberUid: isOwner ? row.member_uid : null,
    name: row.name,
    numericId: row.numeric_id,
    gender: row.gender,
    level: row.level,
    exp: isOwner ? row.exp : 0,
    expMax: isOwner ? row.exp_max : 100,
    charm: row.charm,
    nextCharmTarget: row.next_charm_target,
    badge: row.badge,
    location: row.location,
    signature: row.signature,
    avatarUrl: row.avatar_url || '',
    coverUrl: row.cover_url || '',
    birthday: isOwner ? row.birthday || '' : '',
    showPlayShow: row.show_play_show !== 0,
    nameGlowStyle,
    isPrivateRedacted: !isOwner,
    orangeCoins: isOwner ? row.orange_coins : 0,
    blueCoins: isOwner ? row.blue_coins : 0,
    gold: isOwner ? row.gold : 0,
    activenessDaily: isOwner ? row.activeness_daily : 0,
    familyActiveness: isOwner ? row.family_activeness : 0,
    familyFund: isOwner ? row.family_fund : 0,
    familyName: row.family_name,
    familyId: row.family_id,
    momentsCount: row.moments_count,
    giftsCount: row.gifts_count,
    starsCount: row.stars_count,
    onlineStatus: row.online_status,
    equippedFrame: row.equipped_frame,
    equippedBubble: row.equipped_bubble,
    equippedBg: row.equipped_bg,
    relations,
    guardLeaders,
    checkinStreak: isOwner ? effectiveStreak : 0,
    lastCheckinDate: isOwner ? rawLastDate : '',
    canClaimDailyCheckin: isOwner ? rawLastDate !== today : false,
    energy: isOwner ? (typeof row.energy === 'number' ? row.energy : 100) : 0,
    lastEnergyCheckinDate: isOwner ? row.last_energy_checkin_date || '' : '',
    canClaimDailyEnergy: isOwner ? (row.last_energy_checkin_date || '') !== today : false,
    roomLighting,
    roomDecorLayout,
  };
}

function grantExp(profile: SocialProfileRow, addExp: number) {
  let level = profile.level;
  let exp = profile.exp + addExp;
  let expMax = profile.exp_max;
  while (exp >= expMax) {
    exp -= expMax;
    level += 1;
    expMax = Math.min(2000, expMax + 40);
  }
  return {level, exp, expMax};
}

function buildSocialStatePayload(active: SocialProfileRow) {
  const isGuestSession = active.profile_id === 'prof_guest';
  const connectedProfileIds: string[] = [];
  if (active.member_uid) {
    const connRows = db
      .prepare('SELECT friend_uid FROM member_connections WHERE owner_uid = ?')
      .all(active.member_uid) as Array<{friend_uid: string}>;
    for (const c of connRows) {
      connectedProfileIds.push(`prof_${c.friend_uid}`);
    }
  }

  const topProfiles = (
    isGuestSession
      ? db
          .prepare(
            "SELECT * FROM player_profiles WHERE member_uid IS NULL OR profile_id = 'prof_guest' ORDER BY charm DESC LIMIT 40"
          )
          .all()
      : db
          .prepare(
            "SELECT * FROM player_profiles WHERE profile_id != 'prof_guest' OR profile_id = ? ORDER BY charm DESC LIMIT 120"
          )
          .all(active.profile_id)
  ) as unknown as SocialProfileRow[];

  const profileMap = new Map<string, SocialProfileRow>();
  for (const row of topProfiles) {
    if (isGuestSession && row.member_uid !== null) continue;
    profileMap.set(row.profile_id, row);
  }
  if (!profileMap.has(active.profile_id)) {
    profileMap.set(active.profile_id, active);
  }
  if (!isGuestSession) {
    for (const pid of connectedProfileIds) {
      if (!profileMap.has(pid)) {
        const friendRow = db
          .prepare('SELECT * FROM player_profiles WHERE profile_id = ? LIMIT 1')
          .get(pid) as unknown as SocialProfileRow | undefined;
        if (friendRow) {
          profileMap.set(friendRow.profile_id, friendRow);
        }
      }
    }
  }
  const allProfiles = Array.from(profileMap.values()).sort((a, b) => b.charm - a.charm);

  const rawMoments = db
    .prepare('SELECT * FROM moments ORDER BY created_at DESC LIMIT 60')
    .all() as unknown as Array<{
      id: string;
      author_profile_id: string;
      author_name: string;
      tag: string;
      content: string;
      likes: number;
      created_at: string;
    }>;
  const moments = isGuestSession
    ? rawMoments.filter((m) => PUBLIC_SHOWCASE_PROFILE_IDS.has(m.author_profile_id))
    : rawMoments;

  type GiftRowType = {
    id: string;
    sender_profile_id: string;
    sender_name: string;
    recipient_profile_id: string;
    recipient_name?: string;
    gift_key: string;
    gift_name: string;
    quantity: number;
    total_gold: number;
    charm_gained: number;
    stars_gained: number;
    bonus_gold: number;
    combo_coins_returned?: number;
    combo_gold_returned?: number;
    custom_message?: string;
    is_private: number;
    created_at: string;
  };

  const ownGiftLogs = db
    .prepare(
      'SELECT * FROM gift_logs WHERE sender_profile_id = ? OR recipient_profile_id = ? ORDER BY created_at DESC LIMIT 60'
    )
    .all(active.profile_id, active.profile_id) as unknown as GiftRowType[];

  const publicGiftLogs = db
    .prepare(
      'SELECT * FROM gift_logs WHERE is_private = 0 ORDER BY created_at DESC LIMIT 40'
    )
    .all() as unknown as GiftRowType[];

  const giftLogMap = new Map<string, GiftRowType>();
  for (const row of ownGiftLogs) giftLogMap.set(row.id, row);
  for (const row of publicGiftLogs) {
    if (
      isGuestSession &&
      !PUBLIC_SHOWCASE_PROFILE_IDS.has(row.sender_profile_id) &&
      !PUBLIC_SHOWCASE_PROFILE_IDS.has(row.recipient_profile_id)
    ) {
      continue;
    }
    if (!giftLogMap.has(row.id)) giftLogMap.set(row.id, row);
  }
  const giftLogs = Array.from(giftLogMap.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 90);

  const ownedItems = db
    .prepare('SELECT * FROM owned_items WHERE owner_profile_id = ? ORDER BY acquired_at DESC')
    .all(active.profile_id) as unknown as Array<{
      id: string;
      owner_profile_id: string;
      item_key: string;
      item_category: string;
      item_name: string;
      acquired_at: string;
    }>;

  const claimedRows = db
    .prepare('SELECT task_key, claimed_at FROM claimed_tasks WHERE owner_profile_id = ?')
    .all(active.profile_id) as unknown as Array<{task_key: string; claimed_at: string}>;

  const allowedThreadSet = new Set<string>([
    active.profile_id,
    ...PUBLIC_SHOWCASE_PROFILE_IDS,
    ...connectedProfileIds,
  ]);
  const rawChats = db
    .prepare('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT 180')
    .all() as unknown as Array<{
      id: string;
      thread_profile_id: string;
      sender_name: string;
      body: string;
      is_gift_note: number;
      created_at: string;
    }>;
  const chats = rawChats
    .filter(
      (c) =>
        allowedThreadSet.has(c.thread_profile_id) ||
        (!isGuestSession && c.sender_name === active.name)
    )
    .reverse()
    .slice(-100);

  // Rolling 7-day weekly activity, play time & task completion growth
  const todayStr = getUtcDateString(0);
  const taskCountsByDay = new Map<string, number>();
  for (const row of claimedRows) {
    const dayKey = (row.claimed_at || '').slice(0, 10) || todayStr;
    taskCountsByDay.set(dayKey, (taskCountsByDay.get(dayKey) || 0) + 1);
  }
  const giftCountsByDay = new Map<string, number>();
  for (const g of giftLogs) {
    if (g.sender_profile_id !== active.profile_id) continue;
    const dayKey = (g.created_at || '').slice(0, 10) || todayStr;
    giftCountsByDay.set(dayKey, (giftCountsByDay.get(dayKey) || 0) + 1);
  }
  const momentCountsByDay = new Map<string, number>();
  for (const m of moments) {
    if (m.author_profile_id !== active.profile_id) continue;
    const dayKey = (m.created_at || '').slice(0, 10) || todayStr;
    momentCountsByDay.set(dayKey, (momentCountsByDay.get(dayKey) || 0) + 1);
  }

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const baseSeed = Math.max(1, (active.level % 7) + (active.checkin_streak || 0));
  let runningCumulative = 0;
  const weeklyMetrics = Array.from({length: 7}, (_, idx) => {
    const offset = idx - 6;
    const dateStr = getUtcDateString(offset);
    const dObj = new Date(dateStr + 'T12:00:00Z');
    const label = offset === 0 ? 'Today' : dayNames[dObj.getUTCDay()];

    const realTasks = taskCountsByDay.get(dateStr) || 0;
    const realGifts = giftCountsByDay.get(dateStr) || 0;
    const realMoments = momentCountsByDay.get(dateStr) || 0;

    // Historical baseline anchored deterministically to profile level/streak + real actions
    const baselineTasks =
      offset === 0
        ? realTasks
        : realTasks > 0
          ? realTasks
          : ((baseSeed + idx) % 3) + 1;
    const tasksCompleted = Math.max(realTasks, baselineTasks);
    runningCumulative += tasksCompleted;

    const activityScore =
      offset === 0
        ? Math.min(
            100,
            Math.max(
              active.activeness_daily,
              25 + tasksCompleted * 15 + realGifts * 8 + realMoments * 10
            )
          )
        : Math.min(
            100,
            28 + ((baseSeed * 7 + idx * 13) % 44) + tasksCompleted * 8
          );

    const playTimeMinutes =
      offset === 0
        ? Math.round(
            18 +
              tasksCompleted * 14 +
              realGifts * 6 +
              realMoments * 9 +
              active.activeness_daily * 0.45
          )
        : Math.round(24 + ((baseSeed * 11 + idx * 17) % 48) + tasksCompleted * 11);

    return {
      day: label,
      date: dateStr,
      activityScore,
      playTimeMinutes,
      tasksCompleted,
      cumulativeTasks: runningCumulative,
    };
  });

  const mappedActive = toSocialProfileDto(active, true);
  const dailyCheckin = {
    streak: mappedActive.checkinStreak,
    lastCheckinDate: mappedActive.lastCheckinDate,
    canClaimToday: mappedActive.canClaimDailyCheckin,
    cycleDay: mappedActive.canClaimDailyCheckin
      ? (mappedActive.checkinStreak % DAILY_CHECKIN_REWARDS.length) + 1
      : mappedActive.checkinStreak > 0
        ? ((mappedActive.checkinStreak - 1) % DAILY_CHECKIN_REWARDS.length) + 1
        : 1,
  };

  return {
    activeProfile: mappedActive,
    profiles: allProfiles.map((row) =>
      toSocialProfileDto(row, row.profile_id === active.profile_id)
    ),
    connectedProfileIds,
    dailyCheckin,
    weeklyMetrics,
    moments: moments.map((m) => ({
      id: m.id,
      authorProfileId: m.author_profile_id,
      authorName: m.author_name,
      tag: m.tag,
      content: m.content,
      likes: m.likes,
      createdAt: m.created_at,
    })),
    giftLogs: giftLogs.map((g) => {
      const matchedRecipient = allProfiles.find(
        (p) => p.profile_id === g.recipient_profile_id
      );
      return {
        id: g.id,
        senderProfileId: g.sender_profile_id,
        senderName: g.sender_name,
        recipientProfileId: g.recipient_profile_id,
        recipientName:
          g.recipient_name || matchedRecipient?.name || g.recipient_profile_id,
        giftKey: g.gift_key,
        giftName: g.gift_name,
        quantity: g.quantity,
        totalGold: g.total_gold,
        charmGained: g.charm_gained,
        starsGained: g.stars_gained,
        bonusGold: g.bonus_gold,
        comboCoinsReturned: Number(g.combo_coins_returned || 0),
        comboGoldReturned: Number(g.combo_gold_returned || 0),
        customMessage: g.custom_message || '',
        isPrivate: Boolean(g.is_private),
        createdAt: g.created_at,
      };
    }),
    ownedItems: ownedItems.map((o) => ({
      id: o.id,
      ownerProfileId: o.owner_profile_id,
      itemKey: o.item_key,
      itemCategory: o.item_category,
      itemName: o.item_name,
      acquiredAt: o.acquired_at,
    })),
    claimedTasks: claimedRows.map((c) => c.task_key),
    chats: chats.map((c) => ({
      id: c.id,
      threadProfileId: c.thread_profile_id,
      senderName: c.sender_name,
      body: c.body,
      isGiftNote: Boolean(c.is_gift_note),
      createdAt: c.created_at,
    })),
  };
}

app.get('/api/social/state', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  res.json(buildSocialStatePayload(active));
});

app.post('/api/social/sync-cloud', requireAuth('member'), (req: AuthedRequest, res: Response) => {
  const uid = req.authPayload!.sub;
  const member = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as MemberRow | undefined;
  if (!member) {
    res.status(404).json({error: 'Member record not found.'});
    return;
  }

  let active = ensurePlayerProfileForMember(member);
  const body = (req.body || {}) as Record<string, unknown>;

  if (body.profileSnapshot) {
    maybeApplyCloudSnapshot(active, body.profileSnapshot, false);
    active = ensurePlayerProfileForMember(member);
  }

  let newlyReceivedGifts: ReturnType<typeof mergeCloudGiftLogs> = [];
  if (Array.isArray(body.cloudGifts) && body.cloudGifts.length > 0) {
    mergeCloudGiftLogs(active, body.cloudGifts, false);
  }
  if (Array.isArray(body.mailboxGifts) && body.mailboxGifts.length > 0) {
    newlyReceivedGifts = mergeCloudGiftLogs(active, body.mailboxGifts, true);
  }

  const refreshed = db
    .prepare('SELECT * FROM player_profiles WHERE profile_id = ? LIMIT 1')
    .get(active.profile_id) as unknown as SocialProfileRow;

  res.json({
    synced: true,
    newlyReceivedGifts,
    state: buildSocialStatePayload(refreshed || active),
  });
});

app.get('/api/social/invite/summary', requireAuth('member'), (req: AuthedRequest, res: Response) => {
  const uid = req.authPayload!.sub;
  const own = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as MemberRow | undefined;
  if (!own) {
    res.status(404).json({error: 'Member not found.'});
    return;
  }

  const invitedRows = db
    .prepare(
      'SELECT uid, custom_user_id, username, full_name, created_at FROM members WHERE invited_by_uid = ? ORDER BY created_at DESC LIMIT 40'
    )
    .all(uid) as Array<{
      uid: string;
      custom_user_id: string;
      username: string;
      full_name: string;
      created_at: string;
    }>;

  const connectedRows = db
    .prepare(
      `SELECT m.uid, m.custom_user_id, m.username, m.full_name, mc.added_at
       FROM member_connections mc
       JOIN members m ON m.uid = mc.friend_uid
       WHERE mc.owner_uid = ? AND m.status != 'banned'
       ORDER BY mc.added_at DESC LIMIT 60`
    )
    .all(uid) as Array<{
      uid: string;
      custom_user_id: string;
      username: string;
      full_name: string;
      added_at: string;
    }>;

  res.json({
    ownCustomUserId: own.custom_user_id,
    ownUsername: own.username,
    invitedCount: invitedRows.length,
    invitedMembers: invitedRows.map((r) => ({
      uid: r.uid,
      customUserId: r.custom_user_id,
      username: r.username,
      fullName: r.full_name,
      createdAt: r.created_at,
    })),
    connectedMembers: connectedRows.map((r) => ({
      uid: r.uid,
      profileId: `prof_${r.uid}`,
      customUserId: r.custom_user_id,
      username: r.username,
      fullName: r.full_name,
      addedAt: r.added_at,
    })),
  });
});

app.post('/api/social/friends/add', requireAuth('member'), (req: AuthedRequest, res: Response) => {
  const ownUid = req.authPayload!.sub;
  const ownMember = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(ownUid) as MemberRow | undefined;
  if (!ownMember) {
    res.status(404).json({error: 'Authenticated member not found.'});
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const identifier = sanitizeText(body.identifier, 40);
  if (!identifier) {
    res.status(400).json({error: 'Enter a member User ID or Username to add.'});
    return;
  }

  let target = db
    .prepare(
      `SELECT * FROM members
       WHERE custom_user_id = ? OR username_lower = ?
       LIMIT 1`
    )
    .get(identifier.toUpperCase(), identifier.toLowerCase()) as MemberRow | undefined;

  // Cross-deployment Cloud Directory hydration if friend registered on another server instance
  if (!target && body.cloudDirectoryEntry && typeof body.cloudDirectoryEntry === 'object') {
    const dir = body.cloudDirectoryEntry as Record<string, unknown>;
    const dirProfileId = sanitizeText(dir.profileId, 80).replace(/[^a-zA-Z0-9_-]/g, '');
    const dirCustomId = sanitizeText(dir.customUserId, 16).toUpperCase();
    const dirUsername = sanitizeText(dir.username, 20);
    const dirDisplayName = sanitizeText(dir.displayName, 60) || dirUsername;
    const dirNumericId = sanitizeText(dir.numericId, 24) || '30000001';
    const dirBadge = sanitizeText(dir.badge, 40) || 'STANDARD';
    const dirLevel = Math.max(1, Math.min(999, Math.round(Number(dir.level) || 12)));
    const dirCharm = Math.max(0, Math.min(99999999, Math.round(Number(dir.charm) || 1250)));
    const dirAvatarUrl =
      typeof dir.avatarUrl === 'string' && dir.avatarUrl.length <= 200000 ? dir.avatarUrl : '';

    if (
      dirProfileId &&
      CUSTOM_USER_ID_REGEX.test(dirCustomId) &&
      USERNAME_REGEX.test(dirUsername)
    ) {
      const targetUid = dirProfileId.startsWith('prof_')
        ? dirProfileId.slice(5)
        : `dir_${dirCustomId}`;
      const nowDir = new Date().toISOString();
      const syntheticEmail = `${dirUsername.toLowerCase()}+cloud@rainaksh.local`;
      const placeholderPass = hashSecret(crypto.randomBytes(16).toString('hex'));

      db.prepare(
        `INSERT OR IGNORE INTO members (
          uid, custom_user_id, username, username_lower, full_name, email,
          phone, phone_normalized, tier, bio, password_hash,
          security_question, security_answer_hash, recovery_code_hash,
          status, status_reason, reviewed_by, invited_by_uid, invite_reward_count,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, '', NULL, 'standard', '', ?, 'Cloud directory', ?, ?, 'approved', '', 'Cloud Directory', '', 0, ?, ?)`
      ).run(
        targetUid,
        dirCustomId,
        dirUsername,
        dirUsername.toLowerCase(),
        dirDisplayName,
        syntheticEmail,
        placeholderPass,
        placeholderPass,
        placeholderPass,
        nowDir,
        nowDir
      );

      db.prepare(
        `INSERT OR IGNORE INTO player_profiles (
          profile_id, member_uid, name, numeric_id, gender, level, exp, exp_max,
          charm, next_charm_target, badge, location, signature,
          orange_coins, blue_coins, gold, activeness_daily, family_activeness,
          family_fund, family_name, family_id, moments_count, gifts_count, stars_count,
          online_status, equipped_frame, equipped_bubble, equipped_bg,
          relations_json, guard_json, avatar_url, updated_at
        ) VALUES (?, ?, ?, ?, 'Player', ?, 120, 400, ?, 4000, ?, 'India', 'Cross-deployment RAINAKSH WORLD player!', 660, 194, 5500, 20, 30, 69300, 'SHADOW-UNIT', '12302', 0, 0, 0, 'Online', 'Rainbow Unicorn Frame', 'Chick Chat Bubble', 'Shining Stage Room BG', '["Besties"]', '[]', ?, ?)`
      ).run(
        dirProfileId,
        targetUid,
        dirDisplayName,
        dirNumericId,
        dirLevel,
        dirCharm,
        dirBadge,
        dirAvatarUrl,
        nowDir
      );

      target = db
        .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
        .get(targetUid) as MemberRow | undefined;
    }
  }

  if (!target) {
    res.status(404).json({
      error: `No registered player found with User ID or Username "${identifier}".`,
    });
    return;
  }
  if (target.uid === ownUid) {
    res.status(400).json({error: 'You cannot add your own User ID as a friend.'});
    return;
  }
  if (target.status === 'banned') {
    res.status(403).json({error: 'This member account is suspended.'});
    return;
  }

  const existing = db
    .prepare('SELECT 1 FROM member_connections WHERE owner_uid = ? AND friend_uid = ? LIMIT 1')
    .get(ownUid, target.uid);
  if (existing) {
    res.status(409).json({
      error: `${target.full_name} (${target.custom_user_id}) is already in your Squad Friends list.`,
    });
    return;
  }

  const now = new Date().toISOString();
  const active = ensurePlayerProfileForMember(ownMember);
  const targetProfile = ensurePlayerProfileForMember(target);

  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT OR IGNORE INTO member_connections (owner_uid, friend_uid, added_at) VALUES (?, ?, ?)'
    ).run(ownUid, target.uid, now);
    db.prepare(
      'INSERT OR IGNORE INTO member_connections (owner_uid, friend_uid, added_at) VALUES (?, ?, ?)'
    ).run(target.uid, ownUid, now);

    db.prepare(
      'INSERT INTO chat_messages (id, thread_profile_id, sender_name, body, is_gift_note, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    ).run(
      `chat_${crypto.randomBytes(5).toString('hex')}`,
      targetProfile.profile_id,
      ownMember.full_name || ownMember.username,
      `Added ${target.custom_user_id} (@${target.username}) to Squad Friends!`,
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Failed to add member.'});
    return;
  }

  const refreshed = resolveActiveSocialProfile(req);
  res.status(201).json({
    message: `Added ${target.full_name} (${target.custom_user_id} · ${target.username}) to your Squad!`,
    addedMember: {
      uid: target.uid,
      profileId: targetProfile.profile_id,
      customUserId: target.custom_user_id,
      username: target.username,
      fullName: target.full_name,
    },
    state: buildSocialStatePayload(refreshed || active),
  });
});

app.post('/api/social/gift', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const recipientId = sanitizeText(body.recipientId, 80);
  const giftKey = sanitizeText(body.giftKey, 60);
  const quantity = Math.max(1, Math.min(99, Number(body.quantity) || 1));
  const isPrivate = Boolean(body.isPrivate);
  const customMessage = sanitizeText(body.customMessage, 160);

  const gift = GIFT_CATALOG.find((g) => g.key === giftKey);
  if (!gift) {
    res.status(400).json({error: 'Invalid gift item selected.'});
    return;
  }

  const recipient = db
    .prepare('SELECT * FROM player_profiles WHERE profile_id = ? LIMIT 1')
    .get(recipientId) as unknown as SocialProfileRow | undefined;
  if (!recipient) {
    res.status(404).json({error: 'Recipient profile not found.'});
    return;
  }

  const totalGold = gift.goldCost * quantity;
  if (active.gold < totalGold) {
    res.status(400).json({
      error: `Need ${totalGold} Gold (current balance: ${active.gold} Gold). Grab a Gold pack in Shop or complete Tasks.`,
    });
    return;
  }

  const charmGained = gift.charmExcluded ? 0 : Math.floor(totalGold / 5);
  const starsGained = quantity >= 30 ? 3 : quantity >= 10 ? 2 : 1;
  const bonusMultiplier = gift.goldCost >= 100 ? crypto.randomInt(1, 6) : 0;
  const bonusGold = bonusMultiplier > 0 ? Math.min(5 * gift.goldCost, gift.goldCost * bonusMultiplier) : 0;

  // Gift-Combo Coin Rewards returned to sender for 5x+ combos
  let comboCoinsReturned = 0;
  let comboGoldReturned = 0;
  if (quantity >= 30) {
    comboCoinsReturned = Math.max(120, Math.round(totalGold * 0.35));
    comboGoldReturned = Math.max(50, Math.round(totalGold * 0.05));
  } else if (quantity >= 10) {
    comboCoinsReturned = Math.max(40, Math.round(totalGold * 0.2));
    comboGoldReturned = 20;
  } else if (quantity >= 5) {
    comboCoinsReturned = Math.max(15, Math.round(totalGold * 0.1));
  }

  const now = new Date().toISOString();
  const nextExp = grantExp(active, Math.min(120, Math.max(10, Math.floor(totalGold / 25))));

  let guards: Array<{name: string; points: number}> = [];
  try {
    guards = JSON.parse(recipient.guard_json) as Array<{name: string; points: number}>;
  } catch {
    guards = [];
  }
  if (!isPrivate) {
    const existingGuard = guards.find((g) => g.name === active.name);
    const guardGain = Math.max(5, Math.floor(totalGold / 2));
    if (existingGuard) {
      existingGuard.points += guardGain;
    } else {
      guards.push({name: active.name, points: guardGain});
    }
    guards.sort((a, b) => b.points - a.points);
  }

  let createdGiftRecord: {
    id: string;
    senderProfileId: string;
    senderName: string;
    recipientProfileId: string;
    recipientName: string;
    giftKey: string;
    giftName: string;
    quantity: number;
    totalGold: number;
    charmGained: number;
    starsGained: number;
    bonusGold: number;
    comboCoinsReturned: number;
    comboGoldReturned: number;
    customMessage: string;
    isPrivate: boolean;
    createdAt: string;
  } | null = null;

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE player_profiles
       SET gold = gold - ? + ?, orange_coins = orange_coins + ?, level = ?, exp = ?, exp_max = ?, activeness_daily = MIN(100, activeness_daily + 15), updated_at = ?
       WHERE profile_id = ?`
    ).run(
      totalGold,
      comboGoldReturned,
      comboCoinsReturned,
      nextExp.level,
      nextExp.exp,
      nextExp.expMax,
      now,
      active.profile_id
    );

    db.prepare(
      `UPDATE player_profiles
       SET charm = charm + ?, gold = gold + ?, gifts_count = gifts_count + 1, stars_count = stars_count + ?, guard_json = ?, updated_at = ?
       WHERE profile_id = ?`
    ).run(
      charmGained,
      bonusGold,
      starsGained,
      JSON.stringify(guards.slice(0, 12)),
      now,
      recipient.profile_id
    );

    const giftId = `glog_${crypto.randomBytes(5).toString('hex')}`;
    db.prepare(
      `INSERT INTO gift_logs (
        id, sender_profile_id, sender_name, recipient_profile_id, recipient_name, gift_key, gift_name,
        quantity, total_gold, charm_gained, stars_gained, bonus_gold, combo_coins_returned, combo_gold_returned, custom_message, is_private, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      giftId,
      active.profile_id,
      active.name,
      recipient.profile_id,
      recipient.name,
      gift.key,
      gift.name,
      quantity,
      totalGold,
      charmGained,
      starsGained,
      bonusGold,
      comboCoinsReturned,
      comboGoldReturned,
      customMessage,
      isPrivate ? 1 : 0,
      now
    );

    createdGiftRecord = {
      id: giftId,
      senderProfileId: active.profile_id,
      senderName: active.name,
      recipientProfileId: recipient.profile_id,
      recipientName: recipient.name,
      giftKey: gift.key,
      giftName: gift.name,
      quantity,
      totalGold,
      charmGained,
      starsGained,
      bonusGold,
      comboCoinsReturned,
      comboGoldReturned,
      customMessage,
      isPrivate,
      createdAt: now,
    };

    if (!isPrivate) {
      db.prepare(
        'INSERT INTO chat_messages (id, thread_profile_id, sender_name, body, is_gift_note, created_at) VALUES (?, ?, ?, ?, 1, ?)'
      ).run(
        `chat_${crypto.randomBytes(5).toString('hex')}`,
        recipient.profile_id,
        active.name,
        `Sent ${quantity}x ${gift.name} (+${charmGained} Charm, +${starsGained} Star${starsGained > 1 ? 's' : ''}${bonusGold > 0 ? `, +${bonusGold} Gold Drop` : ''}${comboCoinsReturned > 0 ? `, Combo Coins Return +${comboCoinsReturned} Orange Coins` : ''}${comboGoldReturned > 0 ? ` & +${comboGoldReturned} Gold` : ''})${customMessage ? ` — "${customMessage}"` : ''}`,
        now
      );
    }

    db.exec('COMMIT');

    arenaHub.broadcastGift({
      giftId,
      senderProfileId: active.profile_id,
      senderName: active.name,
      recipientProfileId: recipient.profile_id,
      recipientName: recipient.name,
      giftName: gift.name,
      quantity,
      totalGold,
      charmGained,
      starsGained,
      bonusGold,
      comboCoinsReturned,
      comboGoldReturned,
      customMessage,
      isPrivate,
      createdAt: now,
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Gift send failed.'});
    return;
  }

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    summary: {
      giftName: gift.name,
      recipientName: recipient.name,
      quantity,
      charmGained,
      starsGained,
      bonusGold,
      comboCoinsReturned,
      comboGoldReturned,
      customMessage,
      isPrivate,
    },
    giftRecord: createdGiftRecord,
    state: buildSocialStatePayload(refreshed),
  });
});

app.post('/api/social/shop/buy', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const itemKey = sanitizeText(body.itemKey, 80);
  const item = SHOP_ITEMS.find((i) => i.key === itemKey);
  if (!item) {
    res.status(400).json({error: 'Shop item not found.'});
    return;
  }

  const now = new Date().toISOString();

  if (item.currency === 'inr' && item.goldBonus) {
    db.prepare(
      'UPDATE player_profiles SET gold = gold + ?, activeness_daily = MIN(100, activeness_daily + 10), updated_at = ? WHERE profile_id = ?'
    ).run(item.goldBonus, now, active.profile_id);
    const refreshed = resolveActiveSocialProfile(req);
    res.json({
      message: `Added ${item.goldBonus.toLocaleString()} Gold to your preview wallet.`,
      state: buildSocialStatePayload(refreshed),
    });
    return;
  }

  if (item.currency === 'activity') {
    db.prepare(
      'INSERT OR IGNORE INTO owned_items (id, owner_profile_id, item_key, item_category, item_name, acquired_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      `own_${crypto.randomBytes(5).toString('hex')}`,
      active.profile_id,
      item.key,
      item.subType,
      item.name,
      now
    );
    const refreshed = resolveActiveSocialProfile(req);
    res.json({
      message: `Claimed event item "${item.name}" into your wardrobe.`,
      state: buildSocialStatePayload(refreshed),
    });
    return;
  }

  if (item.currency === 'gold' && active.gold < item.price) {
    res.status(400).json({error: `Requires ${item.price.toLocaleString()} Gold.`});
    return;
  }
  if (item.currency === 'orange' && active.orange_coins < item.price) {
    res.status(400).json({error: `Requires ${item.price.toLocaleString()} Orange Coins.`});
    return;
  }
  if (item.currency === 'blue' && active.blue_coins < item.price) {
    res.status(400).json({error: `Requires ${item.price.toLocaleString()} Blue Coins.`});
    return;
  }

  db.exec('BEGIN');
  try {
    if (item.currency === 'gold') {
      db.prepare('UPDATE player_profiles SET gold = gold - ?, updated_at = ? WHERE profile_id = ?').run(
        item.price,
        now,
        active.profile_id
      );
    } else if (item.currency === 'orange') {
      db.prepare('UPDATE player_profiles SET orange_coins = orange_coins - ?, updated_at = ? WHERE profile_id = ?').run(
        item.price,
        now,
        active.profile_id
      );
    } else if (item.currency === 'blue') {
      db.prepare('UPDATE player_profiles SET blue_coins = blue_coins - ?, updated_at = ? WHERE profile_id = ?').run(
        item.price,
        now,
        active.profile_id
      );
    }

    if (item.key === 'normal_chest') {
      const nextExp = grantExp(active, 60);
      db.prepare(
        'UPDATE player_profiles SET gold = gold + 150, level = ?, exp = ?, exp_max = ?, updated_at = ? WHERE profile_id = ?'
      ).run(nextExp.level, nextExp.exp, nextExp.expMax, now, active.profile_id);
    } else if (item.subType === 'coin_pack' && item.coinBonus) {
      db.prepare(
        'UPDATE player_profiles SET orange_coins = orange_coins + ?, activeness_daily = MIN(100, activeness_daily + 10), updated_at = ? WHERE profile_id = ?'
      ).run(item.coinBonus, now, active.profile_id);
    } else {
      db.prepare(
        'INSERT OR IGNORE INTO owned_items (id, owner_profile_id, item_key, item_category, item_name, acquired_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `own_${crypto.randomBytes(5).toString('hex')}`,
        active.profile_id,
        item.key,
        item.subType,
        item.name,
        now
      );

      if (item.subType === 'frame') {
        db.prepare('UPDATE player_profiles SET equipped_frame = ?, updated_at = ? WHERE profile_id = ?').run(
          item.name,
          now,
          active.profile_id
        );
      } else if (item.subType === 'bubble') {
        db.prepare('UPDATE player_profiles SET equipped_bubble = ?, updated_at = ? WHERE profile_id = ?').run(
          item.name,
          now,
          active.profile_id
        );
      } else if (item.subType === 'room_bg') {
        db.prepare('UPDATE player_profiles SET equipped_bg = ?, updated_at = ? WHERE profile_id = ?').run(
          item.name,
          now,
          active.profile_id
        );
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Purchase failed.'});
    return;
  }

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    message:
      item.key === 'normal_chest'
        ? 'Opened Normal Supply Chest: +150 Gold & +60 EXP!'
        : item.subType === 'coin_pack' && item.coinBonus
          ? `Converted ${item.price.toLocaleString()} Gold into +${item.coinBonus.toLocaleString()} Orange Coins!`
          : `Purchased "${item.name}" successfully.`,
    state: buildSocialStatePayload(refreshed),
  });
});

app.post('/api/social/shop/equip', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const itemKey = sanitizeText(body.itemKey, 80);
  const item = SHOP_ITEMS.find((i) => i.key === itemKey);
  if (!item) {
    res.status(400).json({error: 'Item not found.'});
    return;
  }

  const now = new Date().toISOString();
  if (item.subType === 'frame') {
    db.prepare('UPDATE player_profiles SET equipped_frame = ?, updated_at = ? WHERE profile_id = ?').run(
      item.name,
      now,
      active.profile_id
    );
  } else if (item.subType === 'bubble') {
    db.prepare('UPDATE player_profiles SET equipped_bubble = ?, updated_at = ? WHERE profile_id = ?').run(
      item.name,
      now,
      active.profile_id
    );
  } else if (item.subType === 'room_bg') {
    db.prepare('UPDATE player_profiles SET equipped_bg = ?, updated_at = ? WHERE profile_id = ?').run(
      item.name,
      now,
      active.profile_id
    );
  }

  const refreshed = resolveActiveSocialProfile(req);
  res.json({state: buildSocialStatePayload(refreshed)});
});

app.post('/api/social/moments', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const content = sanitizeText(body.content, 280);
  const tag = sanitizeText(body.tag, 40) || 'Squad Update';
  if (content.length < 3) {
    res.status(400).json({error: 'Moment post must be at least 3 characters.'});
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO moments (id, author_profile_id, author_name, tag, content, likes, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
  ).run(`mom_${crypto.randomBytes(5).toString('hex')}`, active.profile_id, active.name, tag, content, now);

  db.prepare('UPDATE player_profiles SET moments_count = moments_count + 1, updated_at = ? WHERE profile_id = ?').run(
    now,
    active.profile_id
  );

  const refreshed = resolveActiveSocialProfile(req);
  res.json({state: buildSocialStatePayload(refreshed)});
});

app.post('/api/social/moments/like', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const id = sanitizeText(body.id, 80);
  db.prepare('UPDATE moments SET likes = likes + 1 WHERE id = ?').run(id);
  const refreshed = resolveActiveSocialProfile(req);
  res.json({state: buildSocialStatePayload(refreshed)});
});

app.post('/api/social/tasks/claim', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const taskKey = sanitizeText(body.taskKey, 80);
  const task = TASK_CATALOG.find((t) => t.key === taskKey);
  const chest = !task
    ? ACTIVENESS_CHEST_CATALOG.find((c) => c.key === taskKey)
    : undefined;

  if (!task && !chest) {
    res.status(400).json({error: 'Unknown task or chest.'});
    return;
  }

  if (chest) {
    const progress =
      chest.group === 'Family' ? active.family_activeness : active.activeness_daily;
    if (progress < chest.milestone) {
      res.status(400).json({error: `Reach ${chest.milestone} activeness points to unlock this chest.`});
      return;
    }
  }

  const already = db
    .prepare('SELECT task_key FROM claimed_tasks WHERE owner_profile_id = ? AND task_key = ? LIMIT 1')
    .get(active.profile_id, taskKey);
  if (already) {
    res.status(409).json({error: chest ? 'Activity chest already collected.' : 'Task reward already claimed.'});
    return;
  }

  const now = new Date().toISOString();
  const rewardSource = task || chest!;
  const nextExp = grantExp(active, rewardSource.expReward);

  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO claimed_tasks (owner_profile_id, task_key, claimed_at) VALUES (?, ?, ?)').run(
      active.profile_id,
      taskKey,
      now
    );

    if (rewardSource.group === 'Family') {
      db.prepare(
        `UPDATE player_profiles
         SET blue_coins = blue_coins + ?, gold = gold + ?, family_activeness = MIN(100, family_activeness + ?),
             family_fund = family_fund + ?, level = ?, exp = ?, exp_max = ?, updated_at = ?
         WHERE profile_id = ?`
      ).run(
        rewardSource.coinReward,
        rewardSource.goldReward,
        task ? task.activenessGain : 0,
        task ? 500 : 0,
        nextExp.level,
        nextExp.exp,
        nextExp.expMax,
        now,
        active.profile_id
      );
    } else {
      db.prepare(
        `UPDATE player_profiles
         SET orange_coins = orange_coins + ?, gold = gold + ?, activeness_daily = MIN(100, activeness_daily + ?),
             level = ?, exp = ?, exp_max = ?, updated_at = ?
         WHERE profile_id = ?`
      ).run(
        rewardSource.coinReward,
        rewardSource.goldReward,
        task ? task.activenessGain : 0,
        nextExp.level,
        nextExp.exp,
        nextExp.expMax,
        now,
        active.profile_id
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Claim failed.'});
    return;
  }

  const refreshed = resolveActiveSocialProfile(req);
  const label = task
    ? `"${task.title}" (${task.rewardText})`
    : `${chest!.group} ${chest!.milestone} Pts Activity Chest (${chest!.rewardText})`;
  res.json({
    message: `Collected ${label}`,
    state: buildSocialStatePayload(refreshed),
  });
});

app.post('/api/social/game/complete', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const gameId = sanitizeText(body.gameId, 60);
  const dbGame = db
    .prepare('SELECT id, title, coin_reward, exp_reward, enabled FROM platform_games WHERE id = ? LIMIT 1')
    .get(gameId) as
    | {id: string; title: string; coin_reward: number; exp_reward: number; enabled: number}
    | undefined;
  const fallbackGame = GAME_CATALOG.find((g) => g.id === gameId);
  const resolved = dbGame
    ? {
        id: dbGame.id,
        title: dbGame.title,
        coinReward: dbGame.coin_reward,
        expReward: dbGame.exp_reward,
        enabled: dbGame.enabled === 1,
      }
    : fallbackGame
      ? {
          id: fallbackGame.id,
          title: fallbackGame.title,
          coinReward: fallbackGame.coinReward,
          expReward: fallbackGame.expReward,
          enabled: true,
        }
      : null;

  if (!resolved || !resolved.enabled) {
    res.status(400).json({error: 'Game not found or currently disabled.'});
    return;
  }

  const now = new Date().toISOString();
  const nextExp = grantExp(active, resolved.expReward);

  db.prepare(
    `UPDATE player_profiles
     SET orange_coins = orange_coins + ?, activeness_daily = MIN(100, activeness_daily + 15),
         level = ?, exp = ?, exp_max = ?, updated_at = ?
     WHERE profile_id = ?`
  ).run(resolved.coinReward, nextExp.level, nextExp.exp, nextExp.expMax, now, active.profile_id);

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    message: `${resolved.title} complete! Earned +${resolved.coinReward} Orange Coins & +${resolved.expReward} EXP.`,
    state: buildSocialStatePayload(refreshed),
  });
});

app.post('/api/social/profile/customize', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const rawGlow = sanitizeText(body.nameGlowStyle, 24).toLowerCase();
  const nextGlow = VALID_NAME_GLOW_STYLES.has(rawGlow)
    ? rawGlow
    : String(active.name_glow_style || 'royal');
  const nextSignature =
    typeof body.signature === 'string'
      ? sanitizeText(body.signature, 200)
      : active.signature;
  const nextName =
    typeof body.displayName === 'string' && sanitizeText(body.displayName, 40).length >= 2
      ? sanitizeText(body.displayName, 40)
      : active.name;
  const nextAvatarUrl =
    body.avatarUrl === ''
      ? ''
      : typeof body.avatarUrl === 'string'
        ? sanitizeSafeImageOrUrl(body.avatarUrl) || active.avatar_url || ''
        : active.avatar_url || '';
  const nextCoverUrl =
    body.coverUrl === ''
      ? ''
      : typeof body.coverUrl === 'string'
        ? sanitizeSafeImageOrUrl(body.coverUrl) || active.cover_url || ''
        : active.cover_url || '';
  const nextGender =
    typeof body.gender === 'string' && sanitizeText(body.gender, 24)
      ? sanitizeText(body.gender, 24)
      : active.gender;
  const nextLocation =
    typeof body.location === 'string' && sanitizeText(body.location, 60)
      ? sanitizeText(body.location, 60)
      : active.location;
  const nextBirthday =
    typeof body.birthday === 'string'
      ? sanitizeText(body.birthday, 20)
      : active.birthday || '';
  const nextFrame =
    typeof body.equippedFrame === 'string' && sanitizeText(body.equippedFrame, 60)
      ? sanitizeText(body.equippedFrame, 60)
      : active.equipped_frame;
  const nextShowPlayShow =
    typeof body.showPlayShow === 'boolean'
      ? body.showPlayShow
        ? 1
        : 0
      : active.show_play_show ?? 1;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE player_profiles
     SET name = ?, signature = ?, name_glow_style = ?, avatar_url = ?, cover_url = ?, gender = ?, location = ?, birthday = ?, equipped_frame = ?, show_play_show = ?, updated_at = ?
     WHERE profile_id = ?`
  ).run(
    nextName,
    nextSignature,
    nextGlow,
    nextAvatarUrl,
    nextCoverUrl,
    nextGender,
    nextLocation,
    nextBirthday,
    nextFrame,
    nextShowPlayShow,
    now,
    active.profile_id
  );

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    message: 'Profile & avatar settings saved cleanly.',
    state: buildSocialStatePayload(refreshed),
  });
});

app.post('/api/social/chat', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const threadProfileId = sanitizeText(body.threadProfileId, 80);
  const text = sanitizeText(body.body, 300);
  if (!threadProfileId || !text) {
    res.status(400).json({error: 'Thread and message text required.'});
    return;
  }

  const isPublicOrSelf =
    threadProfileId === active.profile_id ||
    PUBLIC_SHOWCASE_PROFILE_IDS.has(threadProfileId);
  if (!isPublicOrSelf) {
    if (!active.member_uid) {
      res.status(401).json({error: 'Sign in to message registered players.'});
      return;
    }
    const friendUid = threadProfileId.startsWith('prof_')
      ? threadProfileId.slice('prof_'.length)
      : '';
    const isConnected = friendUid
      ? Boolean(
          db
            .prepare(
              'SELECT 1 FROM member_connections WHERE owner_uid = ? AND friend_uid = ? LIMIT 1'
            )
            .get(active.member_uid, friendUid)
        )
      : false;
    if (!isConnected) {
      res.status(403).json({error: 'Add this player to your Squad friends list to message privately.'});
      return;
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO chat_messages (id, thread_profile_id, sender_name, body, is_gift_note, created_at) VALUES (?, ?, ?, ?, 0, ?)'
  ).run(`chat_${crypto.randomBytes(5).toString('hex')}`, threadProfileId, active.name, text, now);

  const refreshed = resolveActiveSocialProfile(req);
  res.json({state: buildSocialStatePayload(refreshed)});
});

app.post('/api/social/bff/bid', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const partnerName = sanitizeText(body.partnerName, 60) || '✧D e v✧';
  const bffLabel = sanitizeText(body.bffLabel, 30) || 'Besties';
  const BID_COST = 4000;

  if (active.gold < BID_COST) {
    res.status(400).json({error: `Voice Room BFF Auction requires ${BID_COST} Gold.`});
    return;
  }

  let rels: string[] = [];
  try {
    rels = JSON.parse(active.relations_json) as string[];
  } catch {
    rels = [];
  }
  const entry = `${bffLabel} (${partnerName})`;
  if (!rels.includes(entry)) rels.unshift(entry);

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE player_profiles SET gold = gold - ?, relations_json = ?, updated_at = ? WHERE profile_id = ?'
  ).run(BID_COST, JSON.stringify(rels.slice(0, 8)), now, active.profile_id);

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    message: `BFF Auction bid won! Paired "${entry}" for 4,000 Gold.`,
    state: buildSocialStatePayload(refreshed),
  });
});

// --- First-Login-of-the-Day Energy Check-In Grant ---
app.post('/api/social/energy-checkin', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const today = getUtcDateString(0);
  const lastEnergyDate = active.last_energy_checkin_date || '';
  const currentEnergy = typeof active.energy === 'number' ? active.energy : 100;
  const streak = typeof active.checkin_streak === 'number' ? active.checkin_streak : 0;

  if (lastEnergyDate === today) {
    res.json({
      alreadyGranted: true,
      energyGranted: 0,
      energyTotal: currentEnergy,
      streak,
      message: "Today's first-login Energy points are already credited to your profile.",
      state: buildSocialStatePayload(active),
    });
    return;
  }

  const streakBonus = Math.min(35, streak * 5);
  const energyGranted = 25 + streakBonus;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE player_profiles
     SET energy = energy + ?,
         last_energy_checkin_date = ?,
         activeness_daily = MIN(100, activeness_daily + 10),
         updated_at = ?
     WHERE profile_id = ?`
  ).run(energyGranted, today, now, active.profile_id);

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    alreadyGranted: false,
    energyGranted,
    energyTotal: typeof refreshed.energy === 'number' ? refreshed.energy : currentEnergy + energyGranted,
    streak,
    message: `First login of the day! Granted +${energyGranted} Energy points to ${refreshed.name}'s profile.`,
    state: buildSocialStatePayload(refreshed),
  });
});

// --- Daily Consecutive Check-In Rewards ---
app.post('/api/social/checkin', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const today = getUtcDateString(0);
  const yesterday = getUtcDateString(-1);
  const lastDate = active.last_checkin_date || '';

  if (lastDate === today) {
    res.status(409).json({error: "Today's daily reward has already been claimed!"});
    return;
  }

  const prevStreak = typeof active.checkin_streak === 'number' ? active.checkin_streak : 0;
  const nextStreak = lastDate === yesterday ? prevStreak + 1 : 1;
  const reward = DAILY_CHECKIN_REWARDS[(nextStreak - 1) % DAILY_CHECKIN_REWARDS.length];
  const nextExp = grantExp(active, reward.exp);
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE player_profiles
       SET orange_coins = orange_coins + ?,
           gold = gold + ?,
           blue_coins = blue_coins + ?,
           energy = energy + 20,
           activeness_daily = MIN(100, activeness_daily + 20),
           level = ?, exp = ?, exp_max = ?,
           checkin_streak = ?,
           last_checkin_date = ?,
           updated_at = ?
       WHERE profile_id = ?`
    ).run(
      reward.orangeCoins,
      reward.gold,
      reward.blueCoins,
      nextExp.level,
      nextExp.exp,
      nextExp.expMax,
      nextStreak,
      today,
      now,
      active.profile_id
    );

    if (reward.uniqueItemKey && reward.uniqueItemName && reward.uniqueItemCategory) {
      db.prepare(
        'INSERT OR IGNORE INTO owned_items (id, owner_profile_id, item_key, item_category, item_name, acquired_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `own_${crypto.randomBytes(5).toString('hex')}`,
        active.profile_id,
        reward.uniqueItemKey,
        reward.uniqueItemCategory,
        reward.uniqueItemName,
        now
      );
      if (reward.uniqueItemCategory === 'frame') {
        db.prepare('UPDATE player_profiles SET equipped_frame = ? WHERE profile_id = ?').run(
          reward.uniqueItemName,
          active.profile_id
        );
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Check-in failed.'});
    return;
  }

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    streak: nextStreak,
    reward,
    message: `Day ${reward.day} Claimed (Streak ${nextStreak}d): ${reward.rewardLabel}!`,
    state: buildSocialStatePayload(refreshed),
  });
});

// --- 3D Cozy Room Decoration Layout Persistence ---
app.post('/api/social/room/save', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const rawLighting = String(body.lighting || 'cozy');
  const lighting =
    rawLighting === 'daylight' || rawLighting === 'neon' ? rawLighting : 'cozy';

  const ownedRows = db
    .prepare('SELECT item_key FROM owned_items WHERE owner_profile_id = ?')
    .all(active.profile_id) as Array<{item_key: string}>;
  const ownedSet = new Set(ownedRows.map((r) => r.item_key));

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const validItems: Array<{
    instanceId: string;
    decorKey: string;
    x: number;
    z: number;
    rotationY: number;
    colorHex: string;
  }> = [];

  for (const raw of rawItems.slice(0, 24)) {
    if (!raw || typeof raw !== 'object') continue;
    const itemObj = raw as Record<string, unknown>;
    const decorKey = sanitizeText(itemObj.decorKey, 60);
    const catalogEntry = ROOM_DECOR_CATALOG.find((c) => c.key === decorKey);
    if (!catalogEntry) continue;
    if (!catalogEntry.starterUnlocked && catalogEntry.shopItemKey && !ownedSet.has(catalogEntry.shopItemKey)) {
      continue;
    }
    const x = Math.max(-3.6, Math.min(3.6, Number(itemObj.x) || 0));
    const z = Math.max(-3.6, Math.min(3.6, Number(itemObj.z) || 0));
    const rotationY = Number(itemObj.rotationY) || 0;
    const rawColor = sanitizeText(itemObj.colorHex, 16);
    const colorHex = /^#[0-9A-Fa-f]{6}$/.test(rawColor)
      ? rawColor
      : catalogEntry.defaultColor;
    const instanceId =
      sanitizeText(itemObj.instanceId, 48) ||
      `dec_${crypto.randomBytes(4).toString('hex')}`;

    validItems.push({instanceId, decorKey, x, z, rotationY, colorHex});
  }

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE player_profiles SET room_lighting = ?, room_layout_json = ?, updated_at = ? WHERE profile_id = ?'
  ).run(lighting, JSON.stringify(validItems), now, active.profile_id);

  const refreshed = resolveActiveSocialProfile(req);
  res.json({
    message: `Saved 3D room layout (${validItems.length} items · ${lighting} lighting).`,
    state: buildSocialStatePayload(refreshed),
  });
});

// =========================================================================
// Global Platform Master Control Persistence (Web Design, Logo, Wallpaper,
// Games, System Services & Admin User Profile/Activity Management)
// =========================================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS platform_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    branding_json TEXT NOT NULL,
    wallpaper_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS platform_games (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    icon_key TEXT NOT NULL,
    card_color TEXT NOT NULL,
    badge_text TEXT NOT NULL,
    players_online TEXT NOT NULL,
    coin_reward INTEGER NOT NULL,
    exp_reward INTEGER NOT NULL,
    description TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS platform_services (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    icon_key TEXT NOT NULL,
    route_view TEXT NOT NULL,
    badge_text TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );
`);

const DEFAULT_BRANDING_CONFIG = {
  platformName: 'RAINAKSH WORLD',
  tagline: 'RAINAKSH WORLD · 3D Social & Skill Hub',
  heroTitle: 'Play, Connect & Own Your 3D World Identity',
  heroSubtitle:
    'Create your symbol-free User ID, team up with friends using your personal invite code, and enter live voice rooms, typing academy, party games, and 3D spaces.',
  logoStyle: 'world_3d',
  customLogoUrl: '',
  primaryColor: '#2874F0',
  secondaryColor: '#38BDF8',
  accentColor: '#FFE500',
  allowUserWallpaperOverride: true,
};

const DEFAULT_PLATFORM_WALLPAPER = {
  preset: 'royal_aurora',
  motionStyle: 'aurora',
  accentHex: '#2874F0',
  speed: 1,
  density: 1,
  glow: 1,
  customImageUrl: '',
  imageDim: 0.55,
};

db.prepare(
  'INSERT OR IGNORE INTO platform_config (id, branding_json, wallpaper_json, updated_at) VALUES (1, ?, ?, ?)'
).run(
  JSON.stringify(DEFAULT_BRANDING_CONFIG),
  JSON.stringify(DEFAULT_PLATFORM_WALLPAPER),
  new Date().toISOString()
);

// Migrate default uncustomized branding to RAINAKSH WORLD with 3D world_3d emblem
try {
  const existingCfg = db
    .prepare('SELECT branding_json FROM platform_config WHERE id = 1 LIMIT 1')
    .get() as {branding_json: string} | undefined;
  if (existingCfg?.branding_json) {
    const parsedBrand = JSON.parse(existingCfg.branding_json) as Record<string, unknown>;
    const nextTagline =
      typeof parsedBrand.tagline === 'string' && /arena/i.test(parsedBrand.tagline)
        ? parsedBrand.tagline.replace(/arena/gi, 'World')
        : parsedBrand.tagline;
    const nextHeroTitle =
      typeof parsedBrand.heroTitle === 'string' && /arena/i.test(parsedBrand.heroTitle)
        ? parsedBrand.heroTitle.replace(/arena/gi, 'World')
        : parsedBrand.heroTitle;

    if (
      parsedBrand.platformName === 'QuestKart' ||
      parsedBrand.platformName === 'RAINAKSH GAMER' ||
      parsedBrand.platformName === 'RAINAKSH VERSE' ||
      parsedBrand.platformName === 'RAINAKSH NEXUS' ||
      nextTagline !== parsedBrand.tagline ||
      nextHeroTitle !== parsedBrand.heroTitle
    ) {
      const updatedPlatformName =
        parsedBrand.platformName === 'QuestKart' ||
        parsedBrand.platformName === 'RAINAKSH GAMER' ||
        parsedBrand.platformName === 'RAINAKSH VERSE' ||
        parsedBrand.platformName === 'RAINAKSH NEXUS'
          ? 'RAINAKSH WORLD'
          : parsedBrand.platformName;
      db.prepare('UPDATE platform_config SET branding_json = ?, updated_at = ? WHERE id = 1').run(
        JSON.stringify({
          ...parsedBrand,
          platformName: updatedPlatformName,
          tagline:
            updatedPlatformName === 'RAINAKSH WORLD'
              ? 'RAINAKSH WORLD · 3D Social & Skill Hub'
              : nextTagline,
          heroTitle: nextHeroTitle,
          logoStyle: 'world_3d',
        }),
        new Date().toISOString()
      );
    }
  }
  db.prepare(`UPDATE player_profiles SET badge = 'VIP STAR' WHERE badge = 'VIP ARENA'`).run();
} catch {
  // ignore migration fallback
}

const DEFAULT_GAME_STYLE_MAP: Record<string, {iconKey: string; cardColor: string; badgeText: string}> = {
  whos_the_spy: {iconKey: 'spy', cardColor: '#2874F0', badgeText: 'Top'},
  liars_party: {iconKey: 'cards', cardColor: '#8B3611', badgeText: 'Hot'},
  crazy_alpaca: {iconKey: 'alpaca', cardColor: '#64B81E', badgeText: 'Popular'},
  space_werewolf: {iconKey: 'werewolf', cardColor: '#41A0FF', badgeText: ''},
  bingo: {iconKey: 'bingo', cardColor: '#615FE6', badgeText: 'New'},
  mic_grab: {iconKey: 'mic', cardColor: '#EE5488', badgeText: 'Live'},
  pool: {iconKey: 'pool', cardColor: '#645149', badgeText: ''},
  spin: {iconKey: 'spin', cardColor: '#5239A6', badgeText: ''},
  duelo: {iconKey: 'duelo', cardColor: '#172337', badgeText: '1v1'},
  petrol_pump: {iconKey: 'car', cardColor: '#FB641B', badgeText: ''},
  paint_to_hide: {iconKey: 'sparkles', cardColor: '#10B981', badgeText: 'New'},
  tricksters_cafe: {iconKey: 'puzzle', cardColor: '#D97706', badgeText: ''},
  hide_and_seek: {iconKey: 'spy', cardColor: '#0EA5E9', badgeText: ''},
  oh_my_card: {iconKey: 'cards', cardColor: '#EC4899', badgeText: ''},
  ludo: {iconKey: 'gamepad', cardColor: '#2874F0', badgeText: ''},
  guess_my_drawing: {iconKey: 'sparkles', cardColor: '#8B5CF6', badgeText: ''},
  jackaroo: {iconKey: 'trophy', cardColor: '#059669', badgeText: ''},
  survival_challenge: {iconKey: 'swords', cardColor: '#E11D48', badgeText: ''},
};

const existingGamesCount = (
  db.prepare('SELECT COUNT(*) as cnt FROM platform_games').get() as {cnt: number}
).cnt;
if (existingGamesCount === 0) {
  const nowSeed = new Date().toISOString();
  const insertGameStmt = db.prepare(
    `INSERT OR IGNORE INTO platform_games (
      id, title, category, icon_key, card_color, badge_text, players_online,
      coin_reward, exp_reward, description, enabled, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  GAME_CATALOG.forEach((g, idx) => {
    const meta = DEFAULT_GAME_STYLE_MAP[g.id] || {
      iconKey: 'gamepad',
      cardColor: '#2874F0',
      badgeText: '',
    };
    insertGameStmt.run(
      g.id,
      g.title,
      g.category,
      meta.iconKey,
      meta.cardColor,
      meta.badgeText,
      g.playersOnline,
      g.coinReward,
      g.expReward,
      g.description,
      idx + 1,
      nowSeed
    );
  });
}

const existingServicesCount = (
  db.prepare('SELECT COUNT(*) as cnt FROM platform_services').get() as {cnt: number}
).cnt;
if (existingServicesCount === 0) {
  const nowSeed = new Date().toISOString();
  const defaultServices = [
    {
      id: 'srv_voice_rooms',
      name: 'Live Voice Rooms',
      description: 'Host interactive audio parties, Karaoke Mic Grab & BFF auctions.',
      iconKey: 'mic',
      routeView: 'voice',
      badgeText: 'Live',
      accentColor: '#2874F0',
    },
    {
      id: 'srv_studio_3d',
      name: '3D Cozy Avatar Studio',
      description: 'Customize 3D furniture layouts, lighting & duo avatar animations.',
      iconKey: 'box',
      routeView: 'studio3d',
      badgeText: '3D',
      accentColor: '#FB641B',
    },
    {
      id: 'srv_daily_tasks',
      name: 'Daily Check-In & Quests',
      description: 'Claim consecutive login streaks, activity chests & Room Decor drops.',
      iconKey: 'calendar',
      routeView: 'tasks',
      badgeText: 'Rewards',
      accentColor: '#10B981',
    },
    {
      id: 'srv_gift_shop',
      name: 'Gift Wall & Gold Shop',
      description: 'Send combo gifts, earn Charm & Stars, and unlock custom frames.',
      iconKey: 'gift',
      routeView: 'shop',
      badgeText: 'Shop',
      accentColor: '#FF9F00',
    },
    {
      id: 'srv_squad_chats',
      name: 'Squad & Friends Chat',
      description: 'Direct messaging, friend connections by fixed User ID & Moments feed.',
      iconKey: 'users',
      routeView: 'chats',
      badgeText: 'Social',
      accentColor: '#0EA5E9',
    },
    {
      id: 'srv_charm_ranking',
      name: 'Leaderboard & Ranking',
      description: 'Live Charm, Level & Family honor rankings across all players.',
      iconKey: 'trophy',
      routeView: 'ranking',
      badgeText: 'Top',
      accentColor: '#8B5CF6',
    },
    {
      id: 'srv_typing_club',
      name: 'TypingClub Academy & Skills',
      description: 'Touch typing lessons, 10-finger keyboard guide, speed games & WPM mastery.',
      iconKey: 'sparkles',
      routeView: 'typing',
      badgeText: 'Free',
      accentColor: '#0284C7',
    },
  ];
  const insertServiceStmt = db.prepare(
    `INSERT OR IGNORE INTO platform_services (
      id, name, description, icon_key, route_view, badge_text, accent_color,
      enabled, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  defaultServices.forEach((s, idx) => {
    insertServiceStmt.run(
      s.id,
      s.name,
      s.description,
      s.iconKey,
      s.routeView,
      s.badgeText,
      s.accentColor,
      idx + 1,
      nowSeed
    );
  });
}

// Ensure TypingClub service exists even for pre-seeded DBs
db.prepare(
  `INSERT OR IGNORE INTO platform_services (
    id, name, description, icon_key, route_view, badge_text, accent_color,
    enabled, sort_order, updated_at
  ) VALUES ('srv_typing_club', 'TypingClub Academy & Skills', 'Touch typing lessons, 10-finger keyboard guide, speed games & WPM mastery.', 'sparkles', 'typing', 'Free', '#0284C7', 1, 7, ?)`
).run(new Date().toISOString());

function sanitizeSafeImageOrUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 1500000
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && trimmed.length <= 500) {
      return trimmed;
    }
  } catch {
    // invalid URL
  }
  return '';
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function buildPlatformConfigPayload() {
  const cfgRow = db
    .prepare('SELECT branding_json, wallpaper_json, updated_at FROM platform_config WHERE id = 1 LIMIT 1')
    .get() as {branding_json: string; wallpaper_json: string; updated_at: string} | undefined;

  let branding = {...DEFAULT_BRANDING_CONFIG};
  let wallpaper = {...DEFAULT_PLATFORM_WALLPAPER};
  if (cfgRow) {
    try {
      branding = {...DEFAULT_BRANDING_CONFIG, ...(JSON.parse(cfgRow.branding_json) as Record<string, unknown>)};
    } catch {
      // keep default
    }
    try {
      wallpaper = {...DEFAULT_PLATFORM_WALLPAPER, ...(JSON.parse(cfgRow.wallpaper_json) as Record<string, unknown>)};
    } catch {
      // keep default
    }
  }

  const gameRows = db
    .prepare('SELECT * FROM platform_games ORDER BY sort_order ASC, title ASC')
    .all() as Array<{
    id: string;
    title: string;
    category: string;
    icon_key: string;
    card_color: string;
    badge_text: string;
    players_online: string;
    coin_reward: number;
    exp_reward: number;
    description: string;
    enabled: number;
    sort_order: number;
  }>;

  const serviceRows = db
    .prepare('SELECT * FROM platform_services ORDER BY sort_order ASC, name ASC')
    .all() as Array<{
    id: string;
    name: string;
    description: string;
    icon_key: string;
    route_view: string;
    badge_text: string;
    accent_color: string;
    enabled: number;
    sort_order: number;
  }>;

  return {
    branding,
    wallpaper,
    games: gameRows.map((g) => ({
      id: g.id,
      title: g.title,
      category:
        g.category === 'featured' || g.category === 'party' ? g.category : 'explore',
      iconKey: g.icon_key,
      cardColor: g.card_color,
      badgeText: g.badge_text,
      playersOnline: g.players_online,
      coinReward: g.coin_reward,
      expReward: g.exp_reward,
      description: g.description,
      enabled: Boolean(g.enabled),
      sortOrder: g.sort_order,
    })),
    services: serviceRows.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      iconKey: s.icon_key,
      routeView: s.route_view,
      badgeText: s.badge_text,
      accentColor: s.accent_color,
      enabled: Boolean(s.enabled),
      sortOrder: s.sort_order,
    })),
    updatedAt: cfgRow?.updated_at || new Date().toISOString(),
  };
}

app.get('/api/platform/config', (_req: Request, res: Response) => {
  res.json(buildPlatformConfigPayload());
});

app.put('/api/admin/control/branding', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const current = buildPlatformConfigPayload();

  const bIn = (body.branding && typeof body.branding === 'object' ? body.branding : {}) as Record<
    string,
    unknown
  >;
  const validLogoStyles = new Set([
    'world_3d',
    'royal_rx',
    'shield_bolt',
    'gamepad',
    'crown',
    'sparkles',
    'flame',
    'rocket',
  ]);
  const nextBranding = {
    platformName: sanitizeText(bIn.platformName, 40) || current.branding.platformName,
    tagline: sanitizeText(bIn.tagline, 90) || current.branding.tagline,
    heroTitle: sanitizeText(bIn.heroTitle, 110) || current.branding.heroTitle,
    heroSubtitle: sanitizeText(bIn.heroSubtitle, 280) || current.branding.heroSubtitle,
    logoStyle: validLogoStyles.has(String(bIn.logoStyle))
      ? String(bIn.logoStyle)
      : current.branding.logoStyle,
    customLogoUrl:
      bIn.customLogoUrl === ''
        ? ''
        : sanitizeSafeImageOrUrl(bIn.customLogoUrl) || current.branding.customLogoUrl,
    primaryColor: sanitizeHexColor(bIn.primaryColor, current.branding.primaryColor),
    secondaryColor: sanitizeHexColor(bIn.secondaryColor, current.branding.secondaryColor),
    accentColor: sanitizeHexColor(bIn.accentColor, current.branding.accentColor),
    allowUserWallpaperOverride:
      typeof bIn.allowUserWallpaperOverride === 'boolean'
        ? bIn.allowUserWallpaperOverride
        : current.branding.allowUserWallpaperOverride,
  };

  const wIn = (body.wallpaper && typeof body.wallpaper === 'object' ? body.wallpaper : {}) as Record<
    string,
    unknown
  >;
  const validPresets = new Set([
    'royal_aurora',
    'cyber_grid',
    'golden_arena',
    'emerald_nexus',
    'koi_pond',
    'neon_butterfly',
    'galaxy_nebula',
    'sakura_breeze',
    'liquid_fluid',
    'rainy_neon',
    'underwater_coral',
    'waterfall_zen',
  ]);
  const validMotions = new Set([
    'aurora',
    'starfield',
    'geometric',
    'ember',
    'matrix',
    'ripples',
    'butterflies',
    'nebula',
    'sakura',
    'fluid',
    'rain',
    'ocean',
    'fireflies',
  ]);
  const clamp = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === 'number' && !Number.isNaN(v) ? Math.max(min, Math.min(max, v)) : fb;

  const nextWallpaper = {
    preset: validPresets.has(String(wIn.preset)) ? String(wIn.preset) : current.wallpaper.preset,
    motionStyle: validMotions.has(String(wIn.motionStyle))
      ? String(wIn.motionStyle)
      : current.wallpaper.motionStyle,
    accentHex: sanitizeHexColor(wIn.accentHex, current.wallpaper.accentHex),
    speed: clamp(wIn.speed, 0.3, 2.0, current.wallpaper.speed),
    density: clamp(wIn.density, 0.3, 1.5, current.wallpaper.density),
    glow: clamp(wIn.glow, 0.2, 1.4, current.wallpaper.glow),
    customImageUrl:
      wIn.customImageUrl === ''
        ? ''
        : sanitizeSafeImageOrUrl(wIn.customImageUrl) || current.wallpaper.customImageUrl,
    imageDim: clamp(wIn.imageDim, 0.15, 0.85, current.wallpaper.imageDim),
  };

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE platform_config SET branding_json = ?, wallpaper_json = ?, updated_at = ? WHERE id = 1'
  ).run(JSON.stringify(nextBranding), JSON.stringify(nextWallpaper), now);

  res.json({
    message: 'Platform web design, branding & global live wallpaper updated across all devices.',
    config: buildPlatformConfigPayload(),
  });
});

app.post('/api/admin/control/games', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const title = sanitizeText(body.title, 48);
  if (title.length < 2) {
    res.status(400).json({error: 'Game title must be at least 2 characters.'});
    return;
  }
  const rawSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 28);
  const id = `${rawSlug || 'game'}_${crypto.randomBytes(3).toString('hex')}`;
  const category =
    body.category === 'featured' || body.category === 'party' ? body.category : 'explore';
  const iconKey = sanitizeText(body.iconKey, 24) || 'gamepad';
  const cardColor = sanitizeHexColor(body.cardColor, '#2874F0');
  const badgeText = sanitizeText(body.badgeText, 18);
  const playersOnline = sanitizeText(body.playersOnline, 32) || '1.0k playing';
  const coinReward = Math.max(5, Math.min(5000, Math.round(Number(body.coinReward) || 60)));
  const expReward = Math.max(5, Math.min(2000, Math.round(Number(body.expReward) || 40)));
  const description =
    sanitizeText(body.description, 220) || 'Custom party mini-game configured by Admin.';
  const enabled = body.enabled === false ? 0 : 1;
  const maxSort =
    (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM platform_games').get() as {
        m: number;
      }
    ).m || 0;

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO platform_games (
      id, title, category, icon_key, card_color, badge_text, players_online,
      coin_reward, exp_reward, description, enabled, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    title,
    category,
    iconKey,
    cardColor,
    badgeText,
    playersOnline,
    coinReward,
    expReward,
    description,
    enabled,
    maxSort + 1,
    now
  );

  res.status(201).json({
    message: `Added game "${title}".`,
    config: buildPlatformConfigPayload(),
  });
});

app.put('/api/admin/control/games/:id', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const id = sanitizeText(req.params.id, 60);
  const existing = db
    .prepare('SELECT * FROM platform_games WHERE id = ? LIMIT 1')
    .get(id) as
    | {
        id: string;
        title: string;
        category: string;
        icon_key: string;
        card_color: string;
        badge_text: string;
        players_online: string;
        coin_reward: number;
        exp_reward: number;
        description: string;
        enabled: number;
        sort_order: number;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({error: 'Game not found.'});
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const title = sanitizeText(body.title, 48) || existing.title;
  const category =
    body.category === 'featured' || body.category === 'party' || body.category === 'explore'
      ? body.category
      : existing.category;
  const iconKey = sanitizeText(body.iconKey, 24) || existing.icon_key;
  const cardColor = sanitizeHexColor(body.cardColor, existing.card_color);
  const badgeText =
    typeof body.badgeText === 'string' ? sanitizeText(body.badgeText, 18) : existing.badge_text;
  const playersOnline = sanitizeText(body.playersOnline, 32) || existing.players_online;
  const coinReward =
    body.coinReward !== undefined
      ? Math.max(0, Math.min(5000, Math.round(Number(body.coinReward) || 0)))
      : existing.coin_reward;
  const expReward =
    body.expReward !== undefined
      ? Math.max(0, Math.min(2000, Math.round(Number(body.expReward) || 0)))
      : existing.exp_reward;
  const description = sanitizeText(body.description, 220) || existing.description;
  const enabled = typeof body.enabled === 'boolean' ? (body.enabled ? 1 : 0) : existing.enabled;

  db.prepare(
    `UPDATE platform_games
     SET title = ?, category = ?, icon_key = ?, card_color = ?, badge_text = ?,
         players_online = ?, coin_reward = ?, exp_reward = ?, description = ?,
         enabled = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    title,
    category,
    iconKey,
    cardColor,
    badgeText,
    playersOnline,
    coinReward,
    expReward,
    description,
    enabled,
    new Date().toISOString(),
    id
  );

  res.json({
    message: `Updated game "${title}".`,
    config: buildPlatformConfigPayload(),
  });
});

app.delete('/api/admin/control/games/:id', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const id = sanitizeText(req.params.id, 60);
  const info = db.prepare('DELETE FROM platform_games WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({error: 'Game not found.'});
    return;
  }
  res.json({
    message: 'Game removed from platform.',
    config: buildPlatformConfigPayload(),
  });
});

app.post('/api/admin/control/services', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const name = sanitizeText(body.name, 48);
  if (name.length < 2) {
    res.status(400).json({error: 'Service name must be at least 2 characters.'});
    return;
  }
  const id = `srv_${crypto.randomBytes(4).toString('hex')}`;
  const description = sanitizeText(body.description, 180) || 'Platform system service.';
  const iconKey = sanitizeText(body.iconKey, 24) || 'sparkles';
  const validRoutes = new Set(['home', 'voice', 'chats', 'studio3d', 'shop', 'tasks', 'ranking', 'typing', 'status', 'info']);
  const routeView = validRoutes.has(String(body.routeView)) ? String(body.routeView) : 'home';
  const badgeText = sanitizeText(body.badgeText, 16) || 'Active';
  const accentColor = sanitizeHexColor(body.accentColor, '#2874F0');
  const enabled = body.enabled === false ? 0 : 1;
  const maxSort =
    (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM platform_services').get() as {
        m: number;
      }
    ).m || 0;

  db.prepare(
    `INSERT INTO platform_services (
      id, name, description, icon_key, route_view, badge_text, accent_color,
      enabled, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    name,
    description,
    iconKey,
    routeView,
    badgeText,
    accentColor,
    enabled,
    maxSort + 1,
    new Date().toISOString()
  );

  res.status(201).json({
    message: `Added system service "${name}".`,
    config: buildPlatformConfigPayload(),
  });
});

app.put('/api/admin/control/services/:id', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const id = sanitizeText(req.params.id, 60);
  const existing = db
    .prepare('SELECT * FROM platform_services WHERE id = ? LIMIT 1')
    .get(id) as
    | {
        id: string;
        name: string;
        description: string;
        icon_key: string;
        route_view: string;
        badge_text: string;
        accent_color: string;
        enabled: number;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({error: 'Service not found.'});
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const name = sanitizeText(body.name, 48) || existing.name;
  const description = sanitizeText(body.description, 180) || existing.description;
  const iconKey = sanitizeText(body.iconKey, 24) || existing.icon_key;
  const validRoutes = new Set(['home', 'voice', 'chats', 'studio3d', 'shop', 'tasks', 'ranking', 'typing', 'status', 'info']);
  const routeView = validRoutes.has(String(body.routeView))
    ? String(body.routeView)
    : existing.route_view;
  const badgeText =
    typeof body.badgeText === 'string' ? sanitizeText(body.badgeText, 16) : existing.badge_text;
  const accentColor = sanitizeHexColor(body.accentColor, existing.accent_color);
  const enabled = typeof body.enabled === 'boolean' ? (body.enabled ? 1 : 0) : existing.enabled;

  db.prepare(
    `UPDATE platform_services
     SET name = ?, description = ?, icon_key = ?, route_view = ?, badge_text = ?,
         accent_color = ?, enabled = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    name,
    description,
    iconKey,
    routeView,
    badgeText,
    accentColor,
    enabled,
    new Date().toISOString(),
    id
  );

  res.json({
    message: `Updated system service "${name}".`,
    config: buildPlatformConfigPayload(),
  });
});

app.delete('/api/admin/control/services/:id', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const id = sanitizeText(req.params.id, 60);
  const info = db.prepare('DELETE FROM platform_services WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({error: 'Service not found.'});
    return;
  }
  res.json({
    message: 'System service removed.',
    config: buildPlatformConfigPayload(),
  });
});

app.get('/api/admin/control/users/:uid/activity', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const uid = sanitizeText(req.params.uid, 128);
  const member = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as MemberRow | undefined;
  if (!member) {
    res.status(404).json({error: 'Member not found.'});
    return;
  }

  const profileRow = ensurePlayerProfileForMember(member);
  const claimedRows = db
    .prepare('SELECT task_key FROM claimed_tasks WHERE owner_profile_id = ?')
    .all(profileRow.profile_id) as Array<{task_key: string}>;
  const momentsRows = db
    .prepare('SELECT * FROM moments WHERE author_profile_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(profileRow.profile_id) as Array<{
    id: string;
    author_profile_id: string;
    author_name: string;
    tag: string;
    content: string;
    likes: number;
    created_at: string;
  }>;
  const giftRows = db
    .prepare(
      'SELECT * FROM gift_logs WHERE sender_profile_id = ? OR recipient_profile_id = ? ORDER BY created_at DESC LIMIT 20'
    )
    .all(profileRow.profile_id, profileRow.profile_id) as Array<{
    id: string;
    sender_profile_id: string;
    sender_name: string;
    recipient_profile_id: string;
    recipient_name?: string;
    gift_key: string;
    gift_name: string;
    quantity: number;
    total_gold: number;
    charm_gained: number;
    stars_gained: number;
    bonus_gold: number;
    combo_coins_returned?: number;
    combo_gold_returned?: number;
    custom_message?: string;
    is_private: number;
    created_at: string;
  }>;
  const ownedRows = db
    .prepare('SELECT * FROM owned_items WHERE owner_profile_id = ? ORDER BY acquired_at DESC')
    .all(profileRow.profile_id) as Array<{
    id: string;
    owner_profile_id: string;
    item_key: string;
    item_category: string;
    item_name: string;
    acquired_at: string;
  }>;
  const connCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM member_connections WHERE owner_uid = ?').get(uid) as {
      cnt: number;
    }
  ).cnt;
  const auditRows = db
    .prepare('SELECT * FROM audit_trail WHERE target_uid = ? ORDER BY created_at DESC LIMIT 30')
    .all(uid) as unknown as AuditRow[];

  res.json({
    member: toMemberDto(member),
    profile: toSocialProfileDto(profileRow),
    claimedTasks: claimedRows.map((c) => c.task_key),
    recentMoments: momentsRows.map((m) => ({
      id: m.id,
      authorProfileId: m.author_profile_id,
      authorName: m.author_name,
      tag: m.tag,
      content: m.content,
      likes: m.likes,
      createdAt: m.created_at,
    })),
    recentGifts: giftRows.map((g) => ({
      id: g.id,
      senderProfileId: g.sender_profile_id,
      senderName: g.sender_name,
      recipientProfileId: g.recipient_profile_id,
      recipientName: g.recipient_name || g.recipient_profile_id,
      giftKey: g.gift_key,
      giftName: g.gift_name,
      quantity: g.quantity,
      totalGold: g.total_gold,
      charmGained: g.charm_gained,
      starsGained: g.stars_gained,
      bonusGold: g.bonus_gold,
      comboCoinsReturned: Number(g.combo_coins_returned || 0),
      comboGoldReturned: Number(g.combo_gold_returned || 0),
      customMessage: g.custom_message || '',
      isPrivate: Boolean(g.is_private),
      createdAt: g.created_at,
    })),
    ownedItems: ownedRows.map((o) => ({
      id: o.id,
      ownerProfileId: o.owner_profile_id,
      itemKey: o.item_key,
      itemCategory: o.item_category,
      itemName: o.item_name,
      acquiredAt: o.acquired_at,
    })),
    connectionsCount: connCount,
    auditLogs: auditRows.map(toAuditDto),
  });
});

app.put('/api/admin/control/users/:uid/profile', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const uid = sanitizeText(req.params.uid, 128);
  const member = db
    .prepare('SELECT * FROM members WHERE uid = ? LIMIT 1')
    .get(uid) as MemberRow | undefined;
  if (!member) {
    res.status(404).json({error: 'Member not found.'});
    return;
  }

  const profileRow = ensurePlayerProfileForMember(member);
  const body = (req.body || {}) as Record<string, unknown>;

  const fullName = sanitizeText(body.fullName, 80) || member.full_name;
  const email = sanitizeText(body.email, 120).toLowerCase() || member.email;
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({error: 'Please enter a valid email address.'});
    return;
  }
  const conflictEmail = db
    .prepare('SELECT uid FROM members WHERE email = ? AND uid != ? LIMIT 1')
    .get(email, uid);
  if (conflictEmail) {
    res.status(409).json({error: 'Another member already uses that email address.'});
    return;
  }

  const phone = typeof body.phone === 'string' ? sanitizeText(body.phone, 20) : member.phone;
  const phoneNormRaw = normalizePhone(phone);
  const phoneNorm = phoneNormRaw.length >= 7 ? phoneNormRaw : member.phone_normalized;
  if (phoneNorm) {
    const conflictPhone = db
      .prepare('SELECT uid FROM members WHERE phone_normalized = ? AND uid != ? LIMIT 1')
      .get(phoneNorm, uid);
    if (conflictPhone) {
      res.status(409).json({error: 'Another member already uses that mobile number.'});
      return;
    }
  }

  const tier = VALID_TIERS.has(String(body.tier)) ? String(body.tier) : member.tier;
  const bio = typeof body.bio === 'string' ? sanitizeText(body.bio, 280) : member.bio;
  const validStatuses = new Set(['pending', 'approved', 'rejected', 'banned']);
  const status = validStatuses.has(String(body.status))
    ? (String(body.status) as MemberRow['status'])
    : member.status;
  const statusReason =
    typeof body.statusReason === 'string'
      ? sanitizeText(body.statusReason, 240)
      : member.status_reason;

  const displayName = sanitizeText(body.displayName, 40) || profileRow.name;
  const level = Math.max(1, Math.min(999, Math.round(Number(body.level) || profileRow.level)));
  const charm = Math.max(0, Math.min(99999999, Math.round(Number(body.charm ?? profileRow.charm))));
  const orangeCoins = Math.max(
    0,
    Math.min(99999999, Math.round(Number(body.orangeCoins ?? profileRow.orange_coins)))
  );
  const gold = Math.max(0, Math.min(99999999, Math.round(Number(body.gold ?? profileRow.gold))));
  const blueCoins = Math.max(
    0,
    Math.min(99999999, Math.round(Number(body.blueCoins ?? profileRow.blue_coins)))
  );
  const badge = typeof body.badge === 'string' ? sanitizeText(body.badge, 32) : profileRow.badge;
  const location =
    typeof body.location === 'string' ? sanitizeText(body.location, 60) : profileRow.location;
  const signature =
    typeof body.signature === 'string' ? sanitizeText(body.signature, 200) : profileRow.signature;
  const onlineStatus =
    typeof body.onlineStatus === 'string'
      ? sanitizeText(body.onlineStatus, 40)
      : profileRow.online_status;
  const checkinStreak = Math.max(
    0,
    Math.min(9999, Math.round(Number(body.checkinStreak ?? (profileRow.checkin_streak || 0))))
  );
  const avatarUrl =
    body.avatarUrl === ''
      ? ''
      : typeof body.avatarUrl === 'string'
        ? sanitizeSafeImageOrUrl(body.avatarUrl) || profileRow.avatar_url || ''
        : profileRow.avatar_url || '';

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE members
       SET full_name = ?, email = ?, phone = ?, phone_normalized = ?, tier = ?, bio = ?,
           status = ?, status_reason = ?, reviewed_by = 'Administrator', updated_at = ?
       WHERE uid = ?`
    ).run(fullName, email, phone, phoneNorm, tier, bio, status, statusReason, now, uid);

    db.prepare(
      `UPDATE player_profiles
       SET name = ?, level = ?, charm = ?, orange_coins = ?, gold = ?, blue_coins = ?,
           badge = ?, location = ?, signature = ?, online_status = ?, checkin_streak = ?,
           avatar_url = ?, updated_at = ?
       WHERE profile_id = ?`
    ).run(
      displayName,
      level,
      charm,
      orangeCoins,
      gold,
      blueCoins,
      badge,
      location,
      signature,
      onlineStatus,
      checkinStreak,
      avatarUrl,
      now,
      profileRow.profile_id
    );

    insertAuditLog(
      uid,
      member.custom_user_id,
      'admin_edit',
      `Admin Control edited profile/stats (Status: ${status}, Lv.${level}, Gold: ${gold}, Coins: ${orangeCoins}).`,
      'Administrator'
    );
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Profile update failed.'});
    return;
  }

  res.json({
    message: `Saved profile & stats for ${member.custom_user_id} (Fixed ID preserved).`,
  });
});

// =========================================================================
// Admin Super-Admin & Demo Profile Showcase Editor (Picture, Name & Stats)
// =========================================================================

app.get('/api/admin/control/profiles', requireControlAuth, (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT * FROM player_profiles
       ORDER BY CASE WHEN profile_id = 'prof_superadmin' THEN 0 WHEN member_uid IS NULL THEN 1 ELSE 2 END, charm DESC`
    )
    .all() as unknown as SocialProfileRow[];
  res.json({profiles: rows.map((row) => toSocialProfileDto(row, true))});
});

app.post('/api/admin/control/profiles', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const name = sanitizeText(body.name, 40);
  if (name.length < 2) {
    res.status(400).json({error: 'Profile display name must be at least 2 characters.'});
    return;
  }
  const profileId = `prof_demo_${crypto.randomBytes(4).toString('hex')}`;
  const numericId = String(10000000 + crypto.randomInt(100000, 89999999));
  const gender = sanitizeText(body.gender, 20) || 'Player';
  const badge = sanitizeText(body.badge, 32) || 'RAINAKSH STAR';
  const location = sanitizeText(body.location, 60) || 'India';
  const signature = sanitizeText(body.signature, 200) || 'Welcome to RAINAKSH WORLD!';
  const onlineStatus = sanitizeText(body.onlineStatus, 40) || 'In Voice Room';
  const avatarUrl = sanitizeSafeImageOrUrl(body.avatarUrl);
  const level = Math.max(1, Math.min(999, Math.round(Number(body.level) || 25)));
  const charm = Math.max(0, Math.min(99999999, Math.round(Number(body.charm) || 3500)));
  const orangeCoins = Math.max(0, Math.min(99999999, Math.round(Number(body.orangeCoins) || 1200)));
  const gold = Math.max(0, Math.min(99999999, Math.round(Number(body.gold) || 8500)));
  const blueCoins = Math.max(0, Math.min(99999999, Math.round(Number(body.blueCoins) || 300)));
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO player_profiles (
      profile_id, member_uid, name, numeric_id, gender, level, exp, exp_max,
      charm, next_charm_target, badge, location, signature, avatar_url,
      orange_coins, blue_coins, gold, activeness_daily, family_activeness,
      family_fund, family_name, family_id, moments_count, gifts_count, stars_count,
      online_status, equipped_frame, equipped_bubble, equipped_bg,
      relations_json, guard_json, updated_at
    ) VALUES (?, NULL, ?, ?, ?, ?, 320, 600, ?, 12000, ?, ?, ?, ?, ?, ?, ?, 75, 80, 69300, 'RAINAKSH OFFICIAL', '10001', 4, 18, 28, ?, 'Rainbow Unicorn Frame', 'Chick Chat Bubble', 'Shining Stage Room BG', '["Besties"]', '[]', ?)`
  ).run(
    profileId,
    name,
    numericId,
    gender,
    level,
    charm,
    badge,
    location,
    signature,
    avatarUrl,
    orangeCoins,
    blueCoins,
    gold,
    onlineStatus,
    now
  );

  const created = db
    .prepare('SELECT * FROM player_profiles WHERE profile_id = ? LIMIT 1')
    .get(profileId) as unknown as SocialProfileRow;
  res.status(201).json({
    message: `Created profile showcase "${name}".`,
    profile: toSocialProfileDto(created),
  });
});

app.put('/api/admin/control/profiles/:profileId', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const profileId = sanitizeText(req.params.profileId, 128);
  const existing = db
    .prepare('SELECT * FROM player_profiles WHERE profile_id = ? LIMIT 1')
    .get(profileId) as unknown as SocialProfileRow | undefined;
  if (!existing) {
    res.status(404).json({error: 'Profile not found.'});
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const name = sanitizeText(body.name, 40) || existing.name;
  const gender = sanitizeText(body.gender, 20) || existing.gender;
  const badge = typeof body.badge === 'string' ? sanitizeText(body.badge, 32) : existing.badge;
  const location = typeof body.location === 'string' ? sanitizeText(body.location, 60) : existing.location;
  const signature = typeof body.signature === 'string' ? sanitizeText(body.signature, 200) : existing.signature;
  const onlineStatus =
    typeof body.onlineStatus === 'string' ? sanitizeText(body.onlineStatus, 40) : existing.online_status;
  const avatarUrl =
    body.avatarUrl === ''
      ? ''
      : typeof body.avatarUrl === 'string'
        ? sanitizeSafeImageOrUrl(body.avatarUrl) || existing.avatar_url || ''
        : existing.avatar_url || '';
  const level = Math.max(1, Math.min(999, Math.round(Number(body.level ?? existing.level))));
  const charm = Math.max(0, Math.min(99999999, Math.round(Number(body.charm ?? existing.charm))));
  const orangeCoins = Math.max(0, Math.min(99999999, Math.round(Number(body.orangeCoins ?? existing.orange_coins))));
  const gold = Math.max(0, Math.min(99999999, Math.round(Number(body.gold ?? existing.gold))));
  const blueCoins = Math.max(0, Math.min(99999999, Math.round(Number(body.blueCoins ?? existing.blue_coins))));
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE player_profiles
     SET name = ?, gender = ?, badge = ?, location = ?, signature = ?, online_status = ?,
         avatar_url = ?, level = ?, charm = ?, orange_coins = ?, gold = ?, blue_coins = ?, updated_at = ?
     WHERE profile_id = ?`
  ).run(
    name,
    gender,
    badge,
    location,
    signature,
    onlineStatus,
    avatarUrl,
    level,
    charm,
    orangeCoins,
    gold,
    blueCoins,
    now,
    profileId
  );

  const updated = db
    .prepare('SELECT * FROM player_profiles WHERE profile_id = ? LIMIT 1')
    .get(profileId) as unknown as SocialProfileRow;
  res.json({
    message: `Updated "${name}" profile picture & details.`,
    profile: toSocialProfileDto(updated),
  });
});

// =========================================================================
// Song Playlist (Add URL, Upload Audio & Online Listing)
// =========================================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS songs_playlist (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    source_type TEXT NOT NULL,
    audio_url TEXT NOT NULL,
    cover_color TEXT NOT NULL,
    duration_label TEXT NOT NULL,
    added_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS home_promo_slides (
    slot_index INTEGER PRIMARY KEY CHECK (slot_index BETWEEN 1 AND 7),
    image_url TEXT NOT NULL,
    width INTEGER NOT NULL DEFAULT 800,
    height INTEGER NOT NULL DEFAULT 600,
    caption TEXT NOT NULL DEFAULT '',
    cta_label TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS platform_legal_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    config_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    sender_name TEXT NOT NULL,
    sender_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function sanitizeAudioSource(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    /^data:audio\/(mpeg|mp3|wav|ogg|webm|mp4|aac|x-m4a);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 6500000
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && trimmed.length <= 800) {
      return trimmed;
    }
  } catch {
    // invalid url
  }
  return '';
}

const existingSongsCount = (
  db.prepare('SELECT COUNT(*) as cnt FROM songs_playlist').get() as {cnt: number}
).cnt;
if (existingSongsCount === 0) {
  const nowSeed = new Date().toISOString();
  const insertSong = db.prepare(
    `INSERT OR IGNORE INTO songs_playlist (
      id, title, artist, source_type, audio_url, cover_color, duration_label, added_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertSong.run(
    'song_rainaksh_theme',
    'Rainaksh Neon Pulse',
    'Rainaksh Studio',
    'catalog',
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    '#2874F0',
    '06:12',
    'Super Admin',
    nowSeed
  );
  insertSong.run(
    'song_cozy_lounge',
    'Midnight Cozy Horizon',
    'SHADOW-UNIT Mix',
    'catalog',
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    '#FB641B',
    '07:05',
    'Heart❤️',
    nowSeed
  );
  insertSong.run(
    'song_arena_beat',
    'Orbital Arcade Drift',
    'World DJ',
    'catalog',
    'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    '#10B981',
    '05:44',
    '✧D e v✧',
    nowSeed
  );
}
try {
  db.prepare(`UPDATE songs_playlist SET artist = 'World DJ' WHERE artist = 'Arena DJ'`).run();
} catch {
  // ignore
}

app.get('/api/music/playlist', (_req: Request, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM songs_playlist ORDER BY created_at DESC LIMIT 100')
    .all() as Array<{
    id: string;
    title: string;
    artist: string;
    source_type: string;
    audio_url: string;
    cover_color: string;
    duration_label: string;
    added_by: string;
    created_at: string;
  }>;
  res.json({
    tracks: rows.map((r) => ({
      id: r.id,
      title: r.title,
      artist: r.artist,
      sourceType: r.source_type === 'upload' || r.source_type === 'url' ? r.source_type : 'catalog',
      audioUrl: r.audio_url,
      coverColor: r.cover_color,
      durationLabel: r.duration_label,
      addedBy: r.added_by,
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/music/playlist', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const title = sanitizeText(body.title, 64);
  const artist = sanitizeText(body.artist, 48) || active.name;
  const sourceType = body.sourceType === 'upload' ? 'upload' : 'url';
  const audioUrl = sanitizeAudioSource(body.audioUrl);
  const coverColor = sanitizeHexColor(body.coverColor, '#2874F0');
  const durationLabel = sanitizeText(body.durationLabel, 12) || 'Live Track';

  if (title.length < 2) {
    res.status(400).json({error: 'Song title must be at least 2 characters.'});
    return;
  }
  if (!audioUrl) {
    res.status(400).json({
      error: 'Please provide a valid HTTPS/HTTP audio URL or upload an MP3/WAV/OGG/M4A file under 4.5MB.',
    });
    return;
  }

  const id = `song_${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO songs_playlist (
      id, title, artist, source_type, audio_url, cover_color, duration_label, added_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, title, artist, sourceType, audioUrl, coverColor, durationLabel, active.name, now);

  res.status(201).json({
    message: `Added "${title}" to Online Playlist.`,
    track: {
      id,
      title,
      artist,
      sourceType,
      audioUrl,
      coverColor,
      durationLabel,
      addedBy: active.name,
      createdAt: now,
    },
  });
});

app.delete('/api/music/playlist/:id', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const id = sanitizeText(req.params.id, 80);
  const info = db.prepare('DELETE FROM songs_playlist WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({error: 'Song not found.'});
    return;
  }
  res.json({message: 'Track removed from online playlist.'});
});

// =========================================================================
// Home 7-Photo Adaptive Popup Slider (Shows ONLY on Home if photos uploaded)
// =========================================================================

app.get('/api/platform/promo-slides', (_req: Request, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM home_promo_slides ORDER BY slot_index ASC')
    .all() as Array<{
    slot_index: number;
    image_url: string;
    width: number;
    height: number;
    caption: string;
    cta_label: string;
    enabled: number;
    updated_at: string;
  }>;
  res.json({
    slides: rows
      .filter((r) => Boolean(r.image_url))
      .map((r) => ({
        slotIndex: r.slot_index,
        imageUrl: r.image_url,
        width: r.width,
        height: r.height,
        caption: r.caption,
        ctaLabel: r.cta_label,
        enabled: Boolean(r.enabled),
        updatedAt: r.updated_at,
      })),
  });
});

app.put('/api/admin/control/promo-slides', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const rawSlides = Array.isArray(body.slides) ? body.slides : [];
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM home_promo_slides').run();
    const insertStmt = db.prepare(
      `INSERT INTO home_promo_slides (
        slot_index, image_url, width, height, caption, cta_label, enabled, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let savedCount = 0;
    for (const raw of rawSlides.slice(0, 7)) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const slotIndex = Math.max(1, Math.min(7, Math.round(Number(item.slotIndex) || savedCount + 1)));
      const imageUrl = sanitizeSafeImageOrUrl(item.imageUrl);
      if (!imageUrl) continue;
      const width = Math.max(180, Math.min(4096, Math.round(Number(item.width) || 800)));
      const height = Math.max(180, Math.min(4096, Math.round(Number(item.height) || 600)));
      const caption = sanitizeText(item.caption, 140);
      const ctaLabel = sanitizeText(item.ctaLabel, 32);
      const enabled = item.enabled === false ? 0 : 1;
      insertStmt.run(slotIndex, imageUrl, width, height, caption, ctaLabel, enabled, now);
      savedCount += 1;
    }
    db.exec('COMMIT');

    const rows = db
      .prepare('SELECT * FROM home_promo_slides ORDER BY slot_index ASC')
      .all() as Array<{
      slot_index: number;
      image_url: string;
      width: number;
      height: number;
      caption: string;
      cta_label: string;
      enabled: number;
      updated_at: string;
    }>;
    res.json({
      message:
        savedCount === 0
          ? 'Cleared all Home slider photos. No popup will appear on Home.'
          : `Saved ${savedCount} Home popup slider photo(s) with adaptive dimensions.`,
      slides: rows.map((r) => ({
        slotIndex: r.slot_index,
        imageUrl: r.image_url,
        width: r.width,
        height: r.height,
        caption: r.caption,
        ctaLabel: r.cta_label,
        enabled: Boolean(r.enabled),
        updatedAt: r.updated_at,
      })),
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Failed to save promo slides.'});
  }
});

// =========================================================================
// Platform Legal, About Us, Products/Services, Contact (Telegram), FAQ,
// Privacy Policy (AdSense & Data), Terms & Disclaimer
// =========================================================================

const DEFAULT_LEGAL_CONFIG = {
  aboutTitle: 'About RAINAKSH WORLD',
  aboutStory:
    'RAINAKSH WORLD is an interactive 3D social world, live voice room, touch-typing academy, and mini-game community crafted in India. Every member holds a permanent symbol-free User ID synced safely across devices.',
  aboutMission:
    'We empower creators, friends, and learners with transparent profiles, safe moderation, skill-building tools, and joyful social experiences on mobile and desktop alike.',
  aboutTeamNote:
    'Founded & operated by the Rainaksh Digital Studio team with 24/7 cloud form registration tracking and community safety verification.',
  aboutImages: [
    '/images/hero-world-hub.jpg',
    '/images/hero-vip-rewards.jpg',
    '/images/hero-studio-sync.jpg',
  ],
  productsTitle: 'Products, Membership Plans & Digital Services',
  products: [
    {
      name: 'Standard World Membership',
      badge: 'FREE',
      priceLabel: '₹0 / Forever',
      summary: 'Permanent User ID, 3D Cozy Studio, Daily Check-In rewards, Voice Rooms, and TypingClub Academy access.',
    },
    {
      name: 'Creator & VIP Wallet Passes',
      badge: 'VIP',
      priceLabel: 'From ₹49 (Gold Packs)',
      summary: 'Gold packs, Relationship Rings (Silver Promise to Eternal Sovereign), BFF Tokens, custom room backgrounds & priority gifting.',
    },
    {
      name: '4K HD 3D Studio & Workspace Tools',
      badge: 'PRO',
      priceLabel: 'Included for Members',
      summary: '4K crisp Two-Player Kiss/Hug/Combat 3D animations, full joint control, online Music Playlist & Google Workspace sync.',
    },
  ],
  contactEmail: 'qfxppp@gmail.com',
  contactTelegramUser: '@rainakshworld',
  contactTelegramUrl: 'https://t.me/rainakshworld',
  contactOfficeAddress: 'Rainaksh Digital Hub, Sector 62 Tech Corridor, Noida, UP 201309, India',
  contactHours: 'Mon – Sat · 10:00 AM – 8:00 PM IST',
  faqItems: [
    {
      question: 'How does registration approval work?',
      answer:
        'Just like a live Google Form response, every registration notifies the administrator instantly and stays permanently recorded across devices. Once reviewed, your status updates automatically.',
    },
    {
      question: 'Will my account or gifts ever be deleted?',
      answer:
        'No. Registered, approved, and even rejected applicant records remain archived cleanly in separate normalized tables and cloud storage so no user history is ever lost.',
    },
    {
      question: 'How do Gift Combos return Coins?',
      answer:
        'Sending 5x, 10x, or 30x gift combos triggers automatic Orange Coin (and Gold) cashback directly back into your wallet along with your custom gift note.',
    },
    {
      question: 'Why was my account marked rejected and how do I see the reason?',
      answer:
        'When an admin rejects an application, the exact audit reason is displayed immediately in a dedicated popup whenever you log in or check your member status.',
    },
  ],
  privacyPolicySummary:
    'We collect only the registration details you voluntarily provide — such as your Full Name, Username, unique User ID, Email Address, optional Mobile Number, and browser cookies/session storage needed to keep you signed in securely and sync forms across devices. We never sell personal credentials.',
  privacyAdsenseDisclosure:
    'Third-party vendors, including Google (Google AdSense), may use cookies (such as the DoubleClick DART cookie) to serve relevant advertisements based on a user’s prior visits to RAINAKSH WORLD or other websites. Users may opt out of personalized advertising by visiting Google Ads Settings.',
  termsOfServiceSummary:
    'Members must register genuine details using symbol-free User IDs, treat Voice Rooms and 3D spaces respectfully, avoid harassment or automated abuse, and comply with moderation decisions. Virtual Coins, Gold, Rings, and Tokens are platform entertainment items.',
  disclaimerText:
    'RAINAKSH WORLD provides entertainment games, virtual gifts, 3D avatar poses, and typing education on an "as-is" basis. All in-app virtual currencies (Orange Coins, Blue Coins, Gold, Rings) have no cash redemption value.',
  updatedAt: new Date().toISOString(),
};

function normalizePublicAssetImageUrl(url: string): string {
  const trimmed = String(url || '').trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes('hero_rainaksh_arena_1795788443058.jpg')) {
    return '/images/hero-world-hub.jpg';
  }
  if (trimmed.includes('card_3d_studio_1795788443701.jpg')) {
    return '/images/card-3d-studio.jpg';
  }
  if (trimmed.includes('card_typing_academy_1795788444238.jpg')) {
    return '/images/card-typing-academy.jpg';
  }
  if (trimmed.includes('hero_world_hub_')) {
    return '/images/hero-world-hub.jpg';
  }
  if (trimmed.includes('hero_vip_rewards_')) {
    return '/images/hero-vip-rewards.jpg';
  }
  if (trimmed.includes('hero_studio_sync_')) {
    return '/images/hero-studio-sync.jpg';
  }
  return trimmed;
}

db.prepare('INSERT OR IGNORE INTO platform_legal_config (id, config_json, updated_at) VALUES (1, ?, ?)').run(
  JSON.stringify(DEFAULT_LEGAL_CONFIG),
  new Date().toISOString()
);
try {
  const existingLegal = db
    .prepare('SELECT config_json FROM platform_legal_config WHERE id = 1 LIMIT 1')
    .get() as {config_json: string} | undefined;
  if (
    existingLegal?.config_json &&
    (/arena/i.test(existingLegal.config_json) ||
      existingLegal.config_json.includes('/src/assets/images/'))
  ) {
    const cleaned = existingLegal.config_json
      .replace(/3D social arena/gi, '3D social world')
      .replace(/Standard Arena Membership/gi, 'Standard World Membership')
      .replace(/\/src\/assets\/images\/hero_rainaksh_arena_1795788443058\.jpg/g, '/images/hero-world-hub.jpg')
      .replace(/\/src\/assets\/images\/card_3d_studio_1795788443701\.jpg/g, '/images/card-3d-studio.jpg')
      .replace(/\/src\/assets\/images\/card_typing_academy_1795788444238\.jpg/g, '/images/card-typing-academy.jpg');
    db.prepare('UPDATE platform_legal_config SET config_json = ?, updated_at = ? WHERE id = 1').run(
      cleaned,
      new Date().toISOString()
    );
  }
} catch {
  // ignore
}

function buildLegalConfigPayload() {
  const row = db
    .prepare('SELECT config_json, updated_at FROM platform_legal_config WHERE id = 1 LIMIT 1')
    .get() as {config_json: string; updated_at: string} | undefined;
  if (!row) return DEFAULT_LEGAL_CONFIG;
  try {
    const parsed = JSON.parse(row.config_json) as Record<string, unknown>;
    const rawImages = Array.isArray(parsed.aboutImages)
      ? parsed.aboutImages.map((img) => normalizePublicAssetImageUrl(String(img || ''))).filter(Boolean)
      : DEFAULT_LEGAL_CONFIG.aboutImages;
    return {
      ...DEFAULT_LEGAL_CONFIG,
      ...parsed,
      aboutImages: rawImages.length > 0 ? rawImages : DEFAULT_LEGAL_CONFIG.aboutImages,
      updatedAt: row.updated_at,
    };
  } catch {
    return DEFAULT_LEGAL_CONFIG;
  }
}

app.get('/api/platform/legal-info', (_req: Request, res: Response) => {
  res.json(buildLegalConfigPayload());
});

app.put('/api/admin/control/legal-info', requireControlAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const current = buildLegalConfigPayload();
  const nextConfig = {
    aboutTitle: sanitizeText(body.aboutTitle, 100) || current.aboutTitle,
    aboutStory: sanitizeText(body.aboutStory, 800) || current.aboutStory,
    aboutMission: sanitizeText(body.aboutMission, 500) || current.aboutMission,
    aboutTeamNote: sanitizeText(body.aboutTeamNote, 400) || current.aboutTeamNote,
    aboutImages: Array.isArray(body.aboutImages)
      ? body.aboutImages
          .slice(0, 4)
          .map((img) =>
            typeof img === 'string' && (img.startsWith('/src/') || img.startsWith('/images/'))
              ? normalizePublicAssetImageUrl(img)
              : sanitizeSafeImageOrUrl(img)
          )
          .filter(Boolean)
      : current.aboutImages,
    productsTitle: sanitizeText(body.productsTitle, 100) || current.productsTitle,
    products: Array.isArray(body.products)
      ? body.products.slice(0, 8).map((p: unknown) => {
          const obj = (p || {}) as Record<string, unknown>;
          return {
            name: sanitizeText(obj.name, 80) || 'Platform Plan',
            badge: sanitizeText(obj.badge, 16) || 'PLAN',
            priceLabel: sanitizeText(obj.priceLabel, 40) || 'Included',
            summary: sanitizeText(obj.summary, 280) || '',
          };
        })
      : current.products,
    contactEmail: sanitizeText(body.contactEmail, 120) || current.contactEmail,
    contactTelegramUser: sanitizeText(body.contactTelegramUser, 64) || current.contactTelegramUser,
    contactTelegramUrl: (() => {
      const raw = sanitizeText(body.contactTelegramUrl, 200);
      return raw.startsWith('https://') ? raw : current.contactTelegramUrl;
    })(),
    contactOfficeAddress: sanitizeText(body.contactOfficeAddress, 240) || current.contactOfficeAddress,
    contactHours: sanitizeText(body.contactHours, 80) || current.contactHours,
    faqItems: Array.isArray(body.faqItems)
      ? body.faqItems.slice(0, 12).map((f: unknown) => {
          const obj = (f || {}) as Record<string, unknown>;
          return {
            question: sanitizeText(obj.question, 160) || '',
            answer: sanitizeText(obj.answer, 400) || '',
          };
        }).filter((f) => f.question && f.answer)
      : current.faqItems,
    privacyPolicySummary: sanitizeText(body.privacyPolicySummary, 1000) || current.privacyPolicySummary,
    privacyAdsenseDisclosure: sanitizeText(body.privacyAdsenseDisclosure, 1000) || current.privacyAdsenseDisclosure,
    termsOfServiceSummary: sanitizeText(body.termsOfServiceSummary, 1000) || current.termsOfServiceSummary,
    disclaimerText: sanitizeText(body.disclaimerText, 800) || current.disclaimerText,
    updatedAt: new Date().toISOString(),
  };

  db.prepare('UPDATE platform_legal_config SET config_json = ?, updated_at = ? WHERE id = 1').run(
    JSON.stringify(nextConfig),
    nextConfig.updatedAt
  );
  res.json({
    message: 'Updated About Us, Contact, Telegram, FAQ & Privacy/AdSense policies.',
    legal: buildLegalConfigPayload(),
  });
});

app.post('/api/support/contact', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const senderName = sanitizeText(body.senderName, 80);
  const senderEmail = sanitizeText(body.senderEmail, 120).toLowerCase();
  const subject = sanitizeText(body.subject, 120) || 'General Inquiry';
  const message = sanitizeText(body.message, 1000);

  if (senderName.length < 2) {
    res.status(400).json({error: 'Please enter your name (min 2 characters).'});
    return;
  }
  if (!EMAIL_REGEX.test(senderEmail)) {
    res.status(400).json({error: 'Please provide a valid email address.'});
    return;
  }
  if (message.length < 5) {
    res.status(400).json({error: 'Please write a brief message.'});
    return;
  }

  const id = `cmsg_${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO contact_messages (id, sender_name, sender_email, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, senderName, senderEmail, subject, message, now);

  res.status(201).json({
    message: 'Message received! Our Admin team has logged your inquiry.',
    entry: {id, senderName, senderEmail, subject, message, createdAt: now},
  });
});

app.get('/api/admin/contact-messages', requireAuth('admin'), (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100')
    .all() as Array<{
    id: string;
    sender_name: string;
    sender_email: string;
    subject: string;
    message: string;
    created_at: string;
  }>;
  res.json({
    messages: rows.map((r) => ({
      id: r.id,
      senderName: r.sender_name,
      senderEmail: r.sender_email,
      subject: r.subject,
      message: r.message,
      createdAt: r.created_at,
    })),
  });
});

// =========================================================================
// TypingClub Touch-Typing & Skill Mastery System Endpoints
// =========================================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS typing_lesson_progress (
    owner_profile_id TEXT NOT NULL,
    lesson_id TEXT NOT NULL,
    best_wpm INTEGER NOT NULL DEFAULT 0,
    best_accuracy INTEGER NOT NULL DEFAULT 0,
    stars INTEGER NOT NULL DEFAULT 0,
    best_score INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_played_at TEXT NOT NULL,
    PRIMARY KEY(owner_profile_id, lesson_id)
  );

  CREATE TABLE IF NOT EXISTS typing_profile_stats (
    owner_profile_id TEXT PRIMARY KEY,
    total_sessions INTEGER NOT NULL DEFAULT 0,
    total_seconds INTEGER NOT NULL DEFAULT 0,
    weak_keys_json TEXT NOT NULL DEFAULT '{}',
    finger_stats_json TEXT NOT NULL DEFAULT '{}',
    history_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS typing_custom_drills (
    id TEXT PRIMARY KEY,
    owner_profile_id TEXT NOT NULL,
    title TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

const DEFAULT_FINGER_STATS = {
  L_PINKY: {hits: 0, misses: 0},
  L_RING: {hits: 0, misses: 0},
  L_MIDDLE: {hits: 0, misses: 0},
  L_INDEX: {hits: 0, misses: 0},
  THUMB: {hits: 0, misses: 0},
  R_INDEX: {hits: 0, misses: 0},
  R_MIDDLE: {hits: 0, misses: 0},
  R_RING: {hits: 0, misses: 0},
  R_PINKY: {hits: 0, misses: 0},
};

function buildTypingStatePayload(active: SocialProfileRow) {
  const lessonRows = db
    .prepare(
      'SELECT * FROM typing_lesson_progress WHERE owner_profile_id = ? ORDER BY last_played_at DESC'
    )
    .all(active.profile_id) as Array<{
    lesson_id: string;
    best_wpm: number;
    best_accuracy: number;
    stars: number;
    best_score: number;
    attempts: number;
    last_played_at: string;
  }>;

  const statRow = db
    .prepare('SELECT * FROM typing_profile_stats WHERE owner_profile_id = ? LIMIT 1')
    .get(active.profile_id) as
    | {
        total_sessions: number;
        total_seconds: number;
        weak_keys_json: string;
        finger_stats_json: string;
        history_json: string;
      }
    | undefined;

  let weakKeys: Record<string, number> = {};
  let fingerStats = JSON.parse(JSON.stringify(DEFAULT_FINGER_STATS)) as typeof DEFAULT_FINGER_STATS;
  let recentHistory: Array<{label: string; wpm: number; accuracy: number; stars: number}> = [];

  if (statRow) {
    try {
      weakKeys = JSON.parse(statRow.weak_keys_json || '{}') as Record<string, number>;
    } catch {
      weakKeys = {};
    }
    try {
      fingerStats = {
        ...DEFAULT_FINGER_STATS,
        ...(JSON.parse(statRow.finger_stats_json || '{}') as Partial<typeof DEFAULT_FINGER_STATS>),
      };
    } catch {
      fingerStats = JSON.parse(JSON.stringify(DEFAULT_FINGER_STATS)) as typeof DEFAULT_FINGER_STATS;
    }
    try {
      recentHistory = JSON.parse(statRow.history_json || '[]') as typeof recentHistory;
    } catch {
      recentHistory = [];
    }
  }

  const totalStars = lessonRows.reduce((acc, r) => acc + r.stars, 0);
  const avgWpm =
    lessonRows.length > 0
      ? Math.round(lessonRows.reduce((acc, r) => acc + r.best_wpm, 0) / lessonRows.length)
      : 0;
  const bestWpm = lessonRows.reduce((acc, r) => Math.max(acc, r.best_wpm), 0);
  const avgAccuracy =
    lessonRows.length > 0
      ? Math.round(lessonRows.reduce((acc, r) => acc + r.best_accuracy, 0) / lessonRows.length)
      : 100;

  const customDrills = db
    .prepare('SELECT id, title, text, created_at FROM typing_custom_drills WHERE owner_profile_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(active.profile_id) as Array<{
    id: string;
    title: string;
    text: string;
    created_at: string;
  }>;

  const leaderRows = db
    .prepare(
      `SELECT p.profile_id, p.name,
              COALESCE(SUM(t.stars), 0) AS total_stars,
              COALESCE(ROUND(AVG(t.best_wpm)), 0) AS avg_wpm,
              COALESCE(ROUND(AVG(t.best_accuracy)), 100) AS accuracy_avg
       FROM player_profiles p
       LEFT JOIN typing_lesson_progress t ON p.profile_id = t.owner_profile_id
       WHERE p.profile_id != 'prof_guest' OR p.profile_id = ?
       GROUP BY p.profile_id
       ORDER BY total_stars DESC, avg_wpm DESC
       LIMIT 10`
    )
    .all(active.profile_id) as Array<{
    profile_id: string;
    name: string;
    total_stars: number;
    avg_wpm: number;
    accuracy_avg: number;
  }>;

  return {
    lessons: lessonRows.map((r) => ({
      lessonId: r.lesson_id,
      bestWpm: r.best_wpm,
      bestAccuracy: r.best_accuracy,
      stars: r.stars,
      bestScore: r.best_score,
      attempts: r.attempts,
      lastPlayedAt: r.last_played_at,
    })),
    totalStars,
    avgWpm,
    bestWpm,
    avgAccuracy,
    totalSessions: statRow?.total_sessions || 0,
    totalSecondsPracticed: statRow?.total_seconds || 0,
    weakKeys,
    fingerStats,
    recentHistory,
    customDrills: customDrills.map((d) => ({
      id: d.id,
      title: d.title,
      text: d.text,
      createdAt: d.created_at,
    })),
    leaderboard: leaderRows.map((l) => ({
      profileId: l.profile_id,
      name: l.name,
      avgWpm: Number(l.avg_wpm) || 0,
      totalStars: Number(l.total_stars) || 0,
      accuracyAvg: Number(l.accuracy_avg) || 100,
    })),
  };
}

app.get('/api/typing/state', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  res.json(buildTypingStatePayload(active));
});

app.post('/api/typing/complete', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const lessonId = sanitizeText(body.lessonId, 60);
  const label = sanitizeText(body.label, 48) || lessonId;
  if (!lessonId) {
    res.status(400).json({error: 'Lesson ID is required.'});
    return;
  }

  const wpm = Math.max(0, Math.min(300, Math.round(Number(body.wpm) || 0)));
  const accuracy = Math.max(0, Math.min(100, Math.round(Number(body.accuracy) || 0)));
  const stars = Math.max(0, Math.min(5, Math.round(Number(body.stars) || 0)));
  const score = Math.max(0, Math.min(999999, Math.round(Number(body.score) || 0)));
  const durationSeconds = Math.max(1, Math.min(3600, Math.round(Number(body.durationSeconds) || 15)));
  const now = new Date().toISOString();

  const incomingWeak =
    body.weakKeys && typeof body.weakKeys === 'object'
      ? (body.weakKeys as Record<string, unknown>)
      : {};
  const incomingFingers =
    body.fingerStats && typeof body.fingerStats === 'object'
      ? (body.fingerStats as Record<string, {hits?: unknown; misses?: unknown}>)
      : {};

  db.exec('BEGIN');
  try {
    const existingLesson = db
      .prepare('SELECT * FROM typing_lesson_progress WHERE owner_profile_id = ? AND lesson_id = ? LIMIT 1')
      .get(active.profile_id, lessonId) as
      | {
          best_wpm: number;
          best_accuracy: number;
          stars: number;
          best_score: number;
          attempts: number;
        }
      | undefined;

    if (existingLesson) {
      db.prepare(
        `UPDATE typing_lesson_progress
         SET best_wpm = MAX(best_wpm, ?),
             best_accuracy = MAX(best_accuracy, ?),
             stars = MAX(stars, ?),
             best_score = MAX(best_score, ?),
             attempts = attempts + 1,
             last_played_at = ?
         WHERE owner_profile_id = ? AND lesson_id = ?`
      ).run(wpm, accuracy, stars, score, now, active.profile_id, lessonId);
    } else {
      db.prepare(
        `INSERT INTO typing_lesson_progress (
          owner_profile_id, lesson_id, best_wpm, best_accuracy, stars, best_score, attempts, last_played_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(active.profile_id, lessonId, wpm, accuracy, stars, score, now);
    }

    const statRow = db
      .prepare('SELECT * FROM typing_profile_stats WHERE owner_profile_id = ? LIMIT 1')
      .get(active.profile_id) as
      | {
          total_sessions: number;
          total_seconds: number;
          weak_keys_json: string;
          finger_stats_json: string;
          history_json: string;
        }
      | undefined;

    let mergedWeak: Record<string, number> = {};
    let mergedFingers = JSON.parse(JSON.stringify(DEFAULT_FINGER_STATS)) as Record<
      string,
      {hits: number; misses: number}
    >;
    let history: Array<{label: string; wpm: number; accuracy: number; stars: number}> = [];

    if (statRow) {
      try {
        mergedWeak = JSON.parse(statRow.weak_keys_json || '{}') as Record<string, number>;
      } catch {
        mergedWeak = {};
      }
      try {
        mergedFingers = {
          ...mergedFingers,
          ...(JSON.parse(statRow.finger_stats_json || '{}') as Record<
            string,
            {hits: number; misses: number}
          >),
        };
      } catch {
        // keep default
      }
      try {
        history = JSON.parse(statRow.history_json || '[]') as typeof history;
      } catch {
        history = [];
      }
    }

    for (const [k, v] of Object.entries(incomingWeak)) {
      const cleanKey = sanitizeText(k, 8);
      if (!cleanKey) continue;
      mergedWeak[cleanKey] = (mergedWeak[cleanKey] || 0) + Math.max(0, Math.round(Number(v) || 0));
    }

    for (const fKey of Object.keys(DEFAULT_FINGER_STATS)) {
      const inc = incomingFingers[fKey];
      if (!inc) continue;
      mergedFingers[fKey] = {
        hits: (mergedFingers[fKey]?.hits || 0) + Math.max(0, Math.round(Number(inc.hits) || 0)),
        misses: (mergedFingers[fKey]?.misses || 0) + Math.max(0, Math.round(Number(inc.misses) || 0)),
      };
    }

    history = [...history, {label, wpm, accuracy, stars}].slice(-14);

    if (statRow) {
      db.prepare(
        `UPDATE typing_profile_stats
         SET total_sessions = total_sessions + 1,
             total_seconds = total_seconds + ?,
             weak_keys_json = ?,
             finger_stats_json = ?,
             history_json = ?,
             updated_at = ?
         WHERE owner_profile_id = ?`
      ).run(
        durationSeconds,
        JSON.stringify(mergedWeak),
        JSON.stringify(mergedFingers),
        JSON.stringify(history),
        now,
        active.profile_id
      );
    } else {
      db.prepare(
        `INSERT INTO typing_profile_stats (
          owner_profile_id, total_sessions, total_seconds, weak_keys_json, finger_stats_json, history_json, updated_at
        ) VALUES (?, 1, ?, ?, ?, ?, ?)`
      ).run(
        active.profile_id,
        durationSeconds,
        JSON.stringify(mergedWeak),
        JSON.stringify(mergedFingers),
        JSON.stringify(history),
        now
      );
    }

    const coinReward = Math.max(15, stars * 15 + (wpm >= 40 ? 20 : 0));
    const expReward = Math.max(15, stars * 10 + 10);
    const nextExp = grantExp(active, expReward);

    db.prepare(
      `UPDATE player_profiles
       SET orange_coins = orange_coins + ?,
           activeness_daily = MIN(100, activeness_daily + 10),
           level = ?, exp = ?, exp_max = ?,
           updated_at = ?
       WHERE profile_id = ?`
    ).run(coinReward, nextExp.level, nextExp.exp, nextExp.expMax, now, active.profile_id);

    db.exec('COMMIT');

    const refreshedSocial = resolveActiveSocialProfile(req);
    res.json({
      coinReward,
      expReward,
      message: `Typing lesson complete (${wpm} WPM · ${accuracy}% Accuracy · ${stars}★)! Earned +${coinReward} Coins & +${expReward} EXP.`,
      typingState: buildTypingStatePayload(refreshedSocial),
      socialState: buildSocialStatePayload(refreshedSocial),
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({error: err instanceof Error ? err.message : 'Could not save typing progress.'});
  }
});

app.post('/api/typing/custom-drill', (req: Request, res: Response) => {
  const active = resolveActiveSocialProfile(req);
  const body = (req.body || {}) as Record<string, unknown>;
  const title = sanitizeText(body.title, 48);
  const text = sanitizeText(body.text, 500);
  if (title.length < 2 || text.length < 10) {
    res.status(400).json({error: 'Drill title (2+ chars) and practice text (10+ chars) required.'});
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO typing_custom_drills (id, owner_profile_id, title, text, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(`tdrill_${crypto.randomBytes(4).toString('hex')}`, active.profile_id, title, text, now);

  res.status(201).json({
    message: `Saved custom typing drill "${title}".`,
    typingState: buildTypingStatePayload(active),
  });
});

// =========================================================================
// High-Concurrency Sharded WebSocket Arena Hub (1,000+ Simultaneous Players)
// =========================================================================

const MAX_SHARD_PEERS = 50;
const WS_BACKPRESSURE_LIMIT = 65536;

interface ArenaClient {
  clientId: string;
  ws: WebSocket;
  profileId: string;
  verifiedProfile: boolean;
  name: string;
  badge: string;
  level: number;
  avatarUrl: string;
  roomKey: string;
  shardId: string;
  x: number;
  z: number;
  rotationY: number;
  action: string;
  lastMoveAt: number;
  lastChatAt: number;
  isAlive: boolean;
}

class ArenaRealtimeHub {
  clients = new Map<string, ArenaClient>();
  shards = new Map<string, Map<string, ArenaClient>>();
  byProfile = new Map<string, Set<ArenaClient>>();
  startedAt = Date.now();

  pickShard(roomKey: string): string {
    let idx = 1;
    while (idx <= 500) {
      const candidate = `${roomKey}#${idx}`;
      const shard = this.shards.get(candidate);
      if (!shard || shard.size < MAX_SHARD_PEERS) {
        return candidate;
      }
      idx += 1;
    }
    return `${roomKey}#overflow`;
  }

  safeSend(ws: WebSocket, payload: string) {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < WS_BACKPRESSURE_LIMIT) {
      ws.send(payload);
    }
  }

  broadcastToShard(shardId: string, event: unknown, excludeClientId?: string) {
    const shard = this.shards.get(shardId);
    if (!shard || shard.size === 0) return;
    const raw = JSON.stringify(event);
    for (const peer of shard.values()) {
      if (excludeClientId && peer.clientId === excludeClientId) continue;
      this.safeSend(peer.ws, raw);
    }
  }

  serializePeer(c: ArenaClient) {
    return {
      clientId: c.clientId,
      profileId: c.profileId,
      name: c.name,
      badge: c.badge,
      level: c.level,
      avatarUrl: c.avatarUrl,
      shardId: c.shardId,
      x: c.x,
      z: c.z,
      rotationY: c.rotationY,
      action: c.action,
    };
  }

  registerConnection(ws: WebSocket) {
    const clientId = `c_${crypto.randomBytes(6).toString('hex')}`;
    const defaultRoom = 'global';
    const shardId = this.pickShard(defaultRoom);

    const client: ArenaClient = {
      clientId,
      ws,
      profileId: 'prof_guest',
      verifiedProfile: false,
      name: 'GuestPlayer',
      badge: 'PLAYER',
      level: 1,
      avatarUrl: '',
      roomKey: defaultRoom,
      shardId,
      x: -0.75,
      z: 0.85,
      rotationY: 0,
      action: 'idle',
      lastMoveAt: 0,
      lastChatAt: 0,
      isAlive: true,
    };

    this.clients.set(clientId, client);
    this.addToShard(client, shardId);

    this.safeSend(
      ws,
      JSON.stringify({
        type: 'connected',
        clientId,
        shardId,
        onlinePlayers: this.clients.size,
      })
    );

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      this.handleMessage(client, data.toString());
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });
  }

  addToShard(client: ArenaClient, nextShardId: string) {
    const prevShard = this.shards.get(client.shardId);
    if (prevShard) {
      prevShard.delete(client.clientId);
      if (prevShard.size === 0) {
        this.shards.delete(client.shardId);
      }
    }
    client.shardId = nextShardId;
    let target = this.shards.get(nextShardId);
    if (!target) {
      target = new Map<string, ArenaClient>();
      this.shards.set(nextShardId, target);
    }
    target.set(client.clientId, client);
  }

  linkProfile(client: ArenaClient, nextProfileId: string) {
    const prevSet = this.byProfile.get(client.profileId);
    if (prevSet) {
      prevSet.delete(client);
      if (prevSet.size === 0) {
        this.byProfile.delete(client.profileId);
      }
    }
    client.profileId = nextProfileId;
    let nextSet = this.byProfile.get(nextProfileId);
    if (!nextSet) {
      nextSet = new Set<ArenaClient>();
      this.byProfile.set(nextProfileId, nextSet);
    }
    nextSet.add(client);
  }

  removeClient(client: ArenaClient) {
    if (!this.clients.has(client.clientId)) return;
    this.clients.delete(client.clientId);

    const shard = this.shards.get(client.shardId);
    if (shard) {
      shard.delete(client.clientId);
      if (shard.size === 0) {
        this.shards.delete(client.shardId);
      } else {
        this.broadcastToShard(client.shardId, {
          type: 'peer_left',
          clientId: client.clientId,
          profileId: client.profileId,
          onlinePlayers: this.clients.size,
        });
      }
    }

    const profSet = this.byProfile.get(client.profileId);
    if (profSet) {
      profSet.delete(client);
      if (profSet.size === 0) {
        this.byProfile.delete(client.profileId);
      }
    }
  }

  handleMessage(client: ArenaClient, raw: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'ping_alive') {
      client.isAlive = true;
      this.safeSend(
        client.ws,
        JSON.stringify({
          type: 'pong_alive',
          onlinePlayers: this.clients.size,
          activeShards: this.shards.size,
        })
      );
      return;
    }

    if (msg.type === 'join') {
      const rawToken = typeof msg.token === 'string' ? msg.token.trim() : '';
      const tokenPayload = rawToken ? verifyToken(rawToken) : null;
      const isVerifiedMember = Boolean(tokenPayload && tokenPayload.role === 'member');
      const profileId = isVerifiedMember
        ? `prof_${tokenPayload!.sub}`
        : 'prof_guest';
      const name = sanitizeText(msg.name, 40) || 'Player';
      const badge = sanitizeText(msg.badge, 32) || 'PLAYER';
      const level = Math.max(1, Math.min(999, Math.round(Number(msg.level) || 1)));
      const avatarUrl = sanitizeText(msg.avatarUrl, 300);
      const roomKey =
        sanitizeText(msg.roomKey, 32).replace(/[^a-zA-Z0-9_-]/g, '') || 'global';

      const prevShard = client.shardId;
      client.verifiedProfile = isVerifiedMember;
      this.linkProfile(client, profileId);
      client.name = name;
      client.badge = badge;
      client.level = level;
      client.avatarUrl = avatarUrl;

      if (client.roomKey !== roomKey) {
        client.roomKey = roomKey;
        const nextShard = this.pickShard(roomKey);
        this.addToShard(client, nextShard);
        if (prevShard !== nextShard) {
          this.broadcastToShard(prevShard, {
            type: 'peer_left',
            clientId: client.clientId,
            profileId: client.profileId,
            onlinePlayers: this.clients.size,
          });
        }
      }

      const shard = this.shards.get(client.shardId);
      const peers = shard
        ? Array.from(shard.values())
            .filter((p) => p.clientId !== client.clientId)
            .map((p) => this.serializePeer(p))
        : [];

      this.safeSend(
        client.ws,
        JSON.stringify({
          type: 'welcome',
          clientId: client.clientId,
          shardId: client.shardId,
          onlinePlayers: this.clients.size,
          activeShards: this.shards.size,
          peers,
        })
      );

      this.broadcastToShard(
        client.shardId,
        {
          type: 'peer_joined',
          peer: this.serializePeer(client),
          onlinePlayers: this.clients.size,
        },
        client.clientId
      );
      return;
    }

    if (msg.type === 'avatar_move') {
      const now = Date.now();
      if (now - client.lastMoveAt < 35) return;
      client.lastMoveAt = now;

      const x = Number(msg.x);
      const z = Number(msg.z);
      const rotationY = Number(msg.rotationY);
      const action = sanitizeText(msg.action, 24) || 'idle';

      client.x = Number.isFinite(x) ? Math.max(-4, Math.min(4, Number(x.toFixed(2)))) : client.x;
      client.z = Number.isFinite(z) ? Math.max(-4, Math.min(4, Number(z.toFixed(2)))) : client.z;
      client.rotationY = Number.isFinite(rotationY) ? Number(rotationY.toFixed(2)) : client.rotationY;
      client.action = action;

      this.broadcastToShard(
        client.shardId,
        {
          type: 'avatar_state',
          clientId: client.clientId,
          profileId: client.profileId,
          name: client.name,
          x: client.x,
          z: client.z,
          rotationY: client.rotationY,
          action: client.action,
        },
        client.clientId
      );
      return;
    }

    if (msg.type === 'room_chat') {
      const now = Date.now();
      if (now - client.lastChatAt < 350) return;
      client.lastChatAt = now;

      const text = sanitizeText(msg.text, 280);
      if (!text) return;
      const roomKey = sanitizeText(msg.roomKey, 32) || client.roomKey;

      this.broadcastToShard(client.shardId, {
        type: 'room_chat',
        id: `rm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        roomKey,
        senderProfileId: client.profileId,
        sender: client.name,
        text,
      });
    }
  }

  broadcastGift(gift: {
    giftId: string;
    senderProfileId: string;
    senderName: string;
    recipientProfileId: string;
    recipientName: string;
    giftName: string;
    quantity: number;
    totalGold: number;
    charmGained: number;
    starsGained: number;
    bonusGold: number;
    comboCoinsReturned: number;
    comboGoldReturned: number;
    customMessage: string;
    isPrivate: boolean;
    createdAt: string;
  }) {
    const raw = JSON.stringify({type: 'gift:received', gift});
    if (gift.isPrivate) {
      const targets = new Set<ArenaClient>();
      for (const c of this.byProfile.get(gift.senderProfileId) || []) {
        if (c.verifiedProfile) targets.add(c);
      }
      for (const c of this.byProfile.get(gift.recipientProfileId) || []) {
        if (c.verifiedProfile) targets.add(c);
      }
      for (const c of targets) {
        this.safeSend(c.ws, raw);
      }
      return;
    }
    for (const c of this.clients.values()) {
      this.safeSend(c.ws, raw);
    }
  }

  runHeartbeatSweep() {
    for (const client of this.clients.values()) {
      if (!client.isAlive) {
        client.ws.terminate();
        this.removeClient(client);
        continue;
      }
      client.isAlive = false;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.ping();
      }
    }
  }

  getStats() {
    return {
      onlinePlayers: this.clients.size,
      activeShards: this.shards.size,
      maxShardSize: MAX_SHARD_PEERS,
      targetCapacity: 1000,
      status: 'operational' as const,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
    };
  }
}

const arenaHub = new ArenaRealtimeHub();

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ok: true, status: 'ready', uptimeSeconds: Math.floor(process.uptime())});
});

app.get('/api/arena/stats', (_req: Request, res: Response) => {
  res.json(arenaHub.getStats());
});

async function startServer() {
  const httpServer = http.createServer(app);
  const arenaWss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: 16 * 1024,
  });

  arenaWss.on('connection', (ws) => {
    arenaHub.registerConnection(ws);
  });

  const heartbeatInterval = setInterval(() => {
    arenaHub.runHeartbeatSweep();
  }, 25000);
  heartbeatInterval.unref?.();

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '/';
    const pathname = reqUrl.split('?')[0];
    if (pathname === '/ws/arena') {
      arenaWss.handleUpgrade(request, socket, head, (ws) => {
        arenaWss.emit('connection', ws, request);
      });
      return;
    }
    // Destroy unrecognized raw WS upgrade sockets only when not Vite dev HMR
    const protocolHeader = String(request.headers['sec-websocket-protocol'] || '');
    if (!protocolHeader.includes('vite')) {
      socket.destroy();
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const publicImagesDir = path.resolve(__dirname, 'public', 'images');
  const srcAssetsImagesDir = path.resolve(__dirname, 'src', 'assets', 'images');
  const serveStaticSpa = () => {
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({error: 'API endpoint not found.'});
    });
    if (fs.existsSync(publicImagesDir)) {
      app.use('/images', express.static(publicImagesDir, {maxAge: '7d'}));
    }
    if (fs.existsSync(srcAssetsImagesDir)) {
      app.use('/src/assets/images', express.static(srcAssetsImagesDir, {maxAge: '7d'}));
    }
    app.use(express.static(distDir, {maxAge: '1h'}));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
        return;
      }
      res.status(404).send('Production build missing. Run npm run build.');
    });
  };

  if (process.env.NODE_ENV === 'production') {
    serveStaticSpa();
  } else {
    try {
      const {createServer: createViteServer} = await import('vite');
      const vite = await createViteServer({
        server: {middlewareMode: true},
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      serveStaticSpa();
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT} (WebSocket ready for 1,000+ players)`);
  });
}

void startServer();
