import { Router } from 'express';
import * as goalController from '../controllers/goalController.js';

const router = Router();

router.get('/', goalController.listGoals);
router.post('/', goalController.createGoal);
router.patch('/:id', goalController.updateGoal);
router.delete('/:id', goalController.deleteGoal);

export default router;