import { useState } from 'react';
import { format } from 'date-fns';
import { Check, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import HarborviewSchedule from '@/components/partner/HarborviewSchedule';
import { formatPhone } from '@/lib/formatPhone';

// Service first, size second: the rates stay hidden until a service is chosen, then only that
// service's vehicle sizes appear with their price. Availability comes from the live calendar;
// the price is always resolved server-side from the partner rate card.
const SERVICES = [
  { key: 'full_detail', label: 'Full Detail', note: 'Interior & exterior' },
  { key: 'interior_detail', label: 'Interior Only', note: 'Cabin, seats, glass' },
  { key: 'exterior_detail', label: 'Exterior Only', note: 'Wash, wheels, paint' },
];

const EMPTY = { year: '', make: '', model: '', first_name: '', last_name: '', phone: '', address: '' };

const inputClass =
  'w-full border-b border-vapor/15 bg-transparent py-2 text-[15px] text-vapor placeholder:text-vapor/20 outline-none transition-colors focus:border-gold';

function Field({ label, required, children }) {
  return (
    <div>
      <label className="mb-1.5 block font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/35">
        {label}
        {required && <span className="text-gold"> *</span>}
      </label>
      {children}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mt-6 first:mt-0">
      <p className="mb-3 font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/35">
        {title}
      </p>
      {children}
    </div>
  );
}

export default function HarborviewReserve({ rates, partnerCode, openWeekdays, phone }) {
  const [service, setService] = useState('');
  const [rateKey, setRateKey] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [date, setDate] = useState(null);
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const sizeRates = (rates || [])
    .filter((r) => (r.service || 'full_detail') === service)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const rate = sizeRates.find((r) => r.key === rateKey) || null;

  const phoneDigits = form.phone.replace(/\D/g, '');
  const ready =
    !!rate && !!date && !!time &&
    !!form.year.trim() && !!form.make.trim() && !!form.model.trim() &&
    !!form.first_name.trim() && phoneDigits.length >= 7 &&
    !!form.address.trim();

  const pickService = (key) => {
    setService(key);
    setRateKey('');
    setTime('');
  };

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
        service,
        rate_key: rate.key,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        year: form.year.trim(),
        make: form.make.trim(),
        model: form.model.trim(),
        color: '',
        date: format(date, 'yyyy-MM-dd'),
        time,
      });
      const data = res?.data || res;
      if (!data?.success) throw new Error(data?.error || 'Something went wrong.');
      setResult({
        ...data,
        vehicle: `${form.year} ${form.make} ${form.model}`.trim(),
        address: form.address.trim(),
      });
    } catch (err) {
      setError(err?.message || 'We could not submit your request. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="border border-gold/25 bg-asphalt p-5 sm:p-7">
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/40">
          <Check size={15} className="text-gold" />
        </span>
        <h2 className="mt-5 font-display text-xl leading-tight text-hv-ivory sm:text-2xl">
          Your request is in.
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-vapor/55">
          Thank you, {form.first_name.trim()}. We have your request for the time below and will
          confirm by text at {form.phone.trim()} within 24 hours.
        </p>
        <dl className="mt-6 divide-y divide-vapor/10 border-t border-vapor/10">
          {[
            ['Service', `${result.service_label} · ${result.rate_label}`],
            ['Vehicle', result.vehicle],
            ['Date', date ? format(date, 'EEEE, MMMM d') : ''],
            ['Time', time],
            ['Address', result.address],
            ['Price', `$${result.price}`],
          ].map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/35">{k}</dt>
              <dd className="text-right font-display text-[15px] text-vapor">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/25">
          Harborview Private rate
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="border border-vapor/10 bg-asphalt/70 p-4 sm:p-7">
      <Section title="Your service">
        <div className="grid grid-cols-3 gap-2">
          {SERVICES.map((s) => {
            const active = service === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => pickService(s.key)}
                aria-pressed={active}
                className={`border px-2 py-3 text-center transition-colors ${
                  active ? 'border-gold bg-gold/10' : 'border-vapor/15 hover:border-vapor/35'
                }`}
              >
                <span
                  className={`block font-mono-tech text-[9px] uppercase leading-tight tracking-[0.1em] ${
                    active ? 'text-gold' : 'text-vapor/50'
                  }`}
                >
                  {s.label}
                </span>
                <span className="mt-1 block text-[10px] leading-tight text-vapor/25">{s.note}</span>
              </button>
            );
          })}
        </div>
      </Section>

      {service && (
        <Section title="Vehicle size">
          {sizeRates.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {sizeRates.map((r) => {
                const active = rateKey === r.key;
                return (
                  <button
                    key={r.id || r.key}
                    type="button"
                    onClick={() => { setRateKey(r.key); setTime(''); }}
                    aria-pressed={active}
                    className={`border px-3 py-2.5 text-left transition-colors ${
                      active ? 'border-gold bg-gold/10' : 'border-vapor/15 hover:border-vapor/35'
                    }`}
                  >
                    <span
                      className={`block font-mono-tech text-[9px] uppercase leading-tight tracking-[0.12em] ${
                        active ? 'text-gold' : 'text-vapor/40'
                      }`}
                    >
                      {r.label}
                    </span>
                    <span
                      className={`mt-1 block font-display text-xl leading-none ${
                        active ? 'text-vapor' : 'text-vapor/70'
                      }`}
                    >
                      ${r.price}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex h-16 items-center justify-center">
              <div className="vds-spin h-4 w-4 rounded-full border-2 border-vapor/15 border-t-gold" />
            </div>
          )}
        </Section>
      )}

      <Section title="Your vehicle">
        <div className="grid grid-cols-3 gap-3">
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
      </Section>

      <Section title="Date & time">
        <HarborviewSchedule
          openWeekdays={openWeekdays}
          classification={rate?.classifications?.[0] || 'sedan'}
          selectedDate={date}
          onSelectDate={pickDate}
          selectedTime={time}
          onSelectTime={setTime}
        />
      </Section>

      <Section title="Your details">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" required>
            <input value={form.first_name} onChange={set('first_name')} autoComplete="given-name" placeholder="Alex" className={inputClass} />
          </Field>
          <Field label="Last name">
            <input value={form.last_name} onChange={set('last_name')} autoComplete="family-name" placeholder="Morgan" className={inputClass} />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Phone" required>
            <input value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="(404) 555-0134" className={inputClass} />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Service address" required>
            <input
              value={form.address}
              onChange={set('address')}
              autoComplete="street-address"
              placeholder="1234 Peachtree St NE, Atlanta, GA"
              className={inputClass}
            />
          </Field>
        </div>
      </Section>

      {error && (
        <p className="mt-5 border-l-2 border-gold/60 pl-3 text-[13px] leading-relaxed text-vapor/70">{error}</p>
      )}

      <button
        type="submit"
        disabled={!ready || busy}
        className="mt-6 flex w-full items-center justify-center gap-2 bg-gold px-5 py-3.5 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-obsidian transition-colors hover:bg-gold-light disabled:cursor-not-allowed disabled:bg-vapor/10 disabled:text-vapor/30"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : null}
        {busy ? 'Reserving…' : rate ? `Reserve · $${rate.price}` : 'Reserve your detail'}
      </button>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-vapor/30">
        No payment today. We confirm by text
        {phone ? (
          <>
            {' '}
            <a href={`sms:${phone.replace(/\D/g, '')}`} className="whitespace-nowrap text-vapor/55 transition-colors hover:text-gold">
              {formatPhone(phone)}
            </a>
          </>
        ) : null}
      </p>
    </form>
  );
}