import { useEffect, useState } from 'react';
import { Loader2, Check } from 'lucide-react';
import FleetSection from '@/components/fleet/FleetSection';

const inputClass =
  'w-full border-b border-white/15 bg-transparent py-2 text-[14px] text-white placeholder:text-white/20 outline-none transition-colors focus:border-cdlc-gold';
const labelClass = 'block font-mono-tech text-[8px] uppercase tracking-[0.24em] text-white/35';

// The details every booking and confirmation carries: who to reach, and where the cars live.
export default function FleetDetails({ account, busy, onAction }) {
  const [form, setForm] = useState({
    owner_name: account.owner_name || '',
    phone: account.phone || '',
    address: account.address || '',
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm({
      owner_name: account.owner_name || '',
      phone: account.phone || '',
      address: account.address || '',
    });
  }, [account.owner_name, account.phone, account.address]);

  const set = (k) => (e) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const save = async (e) => {
    e.preventDefault();
    const res = await onAction({ action: 'save_details', ...form });
    if (!res?.error) setSaved(true);
  };

  return (
    <FleetSection
      index="03 — Contact"
      title="Your details"
      right={
        saved ? (
          <p className="flex shrink-0 items-center gap-1 font-mono-tech text-[8px] uppercase tracking-[0.18em] text-emerald-400">
            <Check size={11} /> Saved
          </p>
        ) : null
      }
    >
      <form onSubmit={save}>
        <div className="space-y-5">
          <div>
            <label className={labelClass} htmlFor="fleet-name">Name</label>
            <input id="fleet-name" value={form.owner_name} onChange={set('owner_name')} autoComplete="name" placeholder="Your name" className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="fleet-phone">Phone</label>
            <input id="fleet-phone" value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="(000) 000-0000" className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="fleet-address">Where the cars are kept</label>
            <input id="fleet-address" value={form.address} onChange={set('address')} autoComplete="street-address" placeholder="Street, city" className={inputClass} />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="mt-6 flex w-full items-center justify-center gap-2 border border-white/15 py-3 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-white/70 transition-colors hover:border-cdlc-gold hover:text-cdlc-gold disabled:opacity-50"
        >
          {busy ? <Loader2 size={12} className="animate-spin" /> : null}
          Save details
        </button>
      </form>
    </FleetSection>
  );
}