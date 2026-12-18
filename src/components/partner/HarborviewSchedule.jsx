import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth, eachDayOfInterval,
  getDay, isBefore, isToday, isSameDay, addDays,
} from 'date-fns';
import { base44 } from '@/api/base44Client';

// Live scheduling for the Harborview form: the same Google Calendar availability the main
// booking flow reads (business hours, specialist availability, existing events) plus the rain
// guard — a day forecast at 50%+ chance of rain offers no times at all.
const TIME_SLOTS = ['9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM', '5:00 PM'];
const WEEKDAY_KEY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const HORIZON_DAYS = 60;

const label = 'mb-1.5 block font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/35';

// A blue rain cloud with drops falling from it — the marker for a day the forecast rules out.
function RainCloud({ size = 12, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.8 14.6a4.1 4.1 0 1 1 .7-8.1 5 5 0 0 1 9.6 1.3 3.3 3.3 0 0 1-.5 6.8H6.8Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <line className="hv-rain-1" x1="9.4" y1="17.6" x2="8.6" y2="20.4" />
        <line className="hv-rain-2" x1="13" y1="17.6" x2="12.2" y2="20.4" />
        <line className="hv-rain-3" x1="16.6" y1="17.6" x2="15.8" y2="20.4" />
      </g>
    </svg>
  );
}

export default function HarborviewSchedule({
  openWeekdays, classification, selectedDate, onSelectDate, selectedTime, onSelectTime,
}) {
  const [month, setMonth] = useState(new Date());
  const [state, setState] = useState({ loading: false, loaded: false, booked: [], rain: false });
  // Rainy days come from the forecast once, up front, so the grid itself blocks them — a day
  // that will be rained out is never offered for selection.
  const [rainDates, setRainDates] = useState([]);
  // The calendar's own "today" rolls over at midnight, so a page left open overnight never
  // keeps marking yesterday.
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => {
      setToday((prev) => (isSameDay(prev, new Date()) ? prev : new Date()));
    }, 60000);
    return () => clearInterval(id);
  }, []);

  const open = openWeekdays?.length ? openWeekdays : ['mon', 'tue', 'wed', 'thu', 'fri'];
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = format(today, 'yyyy-MM-dd');
  const horizon = addDays(todayStart, HORIZON_DAYS);

  useEffect(() => {
    base44.functions
      .invoke('getCalendarAvailability', { action: 'rain_outlook' })
      .then((res) => {
        const d = res?.data || res || {};
        setRainDates(Array.isArray(d.blockedDates) ? d.blockedDates : []);
      })
      .catch(() => {});
    // A new day means a new forecast window — refresh rather than keep yesterday's outlook.
  }, [todayKey]);

  useEffect(() => {
    if (!selectedDate) return;
    let live = true;
    setState({ loading: true, loaded: false, booked: [], rain: false });
    base44.functions
      .invoke('getCalendarAvailability', {
        service_type: 'full_detail',
        vehicle_type: classification || 'sedan',
        date: format(selectedDate, 'yyyy-MM-dd'),
      })
      .then((res) => {
        if (!live) return;
        const d = res?.data || res || {};
        setState({ loading: false, loaded: true, booked: d.bookedSlots || [], rain: !!d.rainBlocked });
      })
      .catch(() => {
        if (live) setState({ loading: false, loaded: true, booked: [], rain: false });
      });
    return () => { live = false; };
  }, [selectedDate, classification]);

  // A time picked before the rate or day changed may no longer be offered — drop it rather
  // than let an unavailable slot reach the form.
  useEffect(() => {
    if (!selectedTime || state.loading || !state.loaded) return;
    const gone = state.rain || state.booked.some(
      (b) => b.replace(/\s/g, '').toLowerCase() === selectedTime.replace(/\s/g, '').toLowerCase()
    );
    if (gone) onSelectTime('');
  }, [state, selectedTime, onSelectTime]);

  const monthStart = startOfMonth(month);
  const days = eachDayOfInterval({ start: monthStart, end: endOfMonth(month) });
  const startPad = getDay(monthStart);
  const allBooked = state.loaded && !state.rain && TIME_SLOTS.every((s) =>
    state.booked.some((b) => b.replace(/\s/g, '').toLowerCase() === s.replace(/\s/g, '').toLowerCase())
  );

  return (
    <div>
      <p className={label}>Date <span className="text-gold">*</span></p>

      <div className="border border-vapor/10 bg-obsidian/60 p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth((m) => subMonths(m, 1))}
            disabled={month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()}
            className="p-1.5 text-vapor/40 transition-colors hover:text-vapor disabled:cursor-not-allowed disabled:opacity-20"
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-vapor">
            {format(month, 'MMMM yyyy')}
          </p>
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, 1))}
            className="p-1.5 text-vapor/40 transition-colors hover:text-vapor"
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="mb-1 grid grid-cols-7">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <p key={`${d}${i}`} className="py-1 text-center font-mono-tech text-[10px] text-vapor/25">{d}</p>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: startPad }).map((_, i) => <div key={`pad-${i}`} />)}
          {days.map((day) => {
            const closed = !open.includes(WEEKDAY_KEY[getDay(day)]);
            const rainy = rainDates.includes(format(day, 'yyyy-MM-dd'));
            const isTodayDate = isSameDay(day, today);
            const unavailable = isBefore(day, todayStart) || isTodayDate || closed || isBefore(horizon, day) || rainy;
            const selected = selectedDate && isSameDay(day, selectedDate);
            return (
              <button
                key={day.toString()}
                type="button"
                disabled={unavailable}
                onClick={() => onSelectDate(day)}
                aria-label={rainy ? `${format(day, 'MMMM d')} — rain forecast` : undefined}
                className={`flex h-9 w-full flex-col items-center justify-center rounded-sm font-mono-tech text-[12px] transition-colors ${
                  rainy
                    ? 'cursor-not-allowed border border-sky-400/45 bg-sky-500/15 font-bold text-sky-100'
                    : selected
                      ? 'bg-gold font-bold text-obsidian'
                      : unavailable
                        ? isTodayDate
                          ? 'cursor-not-allowed text-vapor/40'
                          : 'cursor-not-allowed text-vapor/15'
                        : 'text-vapor/60 hover:bg-vapor/5 hover:text-vapor'
                }`}
              >
                {format(day, 'd')}
                {isTodayDate && (
                  <span className="mt-px h-1 w-1 rounded-full bg-gold shadow-[0_0_4px_rgba(212,175,55,0.7)]" />
                )}
                {rainy && (
                  <RainCloud
                    size={12}
                    className="-mt-px text-sky-400 drop-shadow-[0_0_4px_rgba(56,189,248,0.55)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="flex items-center gap-1.5 font-mono-tech text-[9px] uppercase tracking-[0.14em] text-vapor/40">
            <span className="h-1 w-1 rounded-full bg-gold" /> Today
          </p>
          {rainDates.length > 0 && (
            <p className="flex items-center gap-1.5 font-mono-tech text-[9px] uppercase tracking-[0.14em] text-sky-300/85">
              <RainCloud size={11} className="text-sky-400" /> Rain forecast — unavailable
            </p>
          )}
        </div>
      </div>

      {selectedDate && (
        <div className="mt-5">
          <p className={label}>
            Time — {format(selectedDate, 'EEEE, MMMM d')} <span className="text-gold">*</span>
          </p>

          {state.loading ? (
            <div className="flex items-center gap-2 py-3 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-vapor/35">
              <Loader2 size={13} className="animate-spin" /> Checking availability
            </div>
          ) : state.rain ? (
            <p className="py-3 text-[13px] leading-relaxed text-vapor/45">
              That day isn't available — rain is forecast. Please choose another day.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {TIME_SLOTS.map((slot) => {
                  const booked = state.booked.some(
                    (b) => b.replace(/\s/g, '').toLowerCase() === slot.replace(/\s/g, '').toLowerCase()
                  );
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={booked}
                      onClick={() => onSelectTime(slot)}
                      className={`border py-2.5 font-mono-tech text-[10px] tracking-wide transition-colors ${
                        booked
                          ? 'cursor-not-allowed border-vapor/5 text-vapor/15 line-through'
                          : selectedTime === slot
                            ? 'border-gold bg-gold/10 text-gold'
                            : 'border-vapor/10 text-vapor/50 hover:border-vapor/30 hover:text-vapor'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
              {allBooked && (
                <p className="mt-3 text-[13px] text-vapor/45">
                  That day is fully booked — please choose another.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}