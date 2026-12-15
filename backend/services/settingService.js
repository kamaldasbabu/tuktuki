import { prisma } from '../prisma.js';

// ============================================================================
// HELPERS
// ============================================================================

const toPrismaDate = (isoDate) => new Date(`${String(isoDate).slice(0, 10)}T00:00:00.000Z`);

const toPrismaDateOrNull = (isoDate) => {
  if (!isoDate) return null;
  const clean = String(isoDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  return new Date(`${clean}T00:00:00.000Z`);
};

const mapProfileRow = (u) => ({
  id: u.id,
  firstName: u.firstName,
  lastName: u.lastName,
  fullName: `${u.firstName} ${u.lastName}`.trim(),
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

// ============================================================================
// SETTINGS & PROFILE SERVICE OPERATIONS (PRISMA ORM)
// ============================================================================

export async function getAllSettings(userId) {
  const rows = await prisma.userSetting.findMany({
    where: { userId: Number(userId) }
  });

  const out = {
    monthly_budget: 45000,
    font_family: 'inter',
    font_size: 'base'
  };

  rows.forEach((r) => {
    out[r.key] = r.value;
  });

  return out;
}

export async function upsertSetting(userId, key, value) {
  const uid = Number(userId);
  const cleanKey = String(key).trim();

  // Uses Prisma composite primary key `userId_key` for atomic upsert
  return prisma.userSetting.upsert({
    where: {
      userId_key: {
        userId: uid,
        key: cleanKey
      }
    },
    update: {
      value
    },
    create: {
      userId: uid,
      key: cleanKey,
      value
    }
  });
}

export async function updateUserProfile(userId, payload) {
  const uid = Number(userId);
  const {
    firstName,
    lastName,
    dob,
    anniversaryDate,
    phone,
    gender,
    city,
    occupation,
    bio
  } = payload;

  try {
    const updated = await prisma.user.update({
      where: { id: uid },
      data: {
        ...(firstName !== undefined && String(firstName).trim() && {
          firstName: String(firstName).trim()
        }),
        ...(lastName !== undefined && String(lastName).trim() && {
          lastName: String(lastName).trim()
        }),
        ...(dob !== undefined && dob && { dob: toPrismaDate(dob) }),
        ...(anniversaryDate !== undefined && {
          anniversaryDate: toPrismaDateOrNull(anniversaryDate)
        }),
        ...(phone !== undefined && { phone: String(phone || '').trim() }),
        ...(gender !== undefined && { gender: String(gender || 'Prefer not to say').trim() }),
        ...(city !== undefined && { city: String(city || '').trim() }),
        ...(occupation !== undefined && { occupation: String(occupation || '').trim() }),
        ...(bio !== undefined && { bio: String(bio || '').trim() })
      }
    });

    return mapProfileRow(updated);
  } catch (err) {
    if (err.code === 'P2025') {
      const notFound = new Error('User profile not found.');
      notFound.statusCode = 404;
      throw notFound;
    }
    throw err;
  }
}