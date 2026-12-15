import crypto from 'crypto';
import { prisma } from '../prisma.js';

const JWT_SECRET = process.env.JWT_SECRET || 'lifelog_dev_secret_change_in_production';
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// ============================================================================
// CRYPTO HELPERS (Zero External Dependencies — Native Node.js crypto)
// ============================================================================

/**
 * Hashes a plain-text password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a plain-text password against a stored salt:hash string.
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

/**
 * Signs a standard HS256 JWT token.
 */
export function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

/**
 * Verifies an HS256 JWT token and returns its decoded payload, or null if invalid/expired.
 */
export function verifyToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

// ============================================================================
// ROW MAPPER (Formats Prisma camelCase fields & never exposes passwordHash)
// ============================================================================

const mapUserRow = (u) => ({
  id: u.id,
  firstName: u.firstName,
  lastName: u.lastName,
  fullName: `${u.firstName} ${u.lastName}`.trim(),
  // Prisma returns @db.Date as a UTC midnight Date object, so toISOString().slice(0,10) is exact
  dob: u.dob instanceof Date ? u.dob.toISOString().slice(0, 10) : String(u.dob || '').slice(0, 10),
  anniversaryDate:
    u.anniversaryDate instanceof Date
      ? u.anniversaryDate.toISOString().slice(0, 10)
      : u.anniversaryDate
      ? String(u.anniversaryDate).slice(0, 10)
      : '',
  email: u.email,
  phone: u.phone || '',
  gender: u.gender || 'Prefer not to say',
  city: u.city || '',
  occupation: u.occupation || '',
  bio: u.bio || '',
  role: u.role || 'user',
  status: u.status || 'active',
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt
});

/**
 * Converts a YYYY-MM-DD string into a UTC midnight Date for Prisma @db.Date columns.
 */
const toPrismaDate = (isoDate) => new Date(`${String(isoDate).slice(0, 10)}T00:00:00.000Z`);

// ============================================================================
// AUTH SERVICE OPERATIONS (PRISMA ORM)
// ============================================================================

export async function registerUser({
  firstName,
  lastName,
  dob,
  email,
  password,
  phone = '',
  gender = 'Prefer not to say',
  city = '',
  occupation = '',
  role = 'user'
}) {
  const normalizedEmail = String(email).trim().toLowerCase();

  // Case-insensitive email lookup using Prisma
  const existing = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
    select: { id: true }
  });

  if (existing) {
    const err = new Error('An account with this email already exists.');
    err.statusCode = 409;
    throw err;
  }

  const passwordHash = hashPassword(password);
  const safeRole = role === 'admin' ? 'admin' : 'user';

  const created = await prisma.user.create({
    data: {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      dob: toPrismaDate(dob),
      email: normalizedEmail,
      passwordHash,
      phone: String(phone || '').trim(),
      gender: gender || 'Prefer not to say',
      city: String(city || '').trim(),
      occupation: String(occupation || '').trim(),
      role: safeRole,
      status: 'active',
      lastLoginAt: new Date()
    }
  });

  const user = mapUserRow(created);
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  return { user, token };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();

  const row = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } }
  });

  if (!row) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  if (row.status !== 'active') {
    const err = new Error(`Account is currently ${row.status}. Please contact an administrator.`);
    err.statusCode = 403;
    throw err;
  }

  const valid = verifyPassword(password, row.passwordHash);
  if (!valid) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  const updated = await prisma.user.update({
    where: { id: row.id },
    data: { lastLoginAt: new Date() }
  });

  const user = mapUserRow(updated);
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  return { user, token };
}

export async function getUserById(id) {
  const row = await prisma.user.findUnique({
    where: { id: Number(id) }
  });
  return row ? mapUserRow(row) : null;
}

export async function getAllUsersForAdmin() {
  const rows = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' }
  });
  return rows.map(mapUserRow);
}

export async function updateUserByAdmin(id, { role, status }) {
  try {
    const updated = await prisma.user.update({
      where: { id: Number(id) },
      data: {
        ...(role !== undefined && { role }),
        ...(status !== undefined && { status })
      }
    });
    return mapUserRow(updated);
  } catch (err) {
    // P2025 is Prisma's standard "Record to update not found" error code
    if (err.code === 'P2025') {
      const notFound = new Error('User not found.');
      notFound.statusCode = 404;
      throw notFound;
    }
    throw err;
  }
}