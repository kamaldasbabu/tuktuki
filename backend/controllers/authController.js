import * as authService from '../services/authService.js';
import * as rbacService from '../services/rbacService.js';

export async function register(req, res) {
  try {
    const {
      firstName,
      lastName,
      dob,
      email,
      password,
      confirmPassword,
      phone,
      gender,
      city,
      occupation,
      role
    } = req.body || {};

    if (!firstName || !String(firstName).trim()) {
      return res.status(400).json({ error: 'First name is required.' });
    }
    if (!lastName || !String(lastName).trim()) {
      return res.status(400).json({ error: 'Last name is required.' });
    }
    if (!dob) {
      return res.status(400).json({ error: 'Date of birth is required.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and confirm password do not match.' });
    }

    const result = await authService.registerUser({
      firstName,
      lastName,
      dob,
      email,
      password,
      phone,
      gender,
      city,
      occupation,
      role
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('Register error:', err.message);
    res.status(err.statusCode || 500).json({ error: err.message || 'Registration failed.' });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body || {};
    if (!email || !String(email).trim()) {
      return res.status(400).json({ error: 'Email is required.' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Password is required.' });
    }

    const result = await authService.loginUser({ email, password });
    res.json(result);
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(err.statusCode || 500).json({ error: err.message || 'Login failed.' });
  }
}

export async function me(req, res) {
  try {
    const user = await authService.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// ============================================================================
// SUBSCRIPTION PLANS & SELF-SERVICE PLAN SWITCHING
// ============================================================================

export async function listPlans(_req, res) {
  try {
    const plans = await rbacService.getAllSubscriptionPlans();
    res.json({
      plans,
      serviceCatalog: rbacService.SERVICE_CATALOG
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function selectSubscriptionPlan(req, res) {
  try {
    const { planId } = req.body || {};
    if (!planId) return res.status(400).json({ error: 'planId is required.' });

    const plans = await rbacService.getAllSubscriptionPlans();
    const targetPlan = plans.find((p) => p.id === String(planId));
    const isPaid = targetPlan && Number(targetPlan.priceMonthly) > 0;

    // All plans are free for now — still assign the plan so users keep full access
    // When billing is enabled later, trigger your payment gateway here before changing plan.
    const updatedUser = await authService.changeOwnSubscription(req.user.id, planId);
    res.json({
      user: updatedUser,
      billingEnabled: false,
      message: isPaid
        ? `All plans are free for now! You have been granted ${targetPlan.name} at ₹0/mo — pricing will be enabled later.`
        : `Switched to ${targetPlan?.name || planId}.`
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

// ============================================================================
// ADMIN / SUPER ADMIN / GOD GOVERNANCE ENDPOINTS
// ============================================================================

export async function listUsers(_req, res) {
  try {
    const users = await authService.getAllUsersForAdmin();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function updateUserAdmin(req, res) {
  try {
    const updated = await authService.updateUserGovernance(req.user, req.params.id, req.body || {});
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${updated.id}`).emit('governance:updated', {
        scope: 'user',
        userId: updated.id,
        at: new Date().toISOString()
      });
    }
    res.json(updated);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}

export async function getGovernanceOverview(_req, res) {
  try {
    const overview = await authService.getSystemGovernanceOverview();
    res.json({
      ...overview,
      serviceCatalog: rbacService.SERVICE_CATALOG,
      roleLevels: rbacService.ROLE_LEVELS
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function updatePlanConfig(req, res) {
  try {
    const updated = await rbacService.updateSubscriptionPlan(req.params.planId, req.body || {});
    const io = req.app.get('io');
    if (io) {
      io.emit('governance:updated', {
        scope: 'plan',
        planId: updated.id,
        at: new Date().toISOString()
      });
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function updateGlobalServices(req, res) {
  try {
    const updated = await rbacService.updateGlobalServiceFlags(req.body || {});
    const io = req.app.get('io');
    if (io) {
      io.emit('governance:updated', {
        scope: 'global',
        globalServices: updated,
        at: new Date().toISOString()
      });
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}