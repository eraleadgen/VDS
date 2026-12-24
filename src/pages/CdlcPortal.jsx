import { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { LogOut } from 'lucide-react';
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
      if (out.account) setData((prev) => ({ ...out, preview: out.preview || prev?.preview }));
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

  return (
    <div className="min-h-screen bg-obsidian">
      <header className="border-b border-white/8 px-4 pb-6 pt-10">
        <div className="mx-auto max-w-lg text-center">
          <p className="font-grotesk text-[12px] font-bold uppercase leading-tight tracking-[0.3em] text-cdlc-gold">
            Crème de la Crème
          </p>
          <p className="mt-1 font-mono-tech text-[8px] uppercase tracking-[0.5em] text-white/35">
            Exotics
          </p>
          <p className="mt-4 font-mono-tech text-[9px] uppercase tracking-[0.24em] text-white/25">
            Fleet Portal · VDS Gold
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="vds-spin h-5 w-5 rounded-full border-2 border-white/15 border-t-cdlc-gold" />
          </div>
        ) : !user ? (
          <FleetSignIn onSignedIn={load} />
        ) : !data?.account ? (
          <div className="border border-white/10 bg-white/[0.02] p-5 sm:p-6">
            <h2 className="font-grotesk text-base font-semibold tracking-tight text-white">
              This account isn't set up yet
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-white/45">
              You're signed in as {data?.signed_in_email || user.email}, which isn't linked to a
              fleet yet. Text us and we'll get your garage ready.
            </p>
            <button
              type="button"
              onClick={() => base44.auth.logout('/cdlc')}
              className="mt-4 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-cdlc-gold hover:opacity-80"
            >
              Sign out
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="truncate font-mono-tech text-[9px] uppercase tracking-[0.16em] text-white/30">
                {data.account.owner_email}
              </p>
              <button
                type="button"
                onClick={() => base44.auth.logout('/cdlc')}
                className="flex shrink-0 items-center gap-1.5 font-mono-tech text-[9px] uppercase tracking-[0.16em] text-white/35 transition-colors hover:text-white/70"
              >
                <LogOut size={11} /> Sign out
              </button>
            </div>

            {data.preview && (
              <p className="border border-cdlc-gold/30 bg-cdlc-gold/[0.06] px-4 py-3 font-mono-tech text-[9px] uppercase leading-relaxed tracking-[0.14em] text-cdlc-gold">
                Preview · opens to the client once their account is linked
                {locked ? ' · sign in to try the controls' : ''}
              </p>
            )}

            {justBilled && data.account.subscription_status === 'active' && (
              <p className="border border-emerald-400/30 bg-emerald-400/[0.06] px-4 py-3 font-mono-tech text-[10px] uppercase tracking-[0.14em] text-emerald-300">
                VDS Gold is active — unlimited details on your enrolled cars
              </p>
            )}

            {error && (
              <p className="border-l-2 border-red-400/60 pl-3 text-[13px] leading-relaxed text-white/60">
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

            <FleetGarage
              vehicles={data.vehicles || []}
              perCar={data.account.per_car_price}
              onAction={act}
              busy={busyOrLocked}
            />

            <FleetDetails account={data.account} busy={busyOrLocked} onAction={act} />

            <FleetBooking vehicles={enrolled} busy={busyOrLocked} onAction={act} />
          </>
        )}
      </main>

      <footer className="px-4 pb-10 pt-2 text-center">
        <p className="font-mono-tech text-[9px] uppercase leading-relaxed tracking-[0.16em] text-white/20">
          Detailing by VDS Mobile · Unlimited details on every enrolled car
        </p>
      </footer>
    </div>
  );
}