import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Calendar,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Phone,
  MapPin,
  Briefcase,
  ShieldCheck,
  Sparkles,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
  UserCheck
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// PASSWORD STRENGTH HELPER
// ============================================================================

const evaluatePasswordStrength = (pwd) => {
  if (!pwd) return { score: 0, label: '', color: 'bg-stone-200 dark:bg-stone-700' };
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (pwd.length >= 10) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd) || /[^A-Za-z0-9]/.test(pwd)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-sky-500' };
  return { score: 4, label: 'Strong', color: 'bg-emerald-500' };
};

// ============================================================================
// REGISTER PAGE COMPONENT
// ============================================================================

export default function RegisterPage({
  onAuthSuccess,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  darkMode = false,
  setDarkMode
}) {
  const navigate = useNavigate();

  // Required Account Fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Admin Panel Directory Profile Fields
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('Prefer not to say');
  const [city, setCity] = useState('');
  const [occupation, setOccupation] = useState('');
  const [role, setRole] = useState('user');
  const [plans, setPlans] = useState([]);
 

  React.useEffect(() => {
    api
      .getSubscriptionPlans()
      .then((res) => {
        if (Array.isArray(res?.plans)) setPlans(res.plans);
      })
      .catch(() => {});
  }, []);

  // UI Control States
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!firstName.trim() || !lastName.trim()) {
      setError('First name and last name are required.');
      return;
    }
    if (!dob) {
      setError('Date of birth is required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    try {
      setLoading(true);
      const data = await api.register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        dob,
        email: email.trim(),
        password,
        confirmPassword,
        phone: phone.trim(),
        gender,
        city: city.trim(),
        occupation: occupation.trim(),
        role
      });

      localStorage.setItem('lifelog_token', data.token);
      localStorage.setItem('lifelog_user', JSON.stringify(data.user));
      if (onAuthSuccess) onAuthSuccess(data);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 py-8 sm:p-6 bg-stone-100 dark:bg-stone-950 text-stone-900 dark:text-stone-100 transition-colors duration-200 relative overflow-hidden">
      {/* Ambient Theme Glow */}
      <div
        aria-hidden="true"
        style={{ background: gradientCSS }}
        className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full opacity-15 blur-3xl"
      />
      <div
        aria-hidden="true"
        style={{ background: gradientCSS }}
        className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full opacity-15 blur-3xl"
      />

      {/* Main Split Card */}
      <div className="relative z-10 w-full max-w-6xl rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* ================= LEFT ONBOARDING PANEL ================= */}
        <div
          style={{ background: gradientCSS }}
          className="lg:col-span-4 p-7 sm:p-9 text-white flex flex-col justify-between relative overflow-hidden"
        >
          <div className="pointer-events-none absolute -right-14 -top-14 w-52 h-52 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -left-12 -bottom-16 w-60 h-60 rounded-full bg-black/10" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20">
              <Sparkles className="w-4 h-4" />
              <span className="font-bold text-sm tracking-tight">LifeLog</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-6 leading-tight">
              Start your personal operating system.
            </h2>
            <p className="text-xs sm:text-sm text-white/85 mt-3 leading-relaxed">
              Create your account in under a minute. Every module—tasks, diary, spend tracker, events, and year planner—is isolated to your profile.
            </p>
          </div>

          {/* Step Checklist */}
          <div className="relative z-10 my-8 space-y-3 hidden lg:block">
            <div className="p-3.5 rounded-2xl bg-white/12 backdrop-blur-xs border border-white/15">
              <p className="text-xs font-bold uppercase tracking-wider text-white/80">Step 1</p>
              <p className="text-sm font-semibold mt-0.5">Personal &amp; Login Credentials</p>
              <p className="text-xs text-white/75 mt-0.5">
                Name, date of birth, email &amp; secure password.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/12 backdrop-blur-xs border border-white/15">
              <p className="text-xs font-bold uppercase tracking-wider text-white/80">Step 2</p>
              <p className="text-sm font-semibold mt-0.5">Directory &amp; Role Setup</p>
              <p className="text-xs text-white/75 mt-0.5">
                Optional contact info and Standard User or Admin access.
              </p>
            </div>
          </div>

          <div className="relative z-10 pt-4 border-t border-white/20 text-xs text-white/85">
            Already registered?{' '}
            <Link to="/login" className="font-bold underline hover:text-white">
              Sign in here
            </Link>
          </div>
        </div>

        {/* ================= RIGHT REGISTRATION FORM PANEL ================= */}
        <div className="lg:col-span-8 p-6 sm:p-9">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h1 className="text-2xl sm:text-2xl font-bold tracking-tight">Create Your Account</h1>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-0.5">
                Fields marked with <span className="text-rose-500 font-bold">*</span> are required.
              </p>
            </div>

            {setDarkMode && (
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors shrink-0"
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {darkMode ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" />
                    <span>Dark</span>
                  </>
                )}
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* ================= SECTION 1: CORE ACCOUNT DETAILS ================= */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-stone-100 dark:border-stone-800">
                <span
                  style={{ background: gradientCSS }}
                  className="w-5 h-5 rounded-full text-white text-[11px] font-bold inline-flex items-center justify-center"
                >
                  1
                </span>
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">
                  Personal &amp; Login Credentials
                </h2>
              </div>

              {/* First & Last Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    First Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="e.g. Arnab"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Last Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g. Sen"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* DOB & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Date of Birth <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Password Strength Meter */}
                  {password.length > 0 && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((lvl) => (
                          <div
                            key={lvl}
                            className={`h-1 rounded-full transition-colors ${
                              strength.score >= lvl
                                ? strength.color
                                : 'bg-stone-200 dark:bg-stone-700'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-stone-500">
                        {strength.label}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className={`w-full pl-10 pr-10 py-2.5 rounded-xl border bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 transition-all ${
                        passwordsMismatch
                          ? 'border-rose-400 focus:ring-rose-500/50'
                          : passwordsMatch
                          ? 'border-emerald-400 focus:ring-emerald-500/50'
                          : 'border-stone-200 dark:border-stone-700 focus:ring-amber-500/70 focus:border-amber-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPass(!showConfirmPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                      aria-label={showConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {passwordsMatch && (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Passwords match
                    </p>
                  )}
                  {passwordsMismatch && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      Passwords do not match yet
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* ================= SECTION 2: PROFILE & ADMIN DIRECTORY INPUTS ================= */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-stone-100 dark:border-stone-800">
                <span
                  style={{ background: gradientCSS }}
                  className="w-5 h-5 rounded-full text-white text-[11px] font-bold inline-flex items-center justify-center"
                >
                  2
                </span>
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">
                  Profile &amp; Admin Directory Details
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    City / Location
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Kolkata"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    Occupation
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={occupation}
                      onChange={(e) => setOccupation(e.target.value)}
                      placeholder="e.g. Engineer"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70"
                    />
                  </div>
                </div>
              </div>

              {/* Account Role Card Selector */}
              <div>
                <label className="text-xs font-semibold text-stone-600 dark:text-stone-400 block mb-1.5">
                  Account Role
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('user')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      role === 'user'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-amber-400'
                        : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold">Standard User</p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Personal diary, tasks, spend &amp; planner
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('admin')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      role === 'admin'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-amber-400'
                        : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold">Administrator</p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Includes Admin Panel &amp; user management
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Subscription Plans Preview (All Users Get Pro Free For Now) */}
              <div className="pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-400">
                    Plans &amp; Pricing (Pro included free by default)
                  </label>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase">
                    All plans free for now
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(plans.length > 0
                    ? plans
                    : [
                        { id: 'free', name: 'Free Starter', priceMonthly: 0 },
                        { id: 'pro', name: 'Pro Personal OS', priceMonthly: 299 },
                        { id: 'enterprise', name: 'Enterprise', priceMonthly: 999 }
                      ]
                  ).map((p) => {
                    const isDefaultPro = p.id === 'pro';
                    return (
                      <div
                        key={p.id}
                        className={`p-3 rounded-2xl border text-xs ${
                          isDefaultPro
                            ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-amber-400'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold truncate">{p.name}</span>
                          {isDefaultPro && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-bold uppercase shrink-0">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span
                            className={`font-extrabold ${
                              Number(p.priceMonthly) > 0
                                ? 'line-through text-stone-400'
                                : 'text-stone-900 dark:text-stone-100'
                            }`}
                          >
                            ₹{p.priceMonthly}
                          </span>
                          {Number(p.priceMonthly) > 0 && (
                            <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                              ₹0
                            </span>
                          )}
                          <span className="text-[10px] text-stone-500">/mo</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>


            {/* Submit & Footer */}
            <div className="pt-2 space-y-3">
              <button
                type="submit"
                disabled={loading}
                style={{ background: gradientCSS }}
                className="w-full py-3 rounded-xl text-white text-sm font-semibold shadow-md hover:opacity-95 active:scale-[0.99] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? 'Creating your workspace...' : 'Create Account'}</span>
              </button>

              <p className="text-center text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Sign in here →
                </Link>
              </p>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}