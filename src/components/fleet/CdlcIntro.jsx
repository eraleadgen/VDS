import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

// Crème de la Crème's own logo is the loading screen. It sits on solid black inside a set of
// rings, with a bright gold arc sweeping the outer one and a fainter arc turning the other way
// inside it, then the whole veil dissolves straight into the finished portal.
//
// Everything that moves animates only transform or opacity — never a blur, filter or background
// position — which is what keeps this screen perfectly smooth on every device. The mark itself
// is fully decoded before it is shown and is never transformed, so its screen blend stays intact.
const LOGO = 'https://imagedelivery.net/xaKlCos5cTg_1RWzIu_h-A/dd59575d-0db1-44a0-a2ab-f5d256743600/publicContain';
const MIN_HOLD_MS = 1500;
const MAX_WAIT_MS = 5000;
const EXIT_S = 0.8;
const EASE = [0.4, 0, 0.2, 1];

export default function CdlcIntro({ ready = true, onDone }) {
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);
  const [logoReady, setLogoReady] = useState(false);
  const mountedAt = useRef(Date.now());
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  // Decode the wordmark before it is painted, so it never pops in or shifts the line beneath it.
  useEffect(() => {
    let alive = true;
    const img = new Image();
    const show = () => { if (alive) setLogoReady(true); };
    img.onload = show;
    img.onerror = show;
    img.src = LOGO;
    if (img.decode) img.decode().then(show).catch(show);
    return () => { alive = false; };
  }, []);

  // Lift only when the portal is ready AND the mark has had its moment — never on a bare timer,
  // which is what once left a spinner on screen after the intro had already finished.
  useEffect(() => {
    if (exiting) return;
    const elapsed = Date.now() - mountedAt.current;
    if (!ready && elapsed < MAX_WAIT_MS) return;
    const wait = Math.max(0, MIN_HOLD_MS - elapsed);
    const t = setTimeout(() => setExiting(true), wait);
    return () => clearTimeout(t);
  }, [ready, exiting]);

  // Safety net: a failed request must never leave the veil up.
  useEffect(() => {
    const t = setTimeout(() => setExiting(true), MAX_WAIT_MS);
    return () => clearTimeout(t);
  }, []);

  // The page underneath starts its entrance as the veil lifts, so the reveal is one continuous
  // dissolve instead of a blank frame followed by a fade.
  useEffect(() => {
    if (!exiting) return;
    onDoneRef.current?.();
    const t = setTimeout(() => setGone(true), EXIT_S * 1000 + 60);
    return () => clearTimeout(t);
  }, [exiting]);

  if (gone) return null;

  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[110] flex items-center justify-center overflow-hidden bg-obsidian"
      initial={{ opacity: 1, scale: 1 }}
      animate={{ opacity: exiting ? 0 : 1, scale: exiting ? 1.035 : 1 }}
      transition={{ duration: EXIT_S, ease: EASE }}
      style={{ willChange: 'opacity, transform' }}
    >
      {/* Deep field: a warm core light, a key light from above, and a vignette that keeps the
          edges black. All still, so nothing behind the mark can stutter. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(46% 34% at 50% 46%, rgba(197,160,99,0.135) 0%, rgba(197,160,99,0.078) 32%, rgba(197,160,99,0.028) 60%, rgba(197,160,99,0) 88%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 78% at 50% -12%, rgba(255,255,255,0.055) 0%, rgba(255,255,255,0.02) 32%, rgba(255,255,255,0) 66%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,7,9,0.9) 0%, rgba(10,11,13,0) 24%, rgba(10,11,13,0) 74%, rgba(6,7,9,0.94) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(130% 108% at 50% 50%, rgba(0,0,0,0) 36%, rgba(0,0,0,0.26) 64%, rgba(0,0,0,0.62) 100%)',
        }}
      />
      {/* A whisper of grain, which is what stops a large soft gradient from banding on screen. */}
      <div className="grain-noise absolute inset-0" />

      {/* Optics: three still rings give the field structure, a bright gold arc sweeps the outer
          one, a fainter arc turns the other way inside it, and the core breathes. This is the
          motion the wordmark sits in — it reads as a live instrument, not a blurred circle. */}
      <div aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative h-[clamp(320px,84vw,520px)] w-[clamp(320px,84vw,520px)]">
          <span className="absolute inset-0 rounded-full border border-white/[0.055]" />
          <span className="absolute inset-[11%] rounded-full border border-cdlc-gold/[0.09]" />
          <span className="absolute inset-[26%] rounded-full border border-white/[0.045]" />
          <span className="cdlc-sweep absolute inset-0 rounded-full" />
          <span className="cdlc-sweep-back absolute inset-0 rounded-full" />
          <span
            className="cdlc-breathe absolute left-1/2 top-1/2 h-[46%] w-[46%] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(197,160,99,0.22) 0%, rgba(197,160,99,0.07) 48%, rgba(197,160,99,0) 72%)',
            }}
          />
        </div>
      </div>

      <div className="relative flex flex-col items-center px-8">
        {/* Fixed box: the wordmark never nudges the line beneath it while it decodes. */}
        <div className="flex h-[92px] w-[316px] items-center justify-center sm:h-[108px] sm:w-[370px]">
          <img
            src={LOGO}
            alt="Crème de la Crème Exotics"
            className={`block h-full w-full object-contain mix-blend-screen transition-opacity duration-700 ease-out ${
              logoReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.6, ease: 'easeOut' }}
          className="mt-6 font-mono-tech text-[8.5px] uppercase tracking-[0.46em] text-white/55"
        >
          Fleet Portal
        </motion.p>

        <motion.span
          className="mt-4 block h-px w-[150px] origin-center"
          style={{
            background:
              'linear-gradient(90deg, rgba(197,160,99,0) 0%, rgba(197,160,99,0.6) 50%, rgba(197,160,99,0) 100%)',
          }}
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ delay: 0.38, duration: 0.8, ease: 'easeOut' }}
        />

        {/* A short gold light runs the track until the portal is ready — motion that reads as
            loading without a progress bar having to lie about how far along it is. */}
        <div className="relative mt-5 h-px w-[190px] overflow-hidden bg-white/[0.08]">
          <span
            className="cdlc-run absolute inset-y-0 left-0 w-[38%]"
            style={{
              background:
                'linear-gradient(90deg, rgba(197,160,99,0) 0%, rgba(245,225,170,0.9) 50%, rgba(197,160,99,0) 100%)',
            }}
          />
        </div>
      </div>
    </motion.div>
  );
}