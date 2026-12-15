import { Router } from 'express';
import * as diaryController from '../controllers/diaryController.js';

const router = Router();

router.get('/', diaryController.listDiary);
router.post('/', diaryController.createDiary);
router.patch('/:id', diaryController.updateDiary);
router.delete('/:id', diaryController.deleteDiary);

export default router;