import { Router } from 'express';
import * as videoController from '../controllers/videoController.js';

const router = Router();

router.get('/config', videoController.getVideoServiceConfig);
router.get('/contacts', videoController.listVideoContacts);

export default router;