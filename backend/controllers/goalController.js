import * as goalService from '../services/goalService.js';

export async function listGoals(req, res) {
  try {
    const goals = await goalService.getAllGoals(req.user.id);
    res.json(goals);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createGoal(req, res) {
  try {
    const { title } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Planner goal title is required' });
    }
    const created = await goalService.createGoal(req.user.id, req.body);
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/goals failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function updateGoal(req, res) {
  try {
    const updated = await goalService.updateGoal(req.user.id, req.params.id, req.body || {});
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/goals/:id failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function deleteGoal(req, res) {
  try {
    const result = await goalService.deleteGoal(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}