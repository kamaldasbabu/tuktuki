import * as settingService from '../services/settingService.js';

export async function getSettings(req, res) {
  try {
    const settings = await settingService.getAllSettings(req.user.id);
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function updateSetting(req, res) {
  try {
    const updated = await settingService.upsertSetting(req.user.id, req.params.key, req.body?.value);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function updateProfile(req, res) {
  try {
    const { firstName, lastName, dob } = req.body || {};
    if (firstName !== undefined && !String(firstName).trim()) {
      return res.status(400).json({ error: 'First name cannot be empty.' });
    }
    if (lastName !== undefined && !String(lastName).trim()) {
      return res.status(400).json({ error: 'Last name cannot be empty.' });
    }
    if (dob !== undefined && !dob) {
      return res.status(400).json({ error: 'Date of birth cannot be empty.' });
    }

    const updatedUser = await settingService.updateUserProfile(req.user.id, req.body || {});
    res.json({ user: updatedUser });
  } catch (err) {
    console.error('PATCH /api/settings/profile failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}