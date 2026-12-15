import * as diaryService from '../services/diaryService.js';

export async function listDiary(req, res) {
  try {
    const entries = await diaryService.getAllDiaryEntries(req.user.id);
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createDiary(req, res) {
  try {
    const { title, subject, content, shouldNotDone, missedTodo } = req.body || {};
    const finalSubject = (subject || title || '').trim();

    if (!finalSubject) {
      return res.status(400).json({ error: 'Subject is required' });
    }
    if (!String(content || '').trim()) {
      return res.status(400).json({ error: 'Diary content is required' });
    }
    if (!String(shouldNotDone || '').trim()) {
      return res.status(400).json({ error: '"Which I should not do, but done" is mandatory' });
    }
    if (!String(missedTodo || '').trim()) {
      return res.status(400).json({ error: '"Which needs to be done, but not done" is mandatory' });
    }

    const created = await diaryService.createDiaryEntry(req.user.id, req.body);
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/diary failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function updateDiary(req, res) {
  try {
    const updated = await diaryService.updateDiaryEntry(req.user.id, req.params.id, req.body || {});
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/diary/:id failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function deleteDiary(req, res) {
  try {
    const result = await diaryService.deleteDiaryEntry(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}