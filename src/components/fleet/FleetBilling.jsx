import { useState } from 'react';
import { Loader2, ArrowUpRight } from 'lucide-react';
import FleetSection from '@/components/fleet/FleetSection';

const STATUS = {
  active: { label: 'Active', tone: 'border-emerald-400/40 text-emerald-300' },
  past_due: { label: 'Past due', tone: 'border-amber-400/40 text-amber-300' },
  canceled: { label: 'Canceled', tone: 'border-white/20 text-white/40' },
  none: { label: 'Not started', tone: 'border-white/20 text-white/40' },
};

// One subscription, one line: $200 a month for each car in VDS Gold. The quantity follows the
// garage, so adding or removing a car changes next month's amount without a new checkout.
export default function FleetBilling({ account, enrolledCount, monthlyTotal, busy, onAction }) {
  const [error, setError] = useState('');
  const status = STATUS[account.subscription_status] || STATUS.none;
  const perCar = account.per_car_price;

  const go = async () => {
    setError('');
    // A framed preview needs the tab opened in the click itself or the popup is blocked.
    const isFramed = window.self !== window.top;
    const tab = isFramed ? window.open('', '_blank') : null;
    if (isFramed && !tab) {
      setError('Allow popups to continue to checkout.');
      return;
    }
    if (tab) tab.opener = null;

    const res = await onAction({ action: 'billing' });
    if (res?.url) {
      if (tab) tab.location.replace(res.url);
      else window.location.assign(res.url);
      return;
    }
    tab?.close();
    if (res?.error) setError(res.error);
  };

  return (
    <FleetSection
      index="01 — Membership"
      title="VDS Gold"
      tone="gold"
      right={
        <span
          className={`shrink-0 border px-2.5 py-1 font-mono-tech text-[8px] uppercase tracking-[0.18em] ${status.tone}`}
        >
          {status.label}
        </span>
      }
    >
      <div className="flex items-end justify-between gap-4">
        <p className="font-grotesk text-[2.6rem] font-semibold leading-none tracking-tight text-white">
          ${monthlyTotal}
          <span className="ml-1.5 font-mono-tech text-[9px] font-normal uppercase tracking-[0.2em] text-white/40">
            / mo
          </span>
        </p>
        <p className="pb-1 text-right font-mono-tech text-[8.5px] uppercase leading-[1.8] tracking-[0.16em] text-white/40">
          {enrolledCount} {enrolledCount === 1 ? 'car' : 'cars'} × ${perCar}
        </p>
      </div>

      <ul className="mt-5 space-y-2 border-t border-white/10 pt-4">
        {['Unlimited details on every enrolled car', 'Add or remove a car any time', 'One monthly charge on your card'].map((line) => (
          <li key={line} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-white/55">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-cdlc-gold" />
            {line}
          </li>
        ))}
      </ul>

      {error && <p className="mt-4 text-[12px] leading-relaxed text-red-400/80">{error}</p>}

      <button
        type="button"
        onClick={go}
        disabled={busy || enrolledCount === 0}
        className="mt-5 flex w-full items-center justify-center gap-2 bg-cdlc-gold px-5 py-4 font-mono-tech text-[10px] uppercase tracking-[0.22em] text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/30"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : null}
        {account.has_subscription ? 'Update billing' : 'Start VDS Gold'}
        {!busy && <ArrowUpRight size={13} />}
      </button>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-white/30">
        {account.has_subscription
          ? 'Billing follows your garage — add or remove a car and the monthly amount updates.'
          : enrolledCount === 0
            ? 'Add a car to your garage to start your membership.'
            : 'No payment today. You will be taken to a secure Stripe checkout.'}
      </p>
    </FleetSection>
  );
}