import { prisma } from '../prisma.js';
import { resolveUserEntitlements } from '../services/rbacService.js';
import { getAcceptedPeerIds } from '../services/connectionService.js';
/**
 * GET /api/video/config
 * Resolves live subscription & custom-service entitlements for Video & Audio Calls.
 */
export async function getVideoServiceConfig(req, res) {
  try {
    const entitlements = await resolveUserEntitlements(req.user);
    const allowVideoCall = Boolean(entitlements.services?.video_call);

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
      enabled: allowVideoCall,
      namespace: '/video',
      entitlements: {
        role: entitlements.role,
        plan: entitlements.planId,
        planName: entitlements.planName,
        allowVideo: allowVideoCall,
        allowAudio: allowVideoCall,
        allowScreenShare: allowVideoCall && Boolean(entitlements.limits?.allowScreenShare),
        maxCallMinutes: Number(entitlements.limits?.maxVideoMinutes ?? 0)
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
    const acceptedPeerIds = await getAcceptedPeerIds(uid);
    if (acceptedPeerIds.length === 0) return res.json([]);

    const users = await prisma.user.findMany({
      where: {
        id: { in: acceptedPeerIds },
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