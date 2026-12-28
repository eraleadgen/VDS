import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Loader2, ArrowRight, ArrowLeft } from 'lucide-react';

const inputClass =
  'w-full border-b border-white/15 bg-transparent py-2.5 text-[15px] text-white placeholder:text-white/20 outline-none transition-colors focus:border-cdlc-gold';
const labelClass = 'block font-mono-tech text-[8px] uppercase tracking-[0.24em] text-white/35';

// The invitation does not set a password — the fleet owner creates one here, on the invited
// email, and confirms the 6-digit code the platform sends before the portal opens.
export default function FleetFirstTime({ onSignedIn, onBack }) {
  const [step, setStep] = useState('details');
  const [form, setForm] = useState({ email: '', password: '', confirm: '' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const email = form.email.trim();

  const create = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Those passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await base44.auth.register({ email, password: form.password });
      setStep('code');
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          'We could not create that account. If you already have one, sign in instead.',
      );
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await base44.auth.verifyOtp({ email, otpCode: code.trim() });
      const token = res?.access_token || res?.data?.access_token;
      if (token) base44.auth.setToken(token);
      onSignedIn();
    } catch (err) {
      setError(err?.response?.data?.error || 'That code did not work. Check it and try again.');
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    setBusy(true);
    try {
      await base44.auth.resendOtp(email);
    } catch {
      setError('We could not send a new code just yet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden border border-white/10 bg-white/[0.015] p-6 sm:p-8">
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-cdlc-gold/80 via-cdlc-gold/25 to-transparent" />

      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 font-mono-tech text-[8px] uppercase tracking-[0.22em] text-white/30 transition-colors hover:text-white/60"
      >
        <ArrowLeft size={11} /> Sign in
      </button>

      <h2 className="mt-4 font-grotesk text-[15px] font-semibold uppercase tracking-[0.16em] text-white">
        {step === 'details' ? 'Create your password' : 'Check your email'}
      </h2>
      <p className="mt-2 text-[12.5px] leading-relaxed text-white/45">
        {step === 'details'
          ? 'Use the email your invitation was sent to. You choose the password.'
          : `We sent a 6-digit code to ${email}. Enter it to finish setting up.`}
      </p>

      {step === 'details' ? (
        <form onSubmit={create} className="mt-7 space-y-5">
          <div>
            <label className={labelClass} htmlFor="first-email">Email</label>
            <input
              id="first-email"
              type="email"
              value={form.email}
              onChange={set('email')}
              required
              autoComplete="email"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="first-password">Password</label>
            <input
              id="first-password"
              type="password"
              value={form.password}
              onChange={set('password')}
              required
              autoComplete="new-password"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="first-confirm">Confirm password</label>
            <input
              id="first-confirm"
              type="password"
              value={form.confirm}
              onChange={set('confirm')}
              required
              autoComplete="new-password"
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
            {busy ? 'Creating' : 'Continue'}
            {!busy && <ArrowRight size={13} />}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-7 space-y-5">
          <div>
            <label className={labelClass} htmlFor="first-code">6-digit code</label>
            <input
              id="first-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              className={`${inputClass} font-mono-tech text-[20px] tracking-[0.4em]`}
            />
          </div>

          {error && (
            <p className="border-l-2 border-red-400/60 pl-3 text-[12.5px] leading-relaxed text-white/60">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || code.length < 6}
            className="flex w-full items-center justify-center gap-2 bg-cdlc-gold px-5 py-4 font-mono-tech text-[10px] uppercase tracking-[0.22em] text-black transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : null}
            {busy ? 'Verifying' : 'Open my portal'}
            {!busy && <ArrowRight size={13} />}
          </button>

          <button
            type="button"
            onClick={resend}
            disabled={busy}
            className="w-full text-center font-mono-tech text-[8.5px] uppercase tracking-[0.2em] text-white/30 transition-colors hover:text-white/60"
          >
            Send a new code
          </button>
        </form>
      )}
    </div>
  );
}