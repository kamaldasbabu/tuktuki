import * as authService from '../services/authService.js';


/**
 * POST /api/auth/register
 */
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

/**
 * POST /api/auth/login
 * Accepts only email and password.
 */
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

/**
 * GET /api/auth/me
 */
export async function me(req, res) {
  try {
    const user = await authService.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * GET /api/auth/admin/users
 */
export async function listUsers(_req, res) {
  try {
    const users = await authService.getAllUsersForAdmin();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * PATCH /api/auth/admin/users/:id
 */
export async function updateUserAdmin(req, res) {
  try {
    const { role, status } = req.body || {};
    const updated = await authService.updateUserByAdmin(req.params.id, { role, status });
    res.json(updated);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
}