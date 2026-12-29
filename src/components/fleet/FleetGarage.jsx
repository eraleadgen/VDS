import { useState } from 'react';
import { Check, Plus, Trash2, Loader2 } from 'lucide-react';
import FleetSection from '@/components/fleet/FleetSection';

const SIZES = [
  { key: 'coupe', label: 'Coupe' },
  { key: 'sedan', label: 'Sedan' },
  { key: 'mid_size_suv', label: 'Mid-size SUV' },
  { key: 'truck_3_row_suv', label: 'Truck / 3-row' },
];

const inputClass =
  'w-full border-b border-white/15 bg-transparent py-2 text-[14px] text-white placeholder:text-white/20 outline-none transition-colors focus:border-cdlc-gold';

function carName(v) {
  return [v.year, v.make, v.model].filter(Boolean).join(' ') || 'Untitled car';
}

// The garage: every car he has, which ones are in VDS Gold, and the two ways to change it —
// add a car, or take one out. Enrollment is a toggle, and the monthly total follows it.
export default function FleetGarage({ vehicles, perCar, onAction, busy }) {
  const [form, setForm] = useState({ year: '', make: '', model: '', nickname: '', classification: 'coupe' });
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const allEnrolled = vehicles.length > 0 && vehicles.every((v) => v.enrolled);

  const add = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.make.trim() || !form.model.trim()) {
      setError('Add at least a make and model.');
      return;
    }
    const res = await onAction({ action: 'add_vehicle', ...form });
    if (res?.error) {
      setError(res.error);
      return;
    }
    setForm({ year: '', make: '', model: '', nickname: '', classification: 'coupe' });
    setOpen(false);
  };

  return (
    <FleetSection
      index="02 — Garage"
      title="Your cars"
      right={
        <p className="shrink-0 font-mono-tech text-[8px] uppercase tracking-[0.18em] text-white/35">
          {vehicles.length} {vehicles.length === 1 ? 'car' : 'cars'}
        </p>
      }
    >
      {vehicles.length > 0 ? (
        <>
          <button
            type="button"
            onClick={() =>
              onAction({
                action: 'set_enrolled',
                vehicle_ids: vehicles.map((v) => v.id),
                enrolled: !allEnrolled,
              })
            }
            disabled={busy}
            className="font-mono-tech text-[9px] uppercase tracking-[0.16em] text-cdlc-gold transition-opacity hover:opacity-80 disabled:opacity-40"
          >
            {allEnrolled ? 'Remove all from VDS Gold' : 'Select all in VDS Gold'}
          </button>

          {/* Three cars fit; past that the list scrolls in place so the garage never grows. */}
          <ul className="mt-3 max-h-[186px] divide-y divide-white/10 overflow-y-auto border-t border-white/10 pr-1">
            {vehicles.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-3.5">
                <button
                  type="button"
                  onClick={() =>
                    onAction({ action: 'set_enrolled', vehicle_ids: [v.id], enrolled: !v.enrolled })
                  }
                  disabled={busy}
                  aria-pressed={v.enrolled}
                  aria-label={v.enrolled ? `Remove ${carName(v)} from VDS Gold` : `Add ${carName(v)} to VDS Gold`}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center border transition-colors ${
                    v.enrolled
                      ? 'border-cdlc-gold bg-cdlc-gold text-black'
                      : 'border-white/25 text-transparent hover:border-white/50'
                  }`}
                >
                  <Check size={12} strokeWidth={3} />
                </button>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-grotesk text-[14px] leading-tight text-white">
                    {carName(v)}
                  </p>
                  <p className="mt-1 truncate font-mono-tech text-[8px] uppercase tracking-[0.16em] text-white/30">
                    {v.nickname || SIZES.find((s) => s.key === v.classification)?.label || 'Coupe'}
                    {v.enrolled ? ` · $${perCar}/mo` : ' · not enrolled'}
                  </p>
                </div>

                <span className="shrink-0 text-right" title="Washes this car has had">
                  <span className="block font-grotesk text-[14px] leading-none text-white/75">
                    {v.washes || 0}
                  </span>
                  <span className="mt-1 block font-mono-tech text-[7px] uppercase leading-none tracking-[0.14em] text-white/25">
                    {v.washes === 1 ? 'wash' : 'washes'}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => onAction({ action: 'remove_vehicle', vehicle_id: v.id })}
                  disabled={busy}
                  aria-label={`Remove ${carName(v)}`}
                  className="shrink-0 p-1.5 text-white/25 transition-colors hover:text-red-400 disabled:opacity-40"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-[12.5px] leading-relaxed text-white/45">
          Add your first car and it goes straight into VDS Gold at ${perCar} a month.
        </p>
      )}

      {open ? (
        <form onSubmit={add} className="mt-5 border-t border-white/10 pt-4">
          <div className="grid grid-cols-3 gap-3">
            <input value={form.year} onChange={set('year')} inputMode="numeric" maxLength={4} placeholder="Year" className={inputClass} />
            <input value={form.make} onChange={set('make')} placeholder="Make" className={inputClass} />
            <input value={form.model} onChange={set('model')} placeholder="Model" className={inputClass} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <input value={form.nickname} onChange={set('nickname')} placeholder="Nickname (optional)" className={inputClass} />
            <select
              value={form.classification}
              onChange={set('classification')}
              className="w-full border-b border-white/15 bg-transparent py-2 text-[14px] text-white outline-none focus:border-cdlc-gold"
            >
              {SIZES.map((s) => (
                <option key={s.key} value={s.key} className="bg-[#111] text-white">
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {error && <p className="mt-3 text-[12px] leading-relaxed text-red-400/80">{error}</p>}

          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-2 bg-cdlc-gold px-4 py-2.5 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-black transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? <Loader2 size={12} className="animate-spin" /> : null}
              Add car
            </button>
            <button
              type="button"
              onClick={() => { setOpen(false); setError(''); }}
              className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-white/35 hover:text-white/60"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-5 flex w-full items-center justify-center gap-2 border border-white/15 py-3 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-white/70 transition-colors hover:border-cdlc-gold hover:text-cdlc-gold"
        >
          <Plus size={13} /> Add a car
        </button>
      )}
    </FleetSection>
  );
}