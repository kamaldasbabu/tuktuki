import * as connectionService from '../services/connectionService.js';

const notifyPeers = (req, peerId, event = 'connections:updated', payload = {}) => {
  const io = req.app.get('io');
  if (!io) return;
  io.to(`user:${Number(req.user.id)}`).emit(event, payload);
  if (peerId) io.to(`user:${Number(peerId)}`).emit(event, payload);
};

export async function getConnections(req, res) {
  try {
    const data = await connectionService.getConnectionsDashboard(req.user.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function sendRequest(req, res) {
  try {
    const peerId = Number(req.params.peerId);
    const created = await connectionService.sendConnectionRequest(req.user.id, peerId);
    notifyPeers(req, peerId, 'connections:updated', { type: 'request_sent', fromId: req.user.id });
    res.status(201).json(created);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function respondRequest(req, res) {
  try {
    const peerId = Number(req.params.peerId);
    const action = req.body?.action === 'accept' ? 'accept' : 'decline';
    const result = await connectionService.respondToConnectionRequest(req.user.id, peerId, action);
    notifyPeers(req, peerId, 'connections:updated', { type: action, fromId: req.user.id });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function removeConnection(req, res) {
  try {
    const peerId = Number(req.params.peerId);
    const result = await connectionService.removeOrCancelConnection(req.user.id, peerId);
    notifyPeers(req, peerId, 'connections:updated', { type: 'removed', fromId: req.user.id });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function block(req, res) {
  try {
    const peerId = Number(req.params.peerId);
    const result = await connectionService.blockUser(req.user.id, peerId);
    notifyPeers(req, peerId, 'connections:updated', { type: 'blocked', fromId: req.user.id });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function unblock(req, res) {
  try {
    const peerId = Number(req.params.peerId);
    const result = await connectionService.unblockUser(req.user.id, peerId);
    notifyPeers(req, peerId, 'connections:updated', { type: 'unblocked', fromId: req.user.id });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}