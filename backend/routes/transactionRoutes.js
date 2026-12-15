import { Router } from 'express';
import * as transactionController from '../controllers/transactionController.js';

const router = Router();

router.get('/', transactionController.listTransactions);
router.get('/summary', transactionController.getSummary);
router.post('/', transactionController.createTransaction);
router.patch('/:id', transactionController.updateTransaction);
router.delete('/:id', transactionController.deleteTransaction);

export default router;