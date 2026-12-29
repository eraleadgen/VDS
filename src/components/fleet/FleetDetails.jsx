import { useEffect, useState } from 'react';
import { Loader2, Check, Plus, X } from 'lucide-react';
import FleetSection from '@/components/fleet/FleetSection';

const inputClass =
  'w-full border-b border-white/15 bg-transparent py-2 text-[14px] text-white placeholder:text-white/20 outline-none transition-colors focus:border-cdlc-gold';
const labelClass = 'block font-mono-tech text-[8px] uppercase tracking-[0.24em] text-white/35';

// The details every booking and confirmation carries: who to reach, and the places the cars live.
// A fleet can keep cars at more than one lot, so addresses are a list — the booking asks which one.
export default function FleetDetails({ account, busy, onAction }) {
  const [form, setForm] = useState({
    owner_name: account.owner_name || '',
    phone: account.phone || '',
  });
  const [addresses, setAddresses] = useState(account.addresses || []);
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({
      owner_name: account.owner_name || '',
      phone: account.phone || '',
    });
    setAddresses(account.addresses || []);
  }, [account.owner_name, account.phone, account.addresses]);

  const set = (k) => (e) => {
    setSaved(false);
    setError('');
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const addAddress = () => {
    const next = draft.trim();
    if (!next || addresses.some((a) => a.toLowerCase() === next.toLowerCase())) return;
    setAddresses((list) => [...list, next]);
    setDraft('');
    setSaved(false);
  };

  const removeAddress = (value) => {
    setAddresses((list) => list.filter((a) => a !== value));
    setSaved(false);
  };

  const save = async (e) => {
    e.preventDefault();
    const owner_name = form.owner_name.trim();
    const phone = form.phone.trim();
    // Every booking and its confirmation carries these, so they cannot be left blank.
    if (!owner_name || !phone || addresses.length === 0) {
      setError('Add your name, phone and at least one location — every booking carries them.');
      return;
    }
    setError('');
    const res = await onAction({ action: 'save_details', owner_name, phone, addresses });
    if (res?.error) setError(res.error);
    else setSaved(true);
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
            <label className={labelClass} htmlFor="fleet-name">
              Name <span className="text-cdlc-gold">*</span>
            </label>
            <input id="fleet-name" value={form.owner_name} onChange={set('owner_name')} autoComplete="name" aria-required="true" placeholder="Your name" className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="fleet-phone">
              Phone <span className="text-cdlc-gold">*</span>
            </label>
            <input id="fleet-phone" value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel" aria-required="true" placeholder="(000) 000-0000" className={inputClass} />
          </div>

          <div>
            <p className={labelClass}>
              Where the cars are kept <span className="text-cdlc-gold">*</span>
            </p>
            {addresses.length > 0 && (
              <ul className="mt-3 space-y-2">
                {addresses.map((a, i) => (
                  <li key={a} className="flex items-start gap-2 border-b border-white/10 pb-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] leading-snug text-white/85">{a}</p>
                      {i === 0 && (
                        <p className="mt-0.5 font-mono-tech text-[7.5px] uppercase tracking-[0.16em] text-cdlc-gold/70">
                          Default
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAddress(a)}
                      aria-label={`Remove ${a}`}
                      className="shrink-0 p-1 text-white/25 transition-colors hover:text-red-400"
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 flex items-end gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addAddress(); } }}
                autoComplete="street-address"
                placeholder={addresses.length ? 'Add another location' : 'Street, city'}
                className={inputClass}
              />
              <button
                type="button"
                onClick={addAddress}
                aria-label="Add this location"
                className="mb-1 shrink-0 p-1.5 text-cdlc-gold transition-opacity hover:opacity-80"
              >
                <Plus size={15} />
              </button>
            </div>
          </div>
        </div>

        {error && <p className="mt-4 text-[12px] leading-relaxed text-red-400/80">{error}</p>}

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