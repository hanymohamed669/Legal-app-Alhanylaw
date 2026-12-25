import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

type InviteRole = 'Client' | 'Secretary' | 'Partner';
type InviteStatus = 'active' | 'used' | 'revoked';

interface StoredOwnerCredential {
  salt: string;
  hash: string;
  createdAt: string;
}

interface StoredOwnerProfile {
  firstName: string;
  lastName: string;
  name: string;
  email?: string;
  updatedAt: string;
}

interface StoredInvite {
  recordId?: string;
  emailHash: string;
  email: string;
  code: string;
  salt: string;
  codeHash: string;
  role: InviteRole;
  status: InviteStatus;
  note: string;
  firstName?: string;
  lastName?: string;
  createdAt: string;
  usedAt?: string;
  revokedAt?: string;
  generationCount: number;
}

interface AuthStore {
  ownerCredential?: StoredOwnerCredential;
  ownerProfile?: StoredOwnerProfile;
  usedCodeHashes: string[];
  invites: Record<string, StoredInvite>;
}

interface SessionPayload {
  sub: string;
  recordId?: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  role: 'Admin' | InviteRole;
  isOwner: boolean;
  exp: number;
}

const PORT = Number(process.env.PORT) || 3000;
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'hanymohamed669@gmail.com').trim().toLowerCase();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length > 0
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 unambiguous chars
const CODE_RANDOM_LENGTH = 12;
const MAX_UNIQUE_ATTEMPTS = 15;
const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@gmail\.com$/;
const VALID_ROLES = new Set<string>(['Client', 'Secretary', 'Partner']);

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'auth-store.json');

const getEnvOwnerPasscode = (): string => (process.env.OWNER_ACCESS_CODE || '').trim();

const normalizeEmail = (value: string): string => value.trim().toLowerCase();

const isValidGmail = (value: string): boolean => {
  const normalized = normalizeEmail(value);
  if (!GMAIL_REGEX.test(normalized)) return false;
  return !normalized.split('@')[0].includes('..');
};

const compactCode = (value: string): string =>
  value.toUpperCase().replace(/[\s-]+/g, '');

const sha256Hex = (value: string): string =>
  crypto.createHash('sha256').update(value, 'utf8').digest('hex');

const hashWithScrypt = (value: string, salt: string): string =>
  crypto.scryptSync(value, salt, 64).toString('hex');

const timingSafeEqualString = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const verifyEnvPasscode = (candidate: string, configured: string): boolean => {
  // Compare fixed-length SHA-256 digests so comparison stays constant-time regardless of input length
  return timingSafeEqualString(sha256Hex(candidate), sha256Hex(configured));
};

const computeEmailHash = (email: string): string =>
  sha256Hex(`alhanylaw-email:${normalizeEmail(email)}`);

const computeCodeIndexHash = (code: string): string =>
  sha256Hex(`alhanylaw-code-index:${compactCode(code)}`);

const generateFormattedCode = (): string => {
  const randomBytes = crypto.randomBytes(CODE_RANDOM_LENGTH);
  let chars = '';
  for (let i = 0; i < CODE_RANDOM_LENGTH; i++) {
    chars += CODE_ALPHABET[randomBytes[i] & 31];
  }
  return `HL-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
};

const loadStore = (): AuthStore => {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { usedCodeHashes: [], invites: {} };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AuthStore>;
    return {
      ownerCredential: parsed.ownerCredential,
      ownerProfile: parsed.ownerProfile,
      usedCodeHashes: Array.isArray(parsed.usedCodeHashes) ? parsed.usedCodeHashes : [],
      invites: parsed.invites && typeof parsed.invites === 'object' ? parsed.invites : {},
    };
  } catch {
    return { usedCodeHashes: [], invites: {} };
  }
};

const saveStore = (store: AuthStore): void => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const resolved = path.resolve(STORE_PATH);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  const tmpPath = `${resolved}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, resolved);
};

const signToken = (payload: SessionPayload): string => {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded, 'utf8')
    .digest('base64url');
  return `${encoded}.${sig}`;
};

const verifyToken = (token: string): SessionPayload | null => {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded, 'utf8')
    .digest('base64url');
  if (!timingSafeEqualString(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const extractBearerSession = (req: Request): SessionPayload | null => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  return verifyToken(token);
};

const toPublicInvite = (invite: StoredInvite) => ({
  emailHash: invite.emailHash,
  email: invite.email,
  code: invite.code,
  codeHash: invite.codeHash,
  role: invite.role,
  status: invite.status,
  note: invite.note,
  firstName: invite.firstName,
  lastName: invite.lastName,
  createdAt: invite.createdAt,
  usedAt: invite.usedAt,
  revokedAt: invite.revokedAt,
  generationCount: invite.generationCount,
});

const getEffectiveOwnerEmail = (store: AuthStore): string =>
  normalizeEmail(store.ownerProfile?.email || OWNER_EMAIL);

const getEffectiveOwnerProfile = (store: AuthStore) => {
  const email = getEffectiveOwnerEmail(store);
  const firstName = (store.ownerProfile?.firstName || 'المستشار').trim();
  const lastName = (store.ownerProfile?.lastName || '').trim();
  const name = (store.ownerProfile?.name || `${firstName} ${lastName}`.trim() || 'المستشار').trim();
  return {
    email,
    firstName,
    lastName,
    name,
    updatedAt: store.ownerProfile?.updatedAt,
  };
};

const findMemberInvite = (store: AuthStore, session: SessionPayload): StoredInvite | null => {
  if (session.recordId) {
    const byRecordId = Object.values(store.invites).find((item) => item.recordId === session.recordId);
    if (byRecordId) return byRecordId;
  }
  const byEmailHash = store.invites[computeEmailHash(session.email)];
  if (byEmailHash) return byEmailHash;
  if (session.sub.startsWith('invite-')) {
    const prefix = session.sub.slice('invite-'.length);
    const bySub = Object.values(store.invites).find((item) => item.emailHash.startsWith(prefix));
    if (bySub) return bySub;
  }
  return null;
};

const buildOwnerSession = (store?: AuthStore) => {
  const activeStore = store || loadStore();
  const profile = getEffectiveOwnerProfile(activeStore);
  const payload: SessionPayload = {
    sub: 'owner',
    email: profile.email,
    name: profile.name,
    firstName: profile.firstName,
    lastName: profile.lastName,
    role: 'Admin',
    isOwner: true,
    exp: Date.now() + SESSION_TTL_MS,
  };
  return {
    token: signToken(payload),
    user: {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      firstName: payload.firstName,
      lastName: payload.lastName,
      role: payload.role,
      isOwner: true,
    },
  };
};

const buildMemberSession = (invite: StoredInvite) => {
  const firstName = invite.firstName || invite.email.split('@')[0];
  const lastName = invite.lastName || '';
  const fullName = `${firstName} ${lastName}`.trim();
  const payload: SessionPayload = {
    sub: `invite-${invite.emailHash.slice(0, 16)}`,
    recordId: invite.recordId || invite.emailHash.slice(0, 16),
    email: invite.email,
    name: fullName,
    firstName,
    lastName,
    role: invite.role,
    isOwner: false,
    exp: Date.now() + SESSION_TTL_MS,
  };
  return {
    token: signToken(payload),
    user: {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      firstName,
      lastName,
      role: payload.role,
      isOwner: false,
    },
  };
};

// Sliding-window rate limiter for auth endpoints
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 20;
const authAttempts = new Map<string, number[]>();

const rateLimitAuth = (req: Request, res: Response, next: NextFunction) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const recent = (authAttempts.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_ATTEMPTS) {
    res.status(429).json({
      code: 'rate-limited',
      message: 'عدد محاولات تسجيل الدخول مرتفع جداً. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.',
    });
    return;
  }
  recent.push(now);
  authAttempts.set(key, recent);
  next();
};

const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const session = extractBearerSession(req);
  if (!session) {
    res.status(401).json({
      code: 'unauthenticated',
      message: 'الجلسة غير صالحة. يرجى تسجيل الدخول مجدداً.',
    });
    return;
  }
  next();
};

const requireOwner = (req: Request, res: Response, next: NextFunction) => {
  const session = extractBearerSession(req);
  const store = loadStore();
  const effectiveOwnerEmail = getEffectiveOwnerEmail(store);
  if (
    !session ||
    !session.isOwner ||
    (session.email !== effectiveOwnerEmail && session.email !== OWNER_EMAIL)
  ) {
    res.status(403).json({
      code: 'owner-only',
      message: 'هذه العملية متاحة فقط لحساب المستشار (مالك التطبيق).',
    });
    return;
  }
  next();
};

const generateUniqueInvitePayload = (store: AuthStore, normalizedEmail: string) => {
  const usedSet = new Set(store.usedCodeHashes);
  for (let attempt = 0; attempt < MAX_UNIQUE_ATTEMPTS; attempt++) {
    const code = generateFormattedCode();
    const indexHash = computeCodeIndexHash(code);
    if (!usedSet.has(indexHash)) {
      const salt = crypto.randomBytes(16).toString('hex');
      const codeHash = hashWithScrypt(`${normalizedEmail}:${compactCode(code)}`, salt);
      return { code, indexHash, salt, codeHash };
    }
  }
  return null;
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const store = loadStore();
    const envConfigured = getEnvOwnerPasscode().length > 0;
    const claimed = Boolean(store.ownerCredential);
    res.json({
      ownerEmail: getEffectiveOwnerEmail(store),
      envPasscodeConfigured: envConfigured,
      ownerSetupRequired: !envConfigured && !claimed,
    });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session) {
      res.status(401).json({ code: 'unauthenticated', message: 'الجلسة غير صالحة.' });
      return;
    }
    const store = loadStore();
    if (session.isOwner) {
      const owner = getEffectiveOwnerProfile(store);
      res.json({
        user: {
          id: 'owner',
          email: owner.email,
          name: owner.name,
          firstName: owner.firstName,
          lastName: owner.lastName,
          role: 'Admin',
          isOwner: true,
        },
      });
      return;
    }
    const invite = findMemberInvite(store, session);
    if (invite) {
      const firstName = invite.firstName || invite.email.split('@')[0];
      const lastName = invite.lastName || '';
      res.json({
        user: {
          id: session.sub,
          email: invite.email,
          name: `${firstName} ${lastName}`.trim(),
          firstName,
          lastName,
          role: invite.role,
          isOwner: false,
        },
      });
      return;
    }
    res.json({
      user: {
        id: session.sub,
        email: session.email,
        name: session.name,
        firstName: session.firstName,
        lastName: session.lastName,
        role: session.role,
        isOwner: session.isOwner,
      },
    });
  });

  app.get('/api/profile', requireAuth, (req: Request, res: Response) => {
    const session = extractBearerSession(req)!;
    const store = loadStore();

    if (session.isOwner) {
      const owner = getEffectiveOwnerProfile(store);
      const envConfigured = getEnvOwnerPasscode().length > 0;
      res.json({
        profile: {
          id: 'owner',
          email: owner.email,
          name: owner.name,
          firstName: owner.firstName,
          lastName: owner.lastName,
          role: 'Admin',
          isOwner: true,
          canEdit: true,
          accessCode: null,
          passcodeConfigured: envConfigured || Boolean(store.ownerCredential),
          envPasscodeConfigured: envConfigured,
          updatedAt: owner.updatedAt,
        },
      });
      return;
    }

    const invite = findMemberInvite(store, session);
    if (!invite) {
      res.status(404).json({
        code: 'profile-not-found',
        message: 'لم يتم العثور على بيانات الملف الشخصي.',
      });
      return;
    }

    const firstName = invite.firstName || invite.email.split('@')[0];
    const lastName = invite.lastName || '';
    res.json({
      profile: {
        id: session.sub,
        email: invite.email,
        name: `${firstName} ${lastName}`.trim(),
        firstName,
        lastName,
        role: invite.role,
        isOwner: false,
        canEdit: false,
        accessCode: invite.code,
        createdAt: invite.createdAt,
        usedAt: invite.usedAt,
        note: invite.note,
      },
    });
  });

  app.put('/api/profile', requireOwner, (req: Request, res: Response) => {
    const store = loadStore();
    const current = getEffectiveOwnerProfile(store);
    const envPasscode = getEnvOwnerPasscode();

    const firstNameRaw =
      typeof req.body?.firstName === 'string' ? req.body.firstName.trim() : current.firstName;
    const lastNameRaw =
      typeof req.body?.lastName === 'string' ? req.body.lastName.trim() : current.lastName;
    const emailRaw =
      typeof req.body?.email === 'string' ? req.body.email.trim() : current.email;
    const newPasscodeRaw =
      typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';

    if (firstNameRaw.length < 2 || firstNameRaw.length > 80) {
      res.status(400).json({
        code: 'invalid-first-name',
        message: 'يرجى إدخال الاسم الأول بشكل صحيح (حرفين على الأقل).',
      });
      return;
    }
    if (lastNameRaw.length > 80) {
      res.status(400).json({
        code: 'invalid-last-name',
        message: 'الاسم الثاني طويل جداً.',
      });
      return;
    }

    const normalizedEmail = normalizeEmail(emailRaw);
    if (!isValidGmail(normalizedEmail)) {
      res.status(400).json({
        code: 'invalid-gmail',
        message: 'يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.',
      });
      return;
    }

    const emailHashCheck = computeEmailHash(normalizedEmail);
    if (store.invites[emailHashCheck] && normalizedEmail !== current.email) {
      res.status(409).json({
        code: 'email-in-use',
        message: 'هذا البريد الإلكتروني مستخدم بالفعل لحساب عضو آخر.',
      });
      return;
    }

    if (newPasscodeRaw.length > 0) {
      if (envPasscode.length > 0) {
        res.status(409).json({
          code: 'env-passcode-active',
          message: 'كود الدخول مضبوط عبر إعدادات الخادم (OWNER_ACCESS_CODE) ويجب تغييره من هناك.',
        });
        return;
      }
      if (newPasscodeRaw.length < 4 || newPasscodeRaw.length > 64) {
        res.status(400).json({
          code: 'invalid-passcode',
          message: 'يرجى إدخال كود دخول مكون من 4 إلى 64 حرفاً أو رقماً.',
        });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashWithScrypt(newPasscodeRaw, salt);
      store.ownerCredential = {
        salt,
        hash,
        createdAt: new Date().toISOString(),
      };
    }

    const now = new Date().toISOString();
    const fullName = `${firstNameRaw} ${lastNameRaw}`.trim();
    store.ownerProfile = {
      firstName: firstNameRaw,
      lastName: lastNameRaw,
      name: fullName,
      email: normalizedEmail,
      updatedAt: now,
    };
    saveStore(store);

    const sessionData = buildOwnerSession(store);
    res.json({
      ...sessionData,
      profile: {
        id: 'owner',
        email: normalizedEmail,
        name: fullName,
        firstName: firstNameRaw,
        lastName: lastNameRaw,
        role: 'Admin',
        isOwner: true,
        canEdit: true,
        accessCode: null,
        passcodeConfigured: envPasscode.length > 0 || Boolean(store.ownerCredential),
        envPasscodeConfigured: envPasscode.length > 0,
        updatedAt: now,
      },
    });
  });

  app.post('/api/auth/owner-setup', rateLimitAuth, (req: Request, res: Response) => {
    const envPasscode = getEnvOwnerPasscode();
    const store = loadStore();

    if (envPasscode.length > 0 || store.ownerCredential) {
      res.status(409).json({
        code: 'owner-already-configured',
        message: 'تم إعداد كود دخول المالك مسبقاً ولا يمكن تغييره من هذه الشاشة.',
      });
      return;
    }

    const emailRaw = typeof req.body?.email === 'string' ? req.body.email : '';
    const passcodeRaw = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const email = normalizeEmail(emailRaw);
    const passcode = passcodeRaw.trim();

    const effectiveOwnerEmail = getEffectiveOwnerEmail(store);

    if (email !== effectiveOwnerEmail && email !== OWNER_EMAIL) {
      res.status(403).json({
        code: 'owner-email-mismatch',
        message: 'يمكن إعداد كود المالك لبريد المستشار (مالك التطبيق) فقط.',
      });
      return;
    }

    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({
        code: 'invalid-passcode',
        message: 'يرجى إدخال كود دخول مكون من 4 إلى 64 حرفاً أو رقماً.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashWithScrypt(passcode, salt);
    store.ownerCredential = {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    saveStore(store);

    res.status(201).json(buildOwnerSession(store));
  });

  app.post('/api/auth/login', rateLimitAuth, (req: Request, res: Response) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email : '';
    const codeRaw = typeof req.body?.accessCode === 'string' ? req.body.accessCode : '';
    const email = normalizeEmail(emailRaw);
    const accessCode = codeRaw.trim();

    if (!email || !accessCode) {
      res.status(400).json({
        code: 'missing-credentials',
        message: 'يرجى إدخال البريد الإلكتروني وكود الدخول.',
      });
      return;
    }

    const store = loadStore();
    const effectiveOwnerEmail = getEffectiveOwnerEmail(store);

    // Owner login path (matches updated owner email, or original OWNER_EMAIL only if ownerProfile.email was not customized)
    if (email === effectiveOwnerEmail) {
      const envPasscode = getEnvOwnerPasscode();
      if (envPasscode.length > 0) {
        if (!verifyEnvPasscode(accessCode, envPasscode)) {
          res.status(401).json({
            code: 'invalid-owner-code',
            message: 'كود دخول المستشار غير صحيح.',
          });
          return;
        }
        res.json(buildOwnerSession(store));
        return;
      }

      if (!store.ownerCredential) {
        res.status(409).json({
          code: 'OWNER_SETUP_REQUIRED',
          message: 'لم يتم تعيين كود دخول المستشار بعد. يرجى إعداده الآن للمرة الأولى.',
        });
        return;
      }

      const candidateHash = hashWithScrypt(accessCode, store.ownerCredential.salt);
      if (!timingSafeEqualString(candidateHash, store.ownerCredential.hash)) {
        res.status(401).json({
          code: 'invalid-owner-code',
          message: 'كود دخول المستشار غير صحيح.',
        });
        return;
      }

      res.json(buildOwnerSession(store));
      return;
    }

    // Client / team member login path
    if (!isValidGmail(email)) {
      res.status(400).json({
        code: 'invalid-gmail',
        message: 'يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.',
      });
      return;
    }

    const emailHash = computeEmailHash(email);
    const invite = store.invites[emailHash];
    if (!invite) {
      res.status(404).json({
        code: 'email-not-invited',
        message: 'لا يوجد حساب أو كود دعوة لهذا البريد الإلكتروني. يرجى التواصل مع مالك التطبيق.',
      });
      return;
    }

    if (invite.status === 'revoked') {
      res.status(403).json({
        code: 'code-revoked',
        message: 'تم إلغاء كود الدخول الخاص بهذا البريد الإلكتروني.',
      });
      return;
    }

    const candidateHash = hashWithScrypt(`${email}:${compactCode(accessCode)}`, invite.salt);
    if (!timingSafeEqualString(candidateHash, invite.codeHash)) {
      res.status(401).json({
        code: 'code-mismatch',
        message: 'كود الدخول غير صحيح أو غير مرتبط بهذا البريد الإلكتروني.',
      });
      return;
    }

    if (invite.status === 'active') {
      res.status(403).json({
        code: 'code-not-activated',
        message: 'الكود صحيح لكن لم يتم تفعيل الحساب بعد. اضغط على "إنشاء حساب (Sign Up)" لإدخال اسمك الأول والثاني.',
      });
      return;
    }

    res.json(buildMemberSession(invite));
  });

  app.post('/api/auth/signup', rateLimitAuth, (req: Request, res: Response) => {
    const firstName = typeof req.body?.firstName === 'string' ? req.body.firstName.trim() : '';
    const lastName = typeof req.body?.lastName === 'string' ? req.body.lastName.trim() : '';
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email : '';
    const codeRaw = typeof req.body?.accessCode === 'string' ? req.body.accessCode : '';
    const email = normalizeEmail(emailRaw);
    const accessCode = codeRaw.trim();

    if (firstName.length < 2 || firstName.length > 80) {
      res.status(400).json({
        code: 'invalid-first-name',
        message: 'يرجى إدخال الاسم الأول بشكل صحيح (حرفين على الأقل).',
      });
      return;
    }
    if (lastName.length < 2 || lastName.length > 80) {
      res.status(400).json({
        code: 'invalid-last-name',
        message: 'يرجى إدخال الاسم الثاني بشكل صحيح (حرفين على الأقل).',
      });
      return;
    }
    if (!isValidGmail(email)) {
      res.status(400).json({
        code: 'invalid-gmail',
        message: 'يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.',
      });
      return;
    }
    if (email === OWNER_EMAIL) {
      res.status(400).json({
        code: 'owner-email',
        message: 'هذا بريد مالك التطبيق. يرجى تسجيل الدخول مباشرة من صفحة تسجيل الدخول.',
      });
      return;
    }
    if (compactCode(accessCode).length < 8) {
      res.status(400).json({
        code: 'invalid-code',
        message: 'يرجى إدخال كود الدخول الكامل الذي استلمته من مالك التطبيق.',
      });
      return;
    }

    const store = loadStore();
    const emailHash = computeEmailHash(email);
    const invite = store.invites[emailHash];
    if (!invite) {
      res.status(404).json({
        code: 'email-not-invited',
        message: 'لا يوجد كود دعوة مخصص لهذا البريد الإلكتروني. يرجى التواصل مع مالك التطبيق.',
      });
      return;
    }
    if (invite.status === 'revoked') {
      res.status(403).json({
        code: 'code-revoked',
        message: 'تم إلغاء كود الدخول الخاص بهذا البريد الإلكتروني. يرجى طلب كود جديد من مالك التطبيق.',
      });
      return;
    }
    if (invite.status === 'used') {
      res.status(409).json({
        code: 'already-registered',
        message: 'تم تفعيل هذا البريد الإلكتروني مسبقاً. يرجى الانتقال إلى صفحة تسجيل الدخول.',
      });
      return;
    }

    const candidateHash = hashWithScrypt(`${email}:${compactCode(accessCode)}`, invite.salt);
    if (!timingSafeEqualString(candidateHash, invite.codeHash)) {
      res.status(401).json({
        code: 'code-mismatch',
        message: 'كود الدخول غير صحيح أو غير مرتبط بهذا البريد الإلكتروني.',
      });
      return;
    }

    invite.status = 'used';
    invite.firstName = firstName;
    invite.lastName = lastName;
    invite.usedAt = new Date().toISOString();
    store.invites[emailHash] = invite;
    saveStore(store);

    res.status(201).json(buildMemberSession(invite));
  });

  // Owner-only invite code management endpoints
  app.get('/api/owner/invite-codes', requireOwner, (_req: Request, res: Response) => {
    const store = loadStore();
    const items = Object.values(store.invites)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map(toPublicInvite);
    res.json({ items });
  });

  app.post('/api/owner/invite-codes', requireOwner, (req: Request, res: Response) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email : '';
    const roleRaw = typeof req.body?.role === 'string' ? req.body.role : 'Client';
    const noteRaw = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : '';
    const email = normalizeEmail(emailRaw);

    if (!isValidGmail(email)) {
      res.status(400).json({
        code: 'invalid-gmail',
        message: 'يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.',
      });
      return;
    }
    const store = loadStore();
    const effectiveOwnerEmail = getEffectiveOwnerEmail(store);
    if (email === effectiveOwnerEmail || email === OWNER_EMAIL) {
      res.status(400).json({
        code: 'owner-email',
        message: 'هذا هو بريد المستشار (مالك التطبيق) ولا يحتاج إلى كود دعوة.',
      });
      return;
    }
    if (!VALID_ROLES.has(roleRaw)) {
      res.status(400).json({
        code: 'invalid-role',
        message: 'نوع الحساب المحدد غير صالح.',
      });
      return;
    }

    const emailHash = computeEmailHash(email);
    const existing = store.invites[emailHash];
    if (existing && (existing.status === 'active' || existing.status === 'used')) {
      res.status(409).json({
        code: 'email-exists',
        message: 'يوجد كود مسجل بالفعل لهذا البريد الإلكتروني. يمكنك نسخه من القائمة أو تعديل البيانات.',
      });
      return;
    }

    const generated = generateUniqueInvitePayload(store, email);
    if (!generated) {
      res.status(500).json({
        code: 'generation-failed',
        message: 'تعذر توليد كود فريد حالياً. يرجى المحاولة مرة أخرى.',
      });
      return;
    }

    const now = new Date().toISOString();
    const record: StoredInvite = {
      recordId: existing?.recordId || crypto.randomBytes(12).toString('hex'),
      emailHash,
      email,
      code: generated.code,
      salt: generated.salt,
      codeHash: generated.codeHash,
      role: roleRaw as InviteRole,
      status: 'active',
      note: noteRaw,
      createdAt: now,
      generationCount: (existing?.generationCount || 0) + 1,
    };

    store.usedCodeHashes.push(generated.indexHash);
    store.invites[emailHash] = record;
    saveStore(store);

    res.status(201).json({ item: toPublicInvite(record) });
  });

  app.post('/api/owner/invite-codes/regenerate', requireOwner, (req: Request, res: Response) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email : '';
    const email = normalizeEmail(emailRaw);

    if (!isValidGmail(email)) {
      res.status(400).json({ code: 'invalid-gmail', message: 'بريد إلكتروني غير صالح.' });
      return;
    }

    const store = loadStore();
    const emailHash = computeEmailHash(email);
    const existing = store.invites[emailHash];
    if (!existing) {
      res.status(404).json({ code: 'not-found-record', message: 'لم يتم العثور على سجل لهذا البريد الإلكتروني.' });
      return;
    }

    const generated = generateUniqueInvitePayload(store, email);
    if (!generated) {
      res.status(500).json({ code: 'generation-failed', message: 'تعذر توليد كود جديد فريد.' });
      return;
    }

    // Old code hash stays permanently in store.usedCodeHashes so it is never generated again
    const updated: StoredInvite = {
      emailHash,
      email,
      code: generated.code,
      salt: generated.salt,
      codeHash: generated.codeHash,
      role: existing.role,
      status: 'active',
      note: existing.note || '',
      createdAt: new Date().toISOString(),
      generationCount: (existing.generationCount || 1) + 1,
    };

    store.usedCodeHashes.push(generated.indexHash);
    store.invites[emailHash] = updated;
    saveStore(store);

    res.json({ item: toPublicInvite(updated) });
  });

  app.post('/api/owner/invite-codes/revoke', requireOwner, (req: Request, res: Response) => {
    const emailHash = typeof req.body?.emailHash === 'string' ? req.body.emailHash.trim() : '';
    if (!emailHash || !/^[a-f0-9]{64}$/.test(emailHash)) {
      res.status(400).json({ code: 'invalid-id', message: 'معرف الكود غير صالح.' });
      return;
    }

    const store = loadStore();
    const existing = store.invites[emailHash];
    if (!existing) {
      res.status(404).json({ code: 'not-found-record', message: 'السجل غير موجود.' });
      return;
    }

    existing.status = 'revoked';
    existing.revokedAt = new Date().toISOString();
    store.invites[emailHash] = existing;
    saveStore(store);

    res.json({ item: toPublicInvite(existing) });
  });

  app.put('/api/owner/invite-codes/:emailHash', requireOwner, (req: Request, res: Response) => {
    const oldEmailHash = typeof req.params.emailHash === 'string' ? req.params.emailHash.trim() : '';
    if (!oldEmailHash || !/^[a-f0-9]{64}$/.test(oldEmailHash)) {
      res.status(400).json({ code: 'invalid-id', message: 'معرف السجل غير صالح.' });
      return;
    }

    const store = loadStore();
    const existing = store.invites[oldEmailHash];
    if (!existing) {
      res.status(404).json({ code: 'not-found-record', message: 'لم يتم العثور على هذا المستخدم.' });
      return;
    }

    const effectiveOwnerEmail = getEffectiveOwnerEmail(store);
    const nextEmailRaw = typeof req.body?.email === 'string' ? req.body.email : existing.email;
    const nextEmail = normalizeEmail(nextEmailRaw);

    if (!isValidGmail(nextEmail)) {
      res.status(400).json({
        code: 'invalid-gmail',
        message: 'يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.',
      });
      return;
    }
    if (nextEmail === effectiveOwnerEmail || nextEmail === OWNER_EMAIL) {
      res.status(400).json({
        code: 'owner-email',
        message: 'لا يمكن استخدام بريد المستشار (مالك التطبيق) لعضو آخر.',
      });
      return;
    }

    const nextEmailHash = computeEmailHash(nextEmail);
    if (nextEmailHash !== oldEmailHash && store.invites[nextEmailHash]) {
      res.status(409).json({
        code: 'email-exists',
        message: 'البريد الإلكتروني الجديد مسجل بالفعل لمستخدم آخر.',
      });
      return;
    }

    const nextFirstName =
      typeof req.body?.firstName === 'string'
        ? req.body.firstName.trim().slice(0, 80)
        : existing.firstName || '';
    const nextLastName =
      typeof req.body?.lastName === 'string'
        ? req.body.lastName.trim().slice(0, 80)
        : existing.lastName || '';
    const nextNote =
      typeof req.body?.note === 'string'
        ? req.body.note.trim().slice(0, 120)
        : existing.note || '';
    const nextRoleRaw =
      typeof req.body?.role === 'string' ? req.body.role : existing.role;

    if (!VALID_ROLES.has(nextRoleRaw)) {
      res.status(400).json({
        code: 'invalid-role',
        message: 'نوع الحساب المحدد غير صالح.',
      });
      return;
    }

    const autoGenerateCode = Boolean(req.body?.autoGenerateCode);
    const customCodeRaw =
      typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

    let finalCode = existing.code;
    let finalSalt = existing.salt;
    let finalCodeHash = existing.codeHash;
    let generationCount = existing.generationCount || 1;
    const emailChanged = nextEmail !== existing.email;

    if (autoGenerateCode) {
      const generated = generateUniqueInvitePayload(store, nextEmail);
      if (!generated) {
        res.status(500).json({ code: 'generation-failed', message: 'تعذر توليد كود جديد فريد.' });
        return;
      }
      finalCode = generated.code;
      finalSalt = generated.salt;
      finalCodeHash = generated.codeHash;
      store.usedCodeHashes.push(generated.indexHash);
      generationCount += 1;
    } else if (customCodeRaw.length > 0 && compactCode(customCodeRaw) !== compactCode(existing.code)) {
      const compacted = compactCode(customCodeRaw);
      if (compacted.length < 4 || compacted.length > 32) {
        res.status(400).json({
          code: 'invalid-code',
          message: 'يجب أن يكون كود الدخول بين 4 و32 حرفاً أو رقماً.',
        });
        return;
      }
      const newIndexHash = computeCodeIndexHash(customCodeRaw);
      if (store.usedCodeHashes.includes(newIndexHash)) {
        res.status(409).json({
          code: 'duplicate-code',
          message: 'هذا الكود تم استخدامه مسبقاً. يرجى إدخال كود مختلف أو اختيار التوليد التلقائي.',
        });
        return;
      }
      finalCode = customCodeRaw.toUpperCase();
      finalSalt = crypto.randomBytes(16).toString('hex');
      finalCodeHash = hashWithScrypt(`${nextEmail}:${compacted}`, finalSalt);
      store.usedCodeHashes.push(newIndexHash);
      generationCount += 1;
    } else if (emailChanged) {
      // Re-bind the existing code hash to the updated email address
      finalSalt = crypto.randomBytes(16).toString('hex');
      finalCodeHash = hashWithScrypt(`${nextEmail}:${compactCode(finalCode)}`, finalSalt);
    }

    const updated: StoredInvite = {
      recordId: existing.recordId || crypto.randomBytes(12).toString('hex'),
      emailHash: nextEmailHash,
      email: nextEmail,
      code: finalCode,
      salt: finalSalt,
      codeHash: finalCodeHash,
      role: nextRoleRaw as InviteRole,
      status: existing.status,
      note: nextNote,
      firstName: nextFirstName || undefined,
      lastName: nextLastName || undefined,
      createdAt: existing.createdAt,
      usedAt: existing.usedAt,
      revokedAt: existing.revokedAt,
      generationCount,
    };

    if (nextEmailHash !== oldEmailHash) {
      delete store.invites[oldEmailHash];
    }
    store.invites[nextEmailHash] = updated;
    saveStore(store);

    res.json({
      previousEmailHash: oldEmailHash,
      item: toPublicInvite(updated),
    });
  });

  // Frontend middleware / static serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ALHANYLAW server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
