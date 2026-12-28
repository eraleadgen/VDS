import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Loader2, ArrowRight } from 'lucide-react';
import FleetFirstTime from '@/components/fleet/FleetFirstTime';

const inputClass =
  'w-full border-b border-white/15 bg-transparent py-2.5 text-[15px] text-white placeholder:text-white/20 outline-none transition-colors focus:border-cdlc-gold';
const labelClass = 'block font-mono-tech text-[8px] uppercase tracking-[0.24em] text-white/35';

// The fleet portal is private to one account: he signs in with the email the invitation was
// sent to, and the portal only ever shows the fleet that matches it.
export default function FleetSignIn({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('signin');

  if (mode === 'create') {
    return <FleetFirstTime onSignedIn={onSignedIn} onBack={() => setMode('signin')} />;
  }

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await base44.auth.loginViaEmailPassword(email.trim(), password);
      onSignedIn();
    } catch (err) {
      setError('That email and password did not match. Check them and try again.');
      setBusy(false);
    }
  };

  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden border border-white/10 bg-white/[0.015] p-6 sm:p-8">
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-cdlc-gold/80 via-cdlc-gold/25 to-transparent" />

      <p className="font-mono-tech text-[8px] uppercase tracking-[0.32em] text-cdlc-gold/80">
        Private access
      </p>
      <h2 className="mt-2 font-grotesk text-[15px] font-semibold uppercase tracking-[0.16em] text-white">
        Sign in to your fleet
      </h2>
      <p className="mt-2 text-[12.5px] leading-relaxed text-white/45">
        Use the email your invitation was sent to.
      </p>

      <form onSubmit={submit} className="mt-7 space-y-5">
        <div>
          <label className={labelClass} htmlFor="fleet-email">Email</label>
          <input
            id="fleet-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="you@cdlcexotics.com"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="fleet-password">Password</label>
          <input
            id="fleet-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className={inputClass}
          />
        </div>

        {error && (
          <p className="border-l-2 border-red-400/60 pl-3 text-[12.5px] leading-relaxed text-white/60">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 bg-cdlc-gold px-5 py-4 font-mono-tech text-[10px] uppercase tracking-[0.22em] text-black transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : null}
          {busy ? 'Signing in' : 'Sign in'}
          {!busy && <ArrowRight size={13} />}
        </button>
      </form>

      <div className="mt-6 flex flex-col items-center gap-2.5 border-t border-white/10 pt-4">
        <button
          type="button"
          onClick={() => setMode('create')}
          className="font-mono-tech text-[8.5px] uppercase tracking-[0.2em] text-cdlc-gold transition-opacity hover:opacity-80"
        >
          First time here? Create your password
        </button>
        <a
          href="/forgot-password"
          className="font-mono-tech text-[8.5px] uppercase tracking-[0.2em] text-white/30 transition-colors hover:text-white/60"
        >
          Forgot your password?
        </a>
      </div>
    </div>
  );
}