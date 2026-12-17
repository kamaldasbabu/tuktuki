import { prisma } from '../prisma.js';

// ============================================================================
// HELPERS
// ============================================================================

const normalizePair = (a, b) => {
  const x = Number(a);
  const y = Number(b);
  return { x, y };
};

/**
 * Finds any connection record between two users regardless of direction.
 */
export async function findConnectionBetween(userAId, userBId) {
  const { x, y } = normalizePair(userAId, userBId);
  return prisma.userConnection.findFirst({
    where: {
      OR: [
        { requesterId: x, addresseeId: y },
        { requesterId: y, addresseeId: x }
      ]
    }
  });
}

/**
 * Checks if two users are currently allowed to chat or video call.
 * Returns { allowed: boolean, reason?: string, connection?: object }
 */
export async function canUsersCommunicate(userAId, userBId) {
  const conn = await findConnectionBetween(userAId, userBId);
  if (!conn) {
    return {
      allowed: false,
      reason: 'Connection required. Send a connection request and wait for approval first.'
    };
  }
  if (conn.status === 'blocked') {
    return {
      allowed: false,
      reason: 'Communication is unavailable because this user is blocked.'
    };
  }
  if (conn.status !== 'accepted') {
    return {
      allowed: false,
      reason: 'Connection request is still pending approval.'
    };
  }
  return { allowed: true, connection: conn };
}

/**
 * Returns the list of userIds that are actively connected (`accepted`) to currentUserId.
 */
export async function getAcceptedPeerIds(currentUserId) {
  const uid = Number(currentUserId);
  const rows = await prisma.userConnection.findMany({
    where: {
      status: 'accepted',
      OR: [{ requesterId: uid }, { addresseeId: uid }]
    },
    select: { requesterId: true, addresseeId: true }
  });
  return rows.map((r) => (r.requesterId === uid ? r.addresseeId : r.requesterId));
}

// ============================================================================
// CONNECTION DIRECTORY & STATE LISTS
// ============================================================================

/**
 * Returns all active users categorized into:
 *   - accepted: Connected users (can chat & call)
 *   - incoming: Pending requests sent TO me
 *   - outgoing: Pending requests sent BY me
 *   - blocked: Users I blocked (can unblock)
 *   - discover: Users with no connection yet (can send request)
 */
export async function getConnectionsDashboard(currentUserId) {
  const uid = Number(currentUserId);

  const [allUsers, myConnections] = await Promise.all([
    prisma.user.findMany({
      where: { id: { not: uid }, status: 'active' },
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
    }),
    prisma.userConnection.findMany({
      where: {
        OR: [{ requesterId: uid }, { addresseeId: uid }]
      }
    })
  ]);

  const connByPeerId = new Map();
  for (const c of myConnections) {
    const peerId = c.requesterId === uid ? c.addresseeId : c.requesterId;
    connByPeerId.set(peerId, c);
  }

  const accepted = [];
  const incoming = [];
  const outgoing = [];
  const blocked = [];
  const discover = [];

  for (const u of allUsers) {
    const conn = connByPeerId.get(u.id);
    const base = {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      fullName: `${u.firstName} ${u.lastName}`.trim(),
      email: u.email,
      city: u.city || '',
      occupation: u.occupation || '',
      role: u.role || 'user',
      connectionId: conn?.id || null
    };

    if (!conn) {
      discover.push({ ...base, connectionStatus: 'none' });
      continue;
    }

    if (conn.status === 'accepted') {
      accepted.push({ ...base, connectionStatus: 'accepted' });
    } else if (conn.status === 'pending') {
      if (conn.addresseeId === uid) {
        incoming.push({ ...base, connectionStatus: 'incoming', requestedAt: conn.createdAt });
      } else {
        outgoing.push({ ...base, connectionStatus: 'outgoing', requestedAt: conn.createdAt });
      }
    } else if (conn.status === 'blocked') {
      // Only show in MY blocked list if I am the one who blocked them
      if (Number(conn.blockedById) === uid) {
        blocked.push({ ...base, connectionStatus: 'blocked', blockedByMe: true });
      }
    }
  }

  return {
    accepted,
    incoming,
    outgoing,
    blocked,
    discover,
    counts: {
      accepted: accepted.length,
      incoming: incoming.length,
      outgoing: outgoing.length,
      blocked: blocked.length,
      discover: discover.length
    }
  };
}

// ============================================================================
// CONNECTION MUTATIONS
// ============================================================================

export async function sendConnectionRequest(requesterId, targetUserId) {
  const rid = Number(requesterId);
  const tid = Number(targetUserId);
  if (!tid || rid === tid) {
    const err = new Error('Invalid target user.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await findConnectionBetween(rid, tid);
  if (existing) {
    if (existing.status === 'accepted') {
      const err = new Error('You are already connected with this user.');
      err.statusCode = 409;
      throw err;
    }
    if (existing.status === 'pending') {
      const err = new Error('A connection request is already pending.');
      err.statusCode = 409;
      throw err;
    }
    if (existing.status === 'blocked') {
      const err = new Error('Cannot send a request to a blocked user.');
      err.statusCode = 403;
      throw err;
    }
  }

  return prisma.userConnection.create({
    data: {
      requesterId: rid,
      addresseeId: tid,
      status: 'pending'
    }
  });
}

export async function respondToConnectionRequest(currentUserId, peerId, action) {
  const uid = Number(currentUserId);
  const pid = Number(peerId);
  const conn = await findConnectionBetween(uid, pid);

  if (!conn || conn.status !== 'pending' || conn.addresseeId !== uid) {
    const err = new Error('No pending incoming request found from this user.');
    err.statusCode = 404;
    throw err;
  }

  if (action === 'accept') {
    return prisma.userConnection.update({
      where: { id: conn.id },
      data: { status: 'accepted' }
    });
  }

  // Decline / reject deletes the pending record so they can re-request later if needed
  await prisma.userConnection.delete({ where: { id: conn.id } });
  return { deleted: true, action: 'declined' };
}

export async function removeOrCancelConnection(currentUserId, peerId) {
  const uid = Number(currentUserId);
  const pid = Number(peerId);
  const conn = await findConnectionBetween(uid, pid);
  if (!conn) return { deleted: true };

  if (conn.status === 'blocked' && Number(conn.blockedById) !== uid) {
    const err = new Error('Only the user who blocked can remove this block.');
    err.statusCode = 403;
    throw err;
  }

  await prisma.userConnection.delete({ where: { id: conn.id } });
  return { deleted: true };
}

export async function blockUser(currentUserId, targetUserId) {
  const uid = Number(currentUserId);
  const tid = Number(targetUserId);
  if (!tid || uid === tid) {
    const err = new Error('Invalid user to block.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await findConnectionBetween(uid, tid);
  if (existing) {
    return prisma.userConnection.update({
      where: { id: existing.id },
      data: {
        status: 'blocked',
        blockedById: uid
      }
    });
  }

  return prisma.userConnection.create({
    data: {
      requesterId: uid,
      addresseeId: tid,
      status: 'blocked',
      blockedById: uid
    }
  });
}

export async function unblockUser(currentUserId, targetUserId) {
  const uid = Number(currentUserId);
  const tid = Number(targetUserId);
  const existing = await findConnectionBetween(uid, tid);

  if (!existing || existing.status !== 'blocked') {
    return { unblocked: true };
  }
  if (Number(existing.blockedById) !== uid) {
    const err = new Error('You cannot unblock a block initiated by the other user.');
    err.statusCode = 403;
    throw err;
  }

  await prisma.userConnection.delete({ where: { id: existing.id } });
  return { unblocked: true };
}