import { Router } from 'express';
import * as settingController from '../controllers/settingController.js';

const router = Router();

router.get('/', settingController.getSettings);
router.put('/:key', settingController.updateSetting);

export default router;