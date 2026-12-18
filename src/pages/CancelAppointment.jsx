import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useBusinessConfig } from '@/lib/BusinessConfigContext';
import { formatPhone } from '@/lib/formatPhone';
import { Loader2, CalendarX } from 'lucide-react';

// Public page behind the "Cancel This Appointment" button in a confirmed-appointment email.
// The client has no account, so the signed token in the link is what authorises the change —
// the page only ever shows and cancels the one appointment that token was issued for.
export default function CancelAppointment() {
  const config = useBusinessConfig();
  const [state, setState] = useState('loading');
  const [appt, setAppt] = useState(null);
  const [error, setError] = useState('');

  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const token = params.get('t');

  const errText = (e) => e?.response?.data?.error || e?.message || 'Something went wrong.';

  useEffect(() => {
    if (!id || !token) {
      setState('invalid');
      setError('This link is incomplete. Please use the button in your confirmation email.');
      return;
    }
    (async () => {
      try {
        const res = await base44.functions.invoke('cancelAppointmentByToken', { appointment_id: id, token });
        const d = res.data || {};
        if (d.error) {
          setError(d.error);
          setState('invalid');
          return;
        }
        setAppt(d);
        setState(d.status === 'cancelled' ? 'cancelled' : 'ready');
      } catch (e) {
        setError(errText(e));
        setState('invalid');
      }
    })();
  }, [id, token]);

  const handleCancel = async () => {
    setState('cancelling');
    try {
      const res = await base44.functions.invoke('cancelAppointmentByToken', {
        appointment_id: id, token, action: 'cancel',
      });
      const d = res.data || {};
      if (d.error) {
        setError(d.error);
        setState('invalid');
        return;
      }
      setAppt(d);
      setState('cancelled');
    } catch (e) {
      setError(errText(e));
      setState('ready');
    }
  };

  const businessName = config?.business_name || 'VDS Mobile';
  const phone = config?.business_phone || '';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-obsidian px-5 py-16">
      <Link to="/" className="mb-8 font-grotesk text-lg font-bold tracking-[0.3em] text-vapor">
        {businessName.toUpperCase()}
      </Link>

      <div className="w-full max-w-md rounded-lg border border-gold/15 bg-asphalt p-6 shadow-2xl sm:p-8">
        {state === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-gold" />
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              Loading your appointment
            </p>
          </div>
        )}

        {state === 'invalid' && (
          <div className="text-center">
            <CalendarX className="mx-auto h-7 w-7 text-gold" />
            <h1 className="mt-4 font-display text-2xl text-vapor">This link can't be used</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{error}</p>
            {phone && (
              <p className="mt-5 text-sm text-vapor/70">
                Call or text us at{' '}
                <a href={`tel:${phone}`} className="font-medium text-gold">{formatPhone(phone)}</a> and we'll take care of it.
              </p>
            )}
          </div>
        )}

        {(state === 'ready' || state === 'cancelling') && appt && (
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.25em] text-gold">Cancel Appointment</p>
            <h1 className="mt-2 font-display text-2xl leading-snug text-vapor">
              {(appt.customer_name || '').split(' ')[0]
                ? `${(appt.customer_name || '').split(' ')[0]}, cancel this appointment?`
                : 'Cancel this appointment?'}
            </h1>

            <div className="mt-5 space-y-3 border-y border-border py-5">
              <Detail label="Service" value={appt.service} />
              <Detail label="Date" value={appt.date} />
              <Detail label="Time" value={appt.time} />
              <Detail label="Address" value={appt.address} />
            </div>

            {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

            <button
              type="button"
              onClick={handleCancel}
              disabled={state === 'cancelling'}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-gold px-5 py-3 font-grotesk text-sm font-semibold text-obsidian transition-colors hover:bg-gold-light disabled:opacity-60"
            >
              {state === 'cancelling' && <Loader2 className="h-4 w-4 animate-spin" />}
              {state === 'cancelling' ? 'Cancelling…' : 'Cancel Appointment'}
            </button>

            <Link
              to="/"
              className="mt-4 block text-center font-mono-tech text-[11px] uppercase tracking-[0.15em] text-muted-foreground hover:text-vapor"
            >
              Keep my appointment
            </Link>
          </div>
        )}

        {state === 'cancelled' && (
          <div className="text-center">
            <CalendarX className="mx-auto h-7 w-7 text-gold" />
            <h1 className="mt-4 font-display text-2xl text-vapor">Your appointment is cancelled</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              We've let the team know and sent you a confirmation email. Nothing else is needed.
            </p>
            <Link
              to="/book"
              className="mt-6 inline-block rounded-md bg-gold px-5 py-3 font-grotesk text-sm font-semibold text-obsidian transition-colors hover:bg-gold-light"
            >
              Book a new appointment
            </Link>
            {phone && (
              <p className="mt-4 text-sm text-vapor/70">
                Questions? Call or text{' '}
                <a href={`tel:${phone}`} className="font-medium text-gold">{formatPhone(phone)}</a>.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Detail({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="font-mono-tech text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{label}</span>
      <span className="text-right text-sm text-vapor">{value}</span>
    </div>
  );
}