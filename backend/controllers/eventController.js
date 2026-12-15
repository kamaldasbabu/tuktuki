import * as eventService from '../services/eventService.js';

export async function listEvents(req, res) {
  try {
    const events = await eventService.getAllEvents(req.user.id);
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createEvent(req, res) {
  try {
    const { title } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Event title is required' });
    }
    const created = await eventService.createEvent(req.user.id, req.body);
    res.status(201).json(created);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function updateEvent(req, res) {
  try {
    const updated = await eventService.updateEvent(req.user.id, req.params.id, req.body || {});
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/events/:id failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function deleteEvent(req, res) {
  try {
    const result = await eventService.deleteEvent(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}