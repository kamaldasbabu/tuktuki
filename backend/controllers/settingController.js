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