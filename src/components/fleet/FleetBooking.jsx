import { useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Check } from 'lucide-react';
import HarborviewSchedule from '@/components/partner/HarborviewSchedule';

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
      <section className="border border-cdlc-gold/30 bg-cdlc-gold/[0.04] p-5 sm:p-6">
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-cdlc-gold/50">
          <Check size={15} className="text-cdlc-gold" />
        </span>
        <h2 className="mt-4 font-grotesk text-lg font-semibold tracking-tight text-white">
          Booked.
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-white/50">
          {done.vehicle} on {format(new Date(`${done.date}T12:00:00`), 'EEEE, MMMM d')} at {done.time}.
          We'll text you when the specialist is on the way.
        </p>
        <button
          type="button"
          onClick={() => setDone(null)}
          className="mt-4 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-cdlc-gold hover:opacity-80"
        >
          Book another car
        </button>
      </section>
    );
  }

  if (!vehicles.length) {
    return (
      <section className="border border-white/10 bg-white/[0.02] p-5 sm:p-6">
        <h2 className="font-grotesk text-base font-semibold tracking-tight text-white">
          Book a detail
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-white/45">
          Enroll a car in VDS Gold above and you can book it here.
        </p>
      </section>
    );
  }

  return (
    <section className="border border-white/10 bg-white/[0.02] p-5 sm:p-6">
      <h2 className="font-grotesk text-base font-semibold tracking-tight text-white">
        Book a detail
      </h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-white/45">
        Included with VDS Gold — no charge per visit.
      </p>

      <p className="mb-2 mt-5 font-mono-tech text-[9px] uppercase tracking-[0.18em] text-white/35">
        Car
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
              className={`border px-3 py-2.5 text-left transition-colors ${
                active ? 'border-cdlc-gold bg-cdlc-gold/10' : 'border-white/10 hover:border-white/30'
              }`}
            >
              <span className={`block truncate font-grotesk text-[13px] leading-tight ${active ? 'text-white' : 'text-white/70'}`}>
                {carName(v)}
              </span>
              {v.nickname && (
                <span className="mt-0.5 block truncate font-mono-tech text-[9px] uppercase tracking-[0.12em] text-white/30">
                  {v.nickname}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {car && (
        <div className="mt-5">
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
        className="mt-5 flex w-full items-center justify-center gap-2 bg-cdlc-gold px-5 py-3.5 font-mono-tech text-[10px] uppercase tracking-[0.2em] text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/30"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : null}
        {busy ? 'Booking' : 'Confirm booking'}
      </button>
    </section>
  );
}