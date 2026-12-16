import * as chatService from '../services/chatService.js';

export async function listContacts(req, res) {
  try {
    const contacts = await chatService.getContactsWithSummary(req.user.id);
    res.json(contacts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getMessages(req, res) {
  try {
    const result = await chatService.getConversationMessages(
      req.user.id,
      req.params.peerId,
      req.query.limit,
      req.query.beforeId
    );
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function sendMessage(req, res) {
  try {
    const senderId = Number(req.user.id);
    const receiverId = Number(req.params.peerId);
    const saved = await chatService.saveMessage(senderId, receiverId, req.body?.content);

    // Broadcast in real time if Socket.IO is active
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${receiverId}`).emit('chat:message', saved);
      io.to(`user:${senderId}`).emit('chat:message', saved);
    }

    res.status(201).json(saved);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function markRead(req, res) {
  try {
    const readerId = Number(req.user.id);
    const peerId = Number(req.params.peerId);
    const result = await chatService.markConversationRead(readerId, peerId);

    const io = req.app.get('io');
    if (io && result.updatedCount > 0) {
      io.to(`user:${peerId}`).emit('chat:read_receipt', {
        readerId,
        readAt: result.readAt
      });
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function unreadCount(req, res) {
  try {
    const data = await chatService.getTotalUnreadCount(req.user.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}