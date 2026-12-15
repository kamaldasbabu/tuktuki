import * as transactionService from '../services/transactionService.js';

export async function listTransactions(req, res) {
  try {
    const txns = await transactionService.getAllTransactions(req.user.id);
    res.json(txns);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getSummary(req, res) {
  try {
    const summary = await transactionService.getTransactionSummary(
      req.user.id,
      req.query.month
    );
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createTransaction(req, res) {
  try {
    const { type, amount, category } = req.body || {};
    if (!type || !['income', 'expense'].includes(type)) {
      return res.status(400).json({ error: 'Transaction type must be income or expense' });
    }
    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }
    if (!category || !String(category).trim()) {
      return res.status(400).json({ error: 'Category is required' });
    }

    const created = await transactionService.createTransaction(req.user.id, req.body);
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/transactions failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function updateTransaction(req, res) {
  try {
    const updated = await transactionService.updateTransaction(
      req.user.id,
      req.params.id,
      req.body || {}
    );
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/transactions/:id failed:', err);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function deleteTransaction(req, res) {
  try {
    const result = await transactionService.deleteTransaction(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}