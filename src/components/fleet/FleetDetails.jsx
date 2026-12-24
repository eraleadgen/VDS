import { useEffect, useState } from 'react';
import { Loader2, Check } from 'lucide-react';

const inputClass =
  'w-full border-b border-white/15 bg-transparent py-2 text-[14px] text-white placeholder:text-white/20 outline-none transition-colors focus:border-cdlc-gold';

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
    <form onSubmit={save} className="border border-white/10 bg-white/[0.02] p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-grotesk text-base font-semibold tracking-tight text-white">
          Your details
        </h2>
        {saved && (
          <p className="flex items-center gap-1 font-mono-tech text-[9px] uppercase tracking-[0.16em] text-emerald-400">
            <Check size={11} /> Saved
          </p>
        )}
      </div>

      <div className="mt-4 space-y-4">
        <input value={form.owner_name} onChange={set('owner_name')} autoComplete="name" placeholder="Your name" className={inputClass} />
        <input value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="Phone" className={inputClass} />
        <input
          value={form.address}
          onChange={set('address')}
          autoComplete="street-address"
          placeholder="Where the cars are kept"
          className={inputClass}
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="mt-5 flex w-full items-center justify-center gap-2 border border-white/15 py-3 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-white/70 transition-colors hover:border-cdlc-gold hover:text-cdlc-gold disabled:opacity-50"
      >
        {busy ? <Loader2 size={12} className="animate-spin" /> : null}
        Save details
      </button>
    </form>
  );
}