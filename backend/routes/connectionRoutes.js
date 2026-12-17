import { Router } from 'express';
import * as connectionController from '../controllers/connectionController.js';

const router = Router();

router.get('/', connectionController.getConnections);
router.post('/request/:peerId', connectionController.sendRequest);
router.patch('/respond/:peerId', connectionController.respondRequest);
router.delete('/:peerId', connectionController.removeConnection);
router.post('/block/:peerId', connectionController.block);
router.post('/unblock/:peerId', connectionController.unblock);

export default router;