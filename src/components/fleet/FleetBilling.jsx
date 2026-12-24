import { useState } from 'react';
import { Loader2 } from 'lucide-react';

const STATUS = {
  active: { label: 'VDS Gold active', tone: 'text-emerald-400' },
  past_due: { label: 'Payment past due', tone: 'text-amber-400' },
  canceled: { label: 'Canceled', tone: 'text-white/40' },
  none: { label: 'Not started', tone: 'text-white/40' },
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
    <section className="border border-cdlc-gold/30 bg-cdlc-gold/[0.04] p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-grotesk text-base font-semibold tracking-tight text-white">VDS Gold</h2>
        <p className={`font-mono-tech text-[9px] uppercase tracking-[0.18em] ${status.tone}`}>
          {status.label}
        </p>
      </div>

      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <p className="font-grotesk text-3xl leading-none text-white">
            ${monthlyTotal}
            <span className="ml-1 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-white/35">
              /mo
            </span>
          </p>
          <p className="mt-2 font-mono-tech text-[9px] uppercase tracking-[0.14em] text-white/35">
            {enrolledCount} {enrolledCount === 1 ? 'car' : 'cars'} × ${perCar}
          </p>
        </div>
        <p className="max-w-[42%] text-right text-[11px] leading-relaxed text-white/40">
          Unlimited details on every car enrolled
        </p>
      </div>

      {error && <p className="mt-4 text-[12px] leading-relaxed text-red-400/80">{error}</p>}

      <button
        type="button"
        onClick={go}
        disabled={busy || enrolledCount === 0}
        className="mt-5 flex w-full items-center justify-center gap-2 bg-cdlc-gold px-5 py-3.5 font-mono-tech text-[10px] uppercase tracking-[0.2em] text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/30"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : null}
        {account.has_subscription ? 'Update billing' : 'Start VDS Gold'}
      </button>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-white/30">
        {account.has_subscription
          ? 'Billing follows your garage — add or remove a car and the monthly amount updates.'
          : 'No payment today. You will be taken to a secure Stripe checkout.'}
      </p>
    </section>
  );
}