import crypto from 'crypto';
import { pool } from '../db.js';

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
// ROW MAPPER (Never exposes password_hash)
// ============================================================================

const mapUserRow = (r) => ({
  id: r.id,
  firstName: r.first_name,
  lastName: r.last_name,
  fullName: `${r.first_name} ${r.last_name}`.trim(),
  dob: r.dob ? String(r.dob).slice(0, 10) : '',
  email: r.email,
  phone: r.phone || '',
  gender: r.gender || 'Prefer not to say',
  city: r.city || '',
  occupation: r.occupation || '',
  role: r.role || 'user',
  status: r.status || 'active',
  lastLoginAt: r.last_login_at,
  createdAt: r.created_at
});

// ============================================================================
// AUTH SERVICE OPERATIONS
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

  const existing = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
  if (existing.rows.length > 0) {
    const err = new Error('An account with this email already exists.');
    err.statusCode = 409;
    throw err;
  }

  const passwordHash = hashPassword(password);
  const safeRole = role === 'admin' ? 'admin' : 'user';

  const { rows } = await pool.query(
    `INSERT INTO users
      (first_name, last_name, dob, email, password_hash, phone, gender, city, occupation, role, status, last_login_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'active',NOW())
     RETURNING *`,
    [
      firstName.trim(),
      lastName.trim(),
      dob,
      normalizedEmail,
      passwordHash,
      String(phone || '').trim(),
      gender || 'Prefer not to say',
      String(city || '').trim(),
      String(occupation || '').trim(),
      safeRole
    ]
  );

  const user = mapUserRow(rows[0]);
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  return { user, token };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const { rows } = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [normalizedEmail]);

  if (!rows.length) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  const row = rows[0];
  if (row.status !== 'active') {
    const err = new Error(`Account is currently ${row.status}. Please contact an administrator.`);
    err.statusCode = 403;
    throw err;
  }

  const valid = verifyPassword(password, row.password_hash);
  if (!valid) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  const updated = await pool.query(
    'UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *',
    [row.id]
  );

  const user = mapUserRow(updated.rows[0]);
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  return { user, token };
}

export async function getUserById(id) {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
  if (!rows.length) return null;
  return mapUserRow(rows[0]);
}

export async function getAllUsersForAdmin() {
  const { rows } = await pool.query('SELECT * FROM users ORDER BY created_at DESC');
  return rows.map(mapUserRow);
}

export async function updateUserByAdmin(id, { role, status }) {
  const { rows } = await pool.query(
    `UPDATE users
     SET role = COALESCE($1, role),
         status = COALESCE($2, status),
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [role ?? null, status ?? null, id]
  );
  if (!rows.length) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }
  return mapUserRow(rows[0]);
}