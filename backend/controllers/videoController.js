import { prisma } from '../prisma.js';

/**
 * GET /api/video/config
 * Returns WebRTC ICE server configuration and service entitlements.
 * Structured so future role-based access, subscription tiers, and custom
 * TURN servers can be controlled centrally from the backend.
 */
export async function getVideoServiceConfig(req, res) {
  try {
    const role = req.user?.role || 'user';

    // Default free Google STUN servers (can be extended with TURN via env vars)
    const iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];

    if (process.env.TURN_SERVER_URL) {
      iceServers.push({
        urls: process.env.TURN_SERVER_URL,
        username: process.env.TURN_SERVER_USERNAME || '',
        credential: process.env.TURN_SERVER_CREDENTIAL || ''
      });
    }

    res.json({
      service: 'video_call',
      enabled: true,
      namespace: '/video',
      entitlements: {
        role,
        plan: 'free',
        allowVideo: true,
        allowAudio: true,
        allowScreenShare: true,
        maxCallMinutes: role === 'admin' ? 0 : 60 // 0 = unlimited
      },
      iceServers
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * GET /api/video/contacts
 * Lists active members reachable in the Video Call service.
 */
export async function listVideoContacts(req, res) {
  try {
    const uid = Number(req.user.id);
    const users = await prisma.user.findMany({
      where: {
        id: { not: uid },
        status: 'active'
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        city: true,
        occupation: true,
        role: true
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
    });

    res.json(
      users.map((u) => ({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        fullName: `${u.firstName} ${u.lastName}`.trim(),
        email: u.email,
        city: u.city || '',
        occupation: u.occupation || '',
        role: u.role || 'user'
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}