import { useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Check } from 'lucide-react';
import HarborviewSchedule from '@/components/partner/HarborviewSchedule';
import FleetSection from '@/components/fleet/FleetSection';

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function carName(v) {
  return [v.year, v.make, v.model].filter(Boolean).join(' ') || 'Untitled car';
}

// Pick a car, pick a day and time — that's the whole booking. Availability, business hours and
// the rain guard come from the same calendar the website books against.
export default function FleetBooking({ vehicles, busy, onAction }) {
  const [vehicleId, setVehicleId] = useState('');
  const [date, setDate] = useState(null);
  const [time, setTime] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  const car = vehicles.find((v) => v.id === vehicleId) || null;
  const ready = !!car && !!date && !!time;

  const submit = async () => {
    if (!ready) return;
    setError('');
    const res = await onAction({
      action: 'book',
      vehicle_id: vehicleId,
      date: format(date, 'yyyy-MM-dd'),
      time,
    });
    if (res?.error) {
      setError(res.error);
      return;
    }
    setDone({ vehicle: res.vehicle, date: res.date, time: res.time });
    setVehicleId('');
    setDate(null);
    setTime('');
  };

  if (done) {
    return (
      <FleetSection index="04 — Book a detail" title="Booked" tone="gold">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-cdlc-gold/50">
            <Check size={14} className="text-cdlc-gold" />
          </span>
          <div>
            <p className="font-grotesk text-[15px] leading-snug text-white">{done.vehicle}</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/50">
              {format(new Date(`${done.date}T12:00:00`), 'EEEE, MMMM d')} at {done.time}. We'll
              text you when the specialist is on the way.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDone(null)}
          className="mt-5 font-mono-tech text-[9px] uppercase tracking-[0.18em] text-cdlc-gold hover:opacity-80"
        >
          Book another car
        </button>
      </FleetSection>
    );
  }

  if (!vehicles.length) {
    return (
      <FleetSection index="04 — Book a detail" title="Book a detail">
        <p className="text-[12.5px] leading-relaxed text-white/45">
          Enroll a car in VDS Gold above and you can book it here.
        </p>
      </FleetSection>
    );
  }

  return (
    <FleetSection
      index="04 — Book a detail"
      title="Schedule a detail"
      note="Included with VDS Gold — no charge per visit."
    >
      <p className="mb-2 font-mono-tech text-[8px] uppercase tracking-[0.24em] text-white/35">
        Choose a car
      </p>
      <div className="grid grid-cols-2 gap-2">
        {vehicles.map((v) => {
          const active = vehicleId === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => { setVehicleId(v.id); setTime(''); }}
              aria-pressed={active}
              className={`border px-3 py-3 text-left transition-colors ${
                active
                  ? 'border-cdlc-gold bg-cdlc-gold/[0.08]'
                  : 'border-white/10 hover:border-white/30'
              }`}
            >
              <span className={`block truncate font-grotesk text-[13px] leading-tight ${active ? 'text-white' : 'text-white/70'}`}>
                {carName(v)}
              </span>
              {v.nickname && (
                <span className="mt-1 block truncate font-mono-tech text-[8px] uppercase tracking-[0.14em] text-white/30">
                  {v.nickname}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {car && (
        <div className="mt-6 border-t border-white/10 pt-5">
          <HarborviewSchedule
            openWeekdays={WEEKDAYS}
            classification={car.classification}
            selectedDate={date}
            onSelectDate={(d) => { setDate(d); setTime(''); }}
            selectedTime={time}
            onSelectTime={setTime}
          />
        </div>
      )}

      {error && <p className="mt-4 text-[12px] leading-relaxed text-red-400/80">{error}</p>}

      <button
        type="button"
        onClick={submit}
        disabled={!ready || busy}
        className="mt-6 flex w-full items-center justify-center gap-2 bg-cdlc-gold px-5 py-4 font-mono-tech text-[10px] uppercase tracking-[0.22em] text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/30"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : null}
        {busy ? 'Booking' : 'Confirm booking'}
      </button>
    </FleetSection>
  );
}