import * as taskService from '../services/taskService.js';

export async function listTasks(req, res) {
  try {
    const tasks = await taskService.getAllTasks(req.user.id);
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createTask(req, res) {
  try {
    const { name } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Task name is required' });
    }
    const created = await taskService.createTask(req.user.id, req.body);
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/tasks failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function updateTask(req, res) {
  try {
    const updated = await taskService.updateTask(req.user.id, req.params.id, req.body || {});
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/tasks/:id failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function deleteTask(req, res) {
  try {
    const result = await taskService.deleteTask(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}