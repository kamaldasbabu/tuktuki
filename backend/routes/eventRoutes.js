import { Router } from 'express';
import * as eventController from '../controllers/eventController.js';

const router = Router();

router.get('/', eventController.listEvents);
router.post('/', eventController.createEvent);
router.patch('/:id', eventController.updateEvent);
router.delete('/:id', eventController.deleteEvent);

export default router;