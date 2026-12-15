import { Router } from 'express';
import * as settingController from '../controllers/settingController.js';

const router = Router();

router.get('/', settingController.getSettings);
router.patch('/profile', settingController.updateProfile);
router.put('/:key', settingController.updateSetting);

export default router;