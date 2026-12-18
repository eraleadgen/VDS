import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';

// The Harborview booking form. Deliberately short: the rate, the car, and how to reach the
// client. No account, no address, no date — the team calls to confirm a time, and the price
// is always resolved server-side from the partner rate card.
const EMPTY = { year: '', make: '', model: '', color: '', first_name: '', last_name: '', phone: '' };

const inputClass =
  'w-full border-b border-hv-ivory/15 bg-transparent py-2.5 text-[15px] text-hv-ivory placeholder:text-hv-ivory/20 outline-none transition-colors focus:border-gold';

function Field({ label, required, children }) {
  return (
    <div>
      <label className="mb-2 block font-mono-tech text-[10px] uppercase tracking-[0.2em] text-hv-ivory/35">
        {label}
        {required && <span className="text-gold"> *</span>}
      </label>
      {children}
    </div>
  );
}

export default function HarborviewReserve({ rates, partnerCode, selectedRate, onSelectRate, phone }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const rate = rates.find((r) => r.key === selectedRate) || null;
  const phoneDigits = form.phone.replace(/\D/g, '');
  const ready =
    !!rate && !!form.year.trim() && !!form.make.trim() && !!form.model.trim() &&
    !!form.first_name.trim() && phoneDigits.length >= 7;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await base44.functions.invoke('partnerBookingRequest', {
        partner_code: partnerCode,
        rate_key: rate.key,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        year: form.year.trim(),
        make: form.make.trim(),
        model: form.model.trim(),
        color: form.color.trim(),
      });
      const data = res?.data || res;
      if (!data?.success) throw new Error(data?.error || 'Something went wrong.');
      setResult({ ...data, vehicle: `${form.year} ${form.make} ${form.model}`.trim() });
    } catch (err) {
      setError(err?.message || 'We could not submit your request. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="border border-gold/30 bg-hv-deep/70 p-7 sm:p-9">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/40">
          <Check size={18} className="text-gold" />
        </span>
        <h3 className="mt-6 font-display text-2xl leading-tight text-hv-ivory sm:text-3xl">
          Your detail is reserved.
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-hv-ivory/55">
          Thank you, {form.first_name.trim()}. We'll call {form.phone.trim()} to confirm a day and
          time — usually within one business hour.
        </p>
        <dl className="mt-8 divide-y divide-hv-ivory/10 border-t border-hv-ivory/10">
          {[
            ['Rate', result.rate_label],
            ['Vehicle', result.vehicle],
            ['Your price', `$${result.price}`],
          ].map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-hv-ivory/35">{k}</dt>
              <dd className="font-display text-base text-hv-ivory">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-hv-ivory/25">
          Referred by Harborview Private
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="border border-hv-ivory/12 bg-hv-deep/70 p-6 sm:p-8">
      <Field label="Your rate" required>
        <div className="grid grid-cols-2 gap-2.5">
          {rates.map((r) => {
            const active = selectedRate === r.key;
            return (
              <button
                key={r.id || r.key}
                type="button"
                onClick={() => onSelectRate(r.key)}
                aria-pressed={active}
                className={`border px-3.5 py-3 text-left transition-colors ${
                  active
                    ? 'border-gold bg-gold/10'
                    : 'border-hv-ivory/15 hover:border-hv-ivory/35'
                }`}
              >
                <span
                  className={`block font-mono-tech text-[9px] uppercase leading-tight tracking-[0.16em] ${
                    active ? 'text-gold' : 'text-hv-ivory/40'
                  }`}
                >
                  {r.label}
                </span>
                <span
                  className={`mt-1.5 block font-display text-2xl leading-none ${
                    active ? 'text-hv-ivory' : 'text-hv-ivory/70'
                  }`}
                >
                  ${r.price}
                </span>
              </button>
            );
          })}
        </div>
      </Field>

      <div className="mt-8 grid grid-cols-3 gap-4">
        <Field label="Year" required>
          <input value={form.year} onChange={set('year')} inputMode="numeric" maxLength={4} placeholder="2022" className={inputClass} />
        </Field>
        <Field label="Make" required>
          <input value={form.make} onChange={set('make')} placeholder="BMW" className={inputClass} />
        </Field>
        <Field label="Model" required>
          <input value={form.model} onChange={set('model')} placeholder="X5" className={inputClass} />
        </Field>
      </div>

      <div className="mt-6">
        <Field label="Color (optional)">
          <input value={form.color} onChange={set('color')} placeholder="Black" className={inputClass} />
        </Field>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4">
        <Field label="First name" required>
          <input value={form.first_name} onChange={set('first_name')} autoComplete="given-name" placeholder="Alex" className={inputClass} />
        </Field>
        <Field label="Last name">
          <input value={form.last_name} onChange={set('last_name')} autoComplete="family-name" placeholder="Morgan" className={inputClass} />
        </Field>
      </div>

      <div className="mt-6">
        <Field label="Phone" required>
          <input value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="(404) 555-0134" className={inputClass} />
        </Field>
      </div>

      {error && (
        <p className="mt-6 border-l-2 border-gold/60 pl-3 text-sm leading-relaxed text-hv-ivory/70">{error}</p>
      )}

      <button
        type="submit"
        disabled={!ready || busy}
        className="mt-8 flex w-full items-center justify-center gap-2.5 bg-gold px-6 py-4 font-mono-tech text-[11px] uppercase tracking-[0.22em] text-hv-deep transition-colors hover:bg-gold-light disabled:cursor-not-allowed disabled:bg-hv-ivory/15 disabled:text-hv-ivory/40"
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : null}
        {busy ? 'Reserving…' : rate ? `Reserve at $${rate.price}` : 'Reserve your detail'}
      </button>

      <p className="mt-4 text-center font-mono-tech text-[10px] uppercase leading-relaxed tracking-[0.16em] text-hv-ivory/25">
        No payment now · We call to confirm a time
        {phone ? ` · ${phone}` : ''}
      </p>
    </form>
  );
}