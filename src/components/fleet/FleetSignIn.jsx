import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Loader2, ArrowRight } from 'lucide-react';

const inputClass =
  'w-full border-b border-white/15 bg-transparent py-2.5 text-[15px] text-white placeholder:text-white/20 outline-none transition-colors focus:border-cdlc-gold';

// The fleet portal is private to one account: he signs in with the email the invitation was
// sent to, and the portal only ever shows the fleet that matches it.
export default function FleetSignIn({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
    <form onSubmit={submit} className="border border-white/10 bg-white/[0.02] p-5 sm:p-7">
      <p className="font-mono-tech text-[9px] uppercase tracking-[0.22em] text-cdlc-gold">
        Fleet access
      </p>
      <h2 className="mt-2 font-grotesk text-lg font-semibold tracking-tight text-white">
        Sign in to your garage
      </h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-white/45">
        Use the email your invitation was sent to.
      </p>

      <div className="mt-6 space-y-4">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          placeholder="Email"
          className={inputClass}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          placeholder="Password"
          className={inputClass}
        />
      </div>

      {error && (
        <p className="mt-4 border-l-2 border-red-400/60 pl-3 text-[13px] leading-relaxed text-white/60">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-6 flex w-full items-center justify-center gap-2 bg-cdlc-gold px-5 py-3.5 font-mono-tech text-[10px] uppercase tracking-[0.2em] text-black transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : null}
        {busy ? 'Signing in' : 'Sign in'}
        {!busy && <ArrowRight size={13} />}
      </button>
    </form>
  );
}