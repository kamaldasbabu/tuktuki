import React, { useState, useEffect } from 'react';
import {
  Crown,
  Check,
  X,
  Sparkles,
  ShieldCheck,
  Loader2,
  Sliders
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// SUBSCRIPTION PLANS & ENTITLEMENTS PAGE
// ============================================================================

export default function SubscriptionPage({
  user,
  setUser,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});

  const [plans, setPlans] = useState([]);
  const [serviceCatalog, setServiceCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [switchingPlanId, setSwitchingPlanId] = useState('');

  const activePlanId = user?.entitlements?.planId || user?.subscriptionPlan || 'free';
  const effectiveServices = user?.entitlements?.services || {};
  const customOverrides = user?.customServices || {};
  const isPrivilegedRole = user?.role === 'super_admin' || user?.role === 'god';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getSubscriptionPlans({ force: true })
      .then((res) => {
        if (cancelled) return;
        setPlans(Array.isArray(res?.plans) ? res.plans : []);
        setServiceCatalog(Array.isArray(res?.serviceCatalog) ? res.serviceCatalog : []);
      })
      .catch((err) => {
        if (!cancelled) toast(`Failed to load plans: ${err.message}`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [toast]);

  const handleSwitchPlan = async (plan) => {
    if (plan.id === activePlanId || switchingPlanId) return;
    try {
      setSwitchingPlanId(plan.id);
      const res = await api.selectSubscriptionPlan(plan.id);
      if (res?.user) {
        localStorage.setItem('lifelog_user', JSON.stringify(res.user));
        if (setUser) setUser(res.user);
      }
      toast(
        res?.message ||
          (Number(plan.priceMonthly) > 0
            ? `All plans are free for now! Enjoy ${plan.name} at ₹0/mo.`
            : `Switched to ${plan.name}!`)
      );
    } catch (err) {
      toast(`Plan switch failed: ${err.message}`);
    } finally {
      setSwitchingPlanId('');
    }
  };

  return (
    <div className="space-y-6">
      {/* ================= CURRENT ENTITLEMENT SUMMARY ================= */}
      <div
        style={{ background: gradientCSS }}
        className="rounded-3xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold uppercase mb-2">
            <Crown className="w-3.5 h-3.5" />
            <span>Subscription &amp; Service Access</span>
          </span>
          <h2 className="text-2xl font-bold tracking-tight">
            {isPrivilegedRole
              ? `${user.role.replace('_', ' ').toUpperCase()} — Full Platform Access`
              : `Current Plan: ${user?.entitlements?.planName || 'Free Starter'}`}
          </h2>
          <p className="text-xs sm:text-sm text-white/85 mt-1">
            Upgrade or switch your plan anytime. Custom service grants configured by an Admin remain active across plans.
          </p>
        </div>

        <div className="px-4 py-2.5 rounded-2xl bg-white/15 backdrop-blur-xs text-xs font-semibold">
          Role: <span className="uppercase font-bold">{user?.role || 'user'}</span>
        </div>
      </div>

      {/* ================= SUBSCRIPTION PLAN CARDS ================= */}
      {loading ? (
        <div className="py-12 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
          <span>Loading subscription tiers...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {plans.map((plan) => {
            const isCurrent = plan.id === activePlanId;
            return (
              <div
                key={plan.id}
                className={`rounded-3xl bg-white dark:bg-stone-900 border p-6 shadow-xs flex flex-col justify-between space-y-5 ${
                  isCurrent
                    ? 'border-amber-500 ring-2 ring-amber-500/30'
                    : 'border-stone-200 dark:border-stone-800'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold">{plan.name}</h3>
                    {isCurrent && (
                      <span
                        style={{ background: gradientCSS }}
                        className="px-2.5 py-0.5 rounded-full text-white text-[10px] font-bold uppercase"
                      >
                        Active
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-2">
                      <span
                        className={`text-3xl font-extrabold ${
                          Number(plan.priceMonthly) > 0 ? 'line-through text-stone-400 text-2xl' : ''
                        }`}
                      >
                        ₹{plan.priceMonthly}
                      </span>
                      {Number(plan.priceMonthly) > 0 && (
                        <span className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                          ₹0
                        </span>
                      )}
                      <span className="text-xs text-stone-500">/ month</span>
                    </div>
                    {Number(plan.priceMonthly) > 0 && (
                      <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                        Free for now (Billing coming later)
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-stone-500 dark:text-stone-400">{plan.description}</p>

                  <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2">
                    {serviceCatalog.map((svc) => {
                      const included = Boolean(plan.services?.[svc.id]);
                      return (
                        <div key={svc.id} className="flex items-center gap-2 text-xs">
                          {included ? (
                            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <X className="w-4 h-4 text-stone-300 dark:text-stone-600 shrink-0" />
                          )}
                          <span className={included ? 'font-medium' : 'text-stone-400'}>
                            {svc.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || isPrivilegedRole || Boolean(switchingPlanId)}
                  onClick={() => handleSwitchPlan(plan)}
                  style={!isCurrent && !isPrivilegedRole ? { background: gradientCSS } : undefined}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isCurrent || isPrivilegedRole
                      ? 'bg-stone-100 dark:bg-stone-800 text-stone-500 cursor-default'
                      : 'text-white shadow-xs hover:opacity-95'
                  }`}
                >
                  {isPrivilegedRole
                    ? 'Included in Role'
                    : isCurrent
                    ? 'Current Plan'
                    : switchingPlanId === plan.id
                    ? 'Activating...'
                    : Number(plan.priceMonthly) > 0
                    ? `Get ${plan.name} (Free for now)`
                    : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= YOUR EFFECTIVE SERVICE MATRIX ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-3">
        <h3 className="font-bold text-base flex items-center gap-2">
          <Sliders className="w-4 h-4 text-amber-600" />
          <span>Your Active Service Entitlements</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {serviceCatalog.map((svc) => {
            const enabled = effectiveServices[svc.id] !== false;
            const hasOverride = typeof customOverrides[svc.id] === 'boolean';
            return (
              <div
                key={svc.id}
                className="p-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold">{svc.label}</p>
                  {hasOverride && (
                    <span className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold">
                      Custom Override Active
                    </span>
                  )}
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    enabled
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  }`}
                >
                  {enabled ? 'Enabled' : 'Locked'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}