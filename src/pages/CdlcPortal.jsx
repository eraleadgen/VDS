import { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { motion } from 'framer-motion';
import { LogOut } from 'lucide-react';
import Footer from '@/components/vds/Footer';
import CdlcIntro from '@/components/fleet/CdlcIntro';
import CdlcHero from '@/components/fleet/CdlcHero';
import FleetSignIn from '@/components/fleet/FleetSignIn';
import FleetBilling from '@/components/fleet/FleetBilling';
import FleetGarage from '@/components/fleet/FleetGarage';
import FleetDetails from '@/components/fleet/FleetDetails';
import FleetBooking from '@/components/fleet/FleetBooking';

// Crème de la Crème Exotics — private fleet portal for VDS Gold.
// Login-gated: the signed-in email must match the fleet account, and only that fleet's cars
// and bookings are ever shown. Cars are $200 a month each, with unlimited details on every
// enrolled car and a single Stripe subscription whose quantity follows the garage.
export default function CdlcPortal() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [justBilled] = useState(() => new URLSearchParams(window.location.search).get('billing') === 'success');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let me = null;
      try { me = await base44.auth.me(); } catch { me = null; }
      setUser(me);
      if (me) {
        const res = await base44.functions.invoke('fleetPortal', { action: 'me' });
        setData(res?.data || res || null);
      }
    } catch (err) {
      setError(err?.message || 'We could not load your fleet portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const act = async (payload) => {
    setBusy(true);
    setError('');
    try {
      const res = await base44.functions.invoke('fleetPortal', payload);
      const out = res?.data || res || {};
      if (out.account) setData((prev) => ({ ...out, preview: out.preview || prev?.preview, admin_view: out.admin_view || prev?.admin_view }));
      return out;
    } catch (err) {
      const message = err?.response?.data?.error || err?.message || 'Something went wrong.';
      setError(message);
      return { error: message };
    } finally {
      setBusy(false);
    }
  };

  const enrolled = (data?.vehicles || []).filter((v) => v.enrolled);
  // Until the account is linked to the client's email the portal is open to review, but an
  // anonymous visitor can only look — the controls need a signed-in reviewer.
  const locked = !!(data?.preview && !user);
  const busyOrLocked = busy || locked;
  const stage = !user ? 'signin' : data?.account ? 'portal' : 'unlinked';

  return (
    <div className="min-h-screen bg-obsidian">
      {/* The veil holds until the portal is ready, so it lifts straight onto the finished page. */}
      <CdlcIntro ready={!loading} />

      <CdlcHero perCar={data?.account?.per_car_price || 200} />

      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-8 sm:px-8 sm:pt-10">
        {loading ? (
          <div className="min-h-[38vh]" />
        ) : (
          <motion.div
            key={stage}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            {stage === 'signin' && (
              <div className="space-y-6">
                <FleetSignIn onSignedIn={load} />
                <p className="text-center font-mono-tech text-[8px] uppercase leading-relaxed tracking-[0.2em] text-white/25">
                  Access is issued by VDS Mobile · Text us for a new invitation
                </p>
              </div>
            )}

            {stage === 'unlinked' && (
              <div className="relative mx-auto max-w-md overflow-hidden border border-white/10 bg-white/[0.015] p-6 sm:p-8">
                <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-cdlc-gold/70 to-transparent" />
                <h2 className="font-grotesk text-[14px] font-semibold uppercase tracking-[0.16em] text-white">
                  Not set up yet
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-white/45">
                  You're signed in as {data?.signed_in_email || user.email}, which isn't linked to a
                  fleet yet. Text us and we'll get your garage ready.
                </p>
                <button
                  type="button"
                  onClick={() => base44.auth.logout('/cdlc')}
                  className="mt-5 font-mono-tech text-[9px] uppercase tracking-[0.18em] text-cdlc-gold hover:opacity-80"
                >
                  Sign out
                </button>
              </div>
            )}

            {stage === 'portal' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <p className="flex min-w-0 items-center gap-2 font-mono-tech text-[8px] uppercase tracking-[0.18em] text-white/35">
                    <span className="h-1 w-1 shrink-0 rounded-full bg-cdlc-gold" />
                    <span className="truncate">{data.account.owner_email}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => base44.auth.logout('/cdlc')}
                    className="flex shrink-0 items-center gap-1.5 font-mono-tech text-[8px] uppercase tracking-[0.18em] text-white/35 transition-colors hover:text-white/70"
                  >
                    <LogOut size={11} /> Sign out
                  </button>
                </div>

                {data.preview && (
                  <p className="border border-cdlc-gold/30 bg-cdlc-gold/[0.06] px-4 py-3 font-mono-tech text-[8.5px] uppercase leading-relaxed tracking-[0.16em] text-cdlc-gold">
                    Preview · opens to the client once their account is linked
                    {locked ? ' · sign in to try the controls' : ''}
                  </p>
                )}

                {data.admin_view && (
                  <p className="border border-cdlc-gold/30 bg-cdlc-gold/[0.06] px-4 py-3 font-mono-tech text-[8.5px] uppercase leading-relaxed tracking-[0.16em] text-cdlc-gold">
                    Admin view · this is the client's portal · billing is managed by the fleet owner
                  </p>
                )}

                {justBilled && data.account.subscription_status === 'active' && (
                  <p className="border border-emerald-400/30 bg-emerald-400/[0.06] px-4 py-3 font-mono-tech text-[8.5px] uppercase tracking-[0.16em] text-emerald-300">
                    VDS Gold is active — unlimited details on your enrolled cars
                  </p>
                )}

                {error && (
                  <p className="border-l-2 border-red-400/60 pl-3 text-[12.5px] leading-relaxed text-white/60">
                    {error}
                  </p>
                )}

                <FleetBilling
                  account={data.account}
                  enrolledCount={data.enrolled_count}
                  monthlyTotal={data.monthly_total}
                  busy={busyOrLocked}
                  onAction={act}
                />

                <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
                  <FleetGarage
                    vehicles={data.vehicles || []}
                    perCar={data.account.per_car_price}
                    onAction={act}
                    busy={busyOrLocked}
                  />

                  <FleetDetails account={data.account} busy={busyOrLocked} onAction={act} />
                </div>

                <FleetBooking
                  vehicles={enrolled}
                  addresses={data.addresses || []}
                  busy={busyOrLocked}
                  onAction={act}
                />
              </div>
            )}
          </motion.div>
        )}
      </main>

      <Footer />
    </div>
  );
}