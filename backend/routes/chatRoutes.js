import { Router } from 'express';
import * as chatController from '../controllers/chatController.js';

const router = Router();

router.get('/contacts', chatController.listContacts);
router.get('/unread-count', chatController.unreadCount);
router.get('/messages/:peerId', chatController.getMessages);
router.post('/messages/:peerId', chatController.sendMessage);
router.patch('/read/:peerId', chatController.markRead);

export default router;