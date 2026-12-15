import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  LogIn,
  AlertCircle,
  Sun,
  Moon,
  BookOpen,
  Wallet,
  ListTodo,
  Target,
  ShieldCheck
} from 'lucide-react';

// ============================================================================
// FEATURE HIGHLIGHTS FOR LEFT SHOWCASE PANEL
// ============================================================================

const FEATURE_PILLS = [
  { icon: ListTodo, label: 'Smart Tasks & Repeaters' },
  { icon: BookOpen, label: 'Immutable Daily Diary' },
  { icon: Wallet, label: 'Spend & Budget Analyzer' },
  { icon: Target, label: 'Year Planner & Goals' }
];

// ============================================================================
// LOGIN PAGE COMPONENT
// ============================================================================

export default function LoginPage({
  onAuthSuccess,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  darkMode = false,
  setDarkMode
}) {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Login failed. Please check your credentials.');
      }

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
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-stone-100 dark:bg-stone-950 text-stone-900 dark:text-stone-100 transition-colors duration-200 relative overflow-hidden">
      {/* Subtle Ambient Background Glow */}
      <div
        aria-hidden="true"
        style={{ background: gradientCSS }}
        className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-15 blur-3xl"
      />
      <div
        aria-hidden="true"
        style={{ background: gradientCSS }}
        className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full opacity-15 blur-3xl"
      />

      {/* Main Split Card Container */}
      <div className="relative z-10 w-full max-w-5xl rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* ================= LEFT BRAND & FEATURE SHOWCASE ================= */}
        <div
          style={{ background: gradientCSS }}
          className="lg:col-span-5 p-7 sm:p-10 text-white flex flex-col justify-between relative overflow-hidden"
        >
          {/* Decorative Glass Circles */}
          <div className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -left-10 -bottom-14 w-56 h-56 rounded-full bg-black/10" />

          {/* Top Brand Lockup */}
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20">
              <Sparkles className="w-4 h-4" />
              <span className="font-bold text-sm tracking-tight">LifeLog Personal OS</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-6 leading-tight">
              Your entire life, organized in one calm space.
            </h2>
            <p className="text-xs sm:text-sm text-white/85 mt-3 leading-relaxed">
              Capture daily reflections, stay on top of recurring tasks, analyze monthly cashflow, and track annual milestones.
            </p>
          </div>

          {/* Middle Feature List */}
          <div className="relative z-10 my-8 space-y-2.5 hidden sm:block">
            {FEATURE_PILLS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white/12 backdrop-blur-xs border border-white/15 text-xs sm:text-sm font-medium"
                >
                  <Icon className="w-4 h-4 shrink-0 text-white" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>

          {/* Bottom Security Note */}
          <div className="relative z-10 pt-4 border-t border-white/20 flex items-center gap-2 text-xs text-white/85">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Private per-user workspace with encrypted session auth</span>
          </div>
        </div>

        {/* ================= RIGHT LOGIN FORM PANEL ================= */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          {/* Top Utility Row (Theme Toggle) */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2 lg:hidden">
              <div
                style={{ background: gradientCSS }}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
              >
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-bold text-base">LifeLog</span>
            </div>
            <div className="hidden lg:block" />

            {setDarkMode && (
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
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

          {/* Form Heading */}
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Welcome back</h1>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-1">
              Sign in with your registered email and password to continue.
            </p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Email Field */}
            <div>
              <label
                htmlFor="login-email"
                className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 block mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400"
                >
                  Password
                </label>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-11 py-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-sm placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Submit CTA */}
            <button
              type="submit"
              disabled={loading}
              style={{ background: gradientCSS }}
              className="w-full py-3 rounded-xl text-white text-sm font-semibold shadow-md hover:opacity-95 active:scale-[0.99] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-all cursor-pointer mt-2"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Signing in...' : 'Sign In to Workspace'}</span>
            </button>
          </form>

          {/* Divider & Register Link */}
          <div className="mt-7 pt-5 border-t border-stone-100 dark:border-stone-800 text-center">
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              New to LifeLog?{' '}
              <Link
                to="/register"
                className="font-semibold text-amber-600 dark:text-amber-400 hover:underline"
              >
                Create your free account →
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}