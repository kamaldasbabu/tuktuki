import { prisma } from '../prisma.js';
import { getAcceptedPeerIds, canUsersCommunicate } from './connectionService.js';
// ============================================================================
// DTO FORMATTERS
// ============================================================================

const mapMessageRow = (m) => ({
  id: m.id,
  senderId: m.senderId,
  receiverId: m.receiverId,
  content: m.content,
  readAt: m.readAt ? m.readAt.toISOString() : null,
  createdAt: m.createdAt ? m.createdAt.toISOString() : new Date().toISOString()
});

// ============================================================================
// CHAT SERVICE OPERATIONS (PRISMA ORM)
// ============================================================================

/**
 * Lists all active LifeLog users (excluding current user) along with
 * unread message counts and the latest message preview for each conversation.
 */
export async function getContactsWithSummary(currentUserId) {
  const uid = Number(currentUserId);
  const acceptedPeerIds = await getAcceptedPeerIds(uid);
  if (acceptedPeerIds.length === 0) return [];

  const [users, unreadGroups, recentMessages] = await Promise.all([
    prisma.user.findMany({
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
        role: true,
        lastLoginAt: true
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }]
    }),

    prisma.chatMessage.groupBy({
      by: ['senderId'],
      where: {
        receiverId: uid,
        readAt: null
      },
      _count: { id: true }
    }),

    prisma.chatMessage.findMany({
      where: {
        OR: [{ senderId: uid }, { receiverId: uid }]
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 300
    })
  ]);

  const unreadMap = new Map();
  unreadGroups.forEach((g) => {
    unreadMap.set(g.senderId, g._count.id);
  });

  // Find latest message per peer conversation
  const lastMsgMap = new Map();
  for (const msg of recentMessages) {
    const peerId = msg.senderId === uid ? msg.receiverId : msg.senderId;
    if (!lastMsgMap.has(peerId)) {
      lastMsgMap.set(peerId, mapMessageRow(msg));
    }
  }

  return users
    .map((u) => {
      const lastMessage = lastMsgMap.get(u.id) || null;
      return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        fullName: `${u.firstName} ${u.lastName}`.trim(),
        email: u.email,
        city: u.city || '',
        occupation: u.occupation || '',
        role: u.role || 'user',
        unreadCount: unreadMap.get(u.id) || 0,
        lastMessage
      };
    })
    .sort((a, b) => {
      const aTime = a.lastMessage?.createdAt || '';
      const bTime = b.lastMessage?.createdAt || '';
      if (aTime !== bTime) return bTime.localeCompare(aTime);
      return a.fullName.localeCompare(b.fullName);
    });
}

/**
 * Fetches chronological message history between currentUserId and peerId.
 * Defaults to the last 50 messages and supports cursor pagination via `beforeId`.
 */
export async function getConversationMessages(
  currentUserId,
  peerId,
  limit = 50,
  beforeId = null
) {
  const uid = Number(currentUserId);
  const pid = Number(peerId);
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  const cursorId = beforeId ? Number(beforeId) : null;

  const rows = await prisma.chatMessage.findMany({
    where: {
      OR: [
        { senderId: uid, receiverId: pid },
        { senderId: pid, receiverId: uid }
      ],
      ...(cursorId && { id: { lt: cursorId } })
    },
    orderBy: [{ id: 'desc' }],
    // Fetch one extra record to know whether older messages still exist
    take: safeLimit + 1
  });

  const hasMore = rows.length > safeLimit;
  const pageRows = hasMore ? rows.slice(0, safeLimit) : rows;

  // Return oldest -> newest for natural chat scroll order
  return {
    messages: pageRows.reverse().map(mapMessageRow),
    hasMore
  };
}

/**
 * Persists a new chat message in PostgreSQL via Prisma.
 */
export async function saveMessage(senderId, receiverId, content) {
  const sid = Number(senderId);
  const rid = Number(receiverId);
  const cleanText = String(content || '').trim();

  if (!cleanText) {
    const err = new Error('Message content cannot be empty.');
    err.statusCode = 400;
    throw err;
  }
  if (cleanText.length > 4000) {
    const err = new Error('Message cannot exceed 4000 characters.');
    err.statusCode = 400;
    throw err;
  }
  if (!rid || sid === rid) {
    const err = new Error('Invalid recipient selected.');
    err.statusCode = 400;
    throw err;
  }

  const access = await canUsersCommunicate(sid, rid);
  if (!access.allowed) {
    const err = new Error(access.reason);
    err.statusCode = 403;
    throw err;
  }

  const recipient = await prisma.user.findUnique({
    where: { id: rid },
    select: { id: true, status: true }
  });

  if (!recipient || recipient.status !== 'active') {
    const err = new Error('Recipient user is unavailable.');
    err.statusCode = 404;
    throw err;
  }

  const created = await prisma.chatMessage.create({
    data: {
      senderId: sid,
      receiverId: rid,
      content: cleanText
    }
  });

  return mapMessageRow(created);
}

/**
 * Marks all unread messages sent by peerId to readerId as read.
 */
export async function markConversationRead(readerId, peerId) {
  const rid = Number(readerId);
  const pid = Number(peerId);
  const now = new Date();

  const result = await prisma.chatMessage.updateMany({
    where: {
      senderId: pid,
      receiverId: rid,
      readAt: null
    },
    data: {
      readAt: now
    }
  });

  return {
    updatedCount: result.count,
    readAt: now.toISOString()
  };
}

/**
 * Returns total unread message count across all conversations for a user.
 */
export async function getTotalUnreadCount(userId) {
  const count = await prisma.chatMessage.count({
    where: {
      receiverId: Number(userId),
      readAt: null
    }
  });
  return { unreadCount: count };
}