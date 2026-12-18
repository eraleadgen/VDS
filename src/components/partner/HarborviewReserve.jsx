import { useState } from 'react';
import { format } from 'date-fns';
import { Check, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import HarborviewSchedule from '@/components/partner/HarborviewSchedule';

// The Harborview booking form. Four short steps: the rate, the car, the day, and how to reach
// the client. Availability comes from the live calendar; the price is always resolved
// server-side from the partner rate card.
const EMPTY = { year: '', make: '', model: '', color: '', first_name: '', last_name: '', phone: '' };

const inputClass =
  'w-full border-b border-vapor/15 bg-transparent py-2.5 text-[15px] text-vapor placeholder:text-vapor/20 outline-none transition-colors focus:border-gold';

function Field({ label, required, children }) {
  return (
    <div>
      <label className="mb-2 block font-mono-tech text-[10px] uppercase tracking-[0.18em] text-vapor/35">
        {label}
        {required && <span className="text-gold"> *</span>}
      </label>
      {children}
    </div>
  );
}

function Section({ n, title, children }) {
  return (
    <div className="mt-7 first:mt-0">
      <div className="mb-4 flex items-baseline gap-3">
        <span className="font-mono-tech text-[10px] tracking-[0.18em] text-gold/70">{n}</span>
        <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-vapor/40">{title}</span>
        <span className="h-px flex-1 bg-vapor/10" />
      </div>
      {children}
    </div>
  );
}

export default function HarborviewReserve({
  rates, partnerCode, selectedRate, onSelectRate, openWeekdays, phone,
}) {
  const [form, setForm] = useState(EMPTY);
  const [date, setDate] = useState(null);
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const rate = rates.find((r) => r.key === selectedRate) || null;
  const phoneDigits = form.phone.replace(/\D/g, '');
  const ready =
    !!rate && !!date && !!time &&
    !!form.year.trim() && !!form.make.trim() && !!form.model.trim() &&
    !!form.first_name.trim() && phoneDigits.length >= 7;

  const pickDate = (d) => {
    setDate(d);
    setTime('');
  };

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
        date: format(date, 'yyyy-MM-dd'),
        time,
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
      <div className="border border-gold/25 bg-asphalt p-6 sm:p-8">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/40">
          <Check size={18} className="text-gold" />
        </span>
        <h3 className="mt-6 font-display text-2xl leading-tight text-vapor sm:text-3xl">
          Your detail is booked.
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-vapor/55">
          Thank you, {form.first_name.trim()}. We have you on the calendar — the team will confirm
          by text at {form.phone.trim()}.
        </p>
        <dl className="mt-7 divide-y divide-vapor/10 border-t border-vapor/10">
          {[
            ['Rate', result.rate_label],
            ['Vehicle', result.vehicle],
            ['Day', date ? format(date, 'EEEE, MMMM d') : ''],
            ['Time', time],
            ['Price', `$${result.price}`],
          ].map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-vapor/35">{k}</dt>
              <dd className="text-right font-display text-base text-vapor">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-vapor/25">
          Harborview Private preferred rate
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="border border-vapor/10 bg-asphalt/80 p-5 sm:p-7">
      <Section n="01" title="Your rate">
        <div className="grid grid-cols-2 gap-2.5">
          {rates.map((r) => {
            const active = selectedRate === r.key;
            return (
              <button
                key={r.id || r.key}
                type="button"
                onClick={() => { onSelectRate(r.key); setTime(''); }}
                aria-pressed={active}
                className={`border px-3 py-3 text-left transition-colors ${
                  active ? 'border-gold bg-gold/10' : 'border-vapor/15 hover:border-vapor/35'
                }`}
              >
                <span
                  className={`block font-mono-tech text-[9px] uppercase leading-tight tracking-[0.14em] ${
                    active ? 'text-gold' : 'text-vapor/40'
                  }`}
                >
                  {r.label}
                </span>
                <span
                  className={`mt-1.5 block font-display text-2xl leading-none ${
                    active ? 'text-vapor' : 'text-vapor/70'
                  }`}
                >
                  ${r.price}
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section n="02" title="Your vehicle">
        <div className="grid grid-cols-3 gap-4">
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
        <div className="mt-5">
          <Field label="Color (optional)">
            <input value={form.color} onChange={set('color')} placeholder="Black" className={inputClass} />
          </Field>
        </div>
      </Section>

      <Section n="03" title="Day & time">
        <HarborviewSchedule
          openWeekdays={openWeekdays}
          classification={rate?.classifications?.[0] || 'sedan'}
          selectedDate={date}
          onSelectDate={pickDate}
          selectedTime={time}
          onSelectTime={setTime}
        />
        <p className="mt-3 font-mono-tech text-[9px] uppercase leading-relaxed tracking-[0.14em] text-vapor/25">
          Mon–Fri, 9am–5pm · Rainy days are not bookable
        </p>
      </Section>

      <Section n="04" title="Your details">
        <div className="grid grid-cols-2 gap-4">
          <Field label="First name" required>
            <input value={form.first_name} onChange={set('first_name')} autoComplete="given-name" placeholder="Alex" className={inputClass} />
          </Field>
          <Field label="Last name">
            <input value={form.last_name} onChange={set('last_name')} autoComplete="family-name" placeholder="Morgan" className={inputClass} />
          </Field>
        </div>
        <div className="mt-5">
          <Field label="Phone" required>
            <input value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="(404) 555-0134" className={inputClass} />
          </Field>
        </div>
      </Section>

      {error && (
        <p className="mt-6 border-l-2 border-gold/60 pl-3 text-sm leading-relaxed text-vapor/70">{error}</p>
      )}

      <button
        type="submit"
        disabled={!ready || busy}
        className="mt-7 flex w-full items-center justify-center gap-2.5 bg-gold px-6 py-4 font-mono-tech text-[11px] uppercase tracking-[0.2em] text-obsidian transition-colors hover:bg-gold-light disabled:cursor-not-allowed disabled:bg-vapor/10 disabled:text-vapor/30"
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : null}
        {busy ? 'Reserving…' : rate ? `Reserve at $${rate.price}` : 'Reserve your detail'}
      </button>

      <p className="mt-4 text-center font-mono-tech text-[9px] uppercase leading-relaxed tracking-[0.14em] text-vapor/25">
        No payment now · The team confirms by phone
        {phone ? ` · ${phone}` : ''}
      </p>
    </form>
  );
}