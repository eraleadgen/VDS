import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

// Crème de la Crème's own logo is the loading screen. It settles onto black over a soft gold
// glow, then dissolves straight into the finished portal — the veil only lifts once the fleet
// data is actually ready, so there is never a second loader flashing behind it.
const LOGO = 'https://imagedelivery.net/xaKlCos5cTg_1RWzIu_h-A/dd59575d-0db1-44a0-a2ab-f5d256743600/publicContain';
const MIN_HOLD_MS = 1700;
const MAX_WAIT_MS = 5000;
const EXIT_S = 1.05;
const EASE = [0.4, 0, 0.2, 1];

// One continuous veil — no band edges. Faint enough at the top that the hero photograph is
// already there behind it, so the reveal is a dissolve rather than a curtain being pulled.
const VEIL =
  'linear-gradient(to bottom, rgba(10,11,13,0.72) 0%, rgba(10,11,13,0.9) 42%, rgba(10,11,13,0.97) 72%, rgba(10,11,13,0.99) 100%)';

export default function CdlcIntro({ ready = true, onDone }) {
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);
  const mountedAt = useRef(Date.now());
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  // Lift only when the portal is ready AND the mark has had its moment — never on a bare timer,
  // which is what put a loading spinner on screen after the intro had already finished.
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
    const t = setTimeout(() => setGone(true), EXIT_S * 1000);
    return () => clearTimeout(t);
  }, [exiting]);

  if (gone) return null;

  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[110] flex items-center justify-center overflow-hidden"
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: EXIT_S, ease: EASE }}
    >
      {/* The veil itself fades in, so the very first frame is the photograph rather than a wall. */}
      <motion.div
        className="absolute inset-0"
        style={{ background: VEIL }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />

      {/* Soft gold light behind the mark — the only thing that moves while the intro holds. */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cdlc-gold/12 blur-[110px]"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
      />

      <motion.div
        className="relative flex flex-col items-center px-8"
        animate={exiting ? { opacity: 0, y: -12, scale: 1.02 } : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: EXIT_S * 0.8, ease: 'easeInOut' }}
      >
        {/* Their logo sits on a black plate, so screen blending drops it onto the dark ground.
            The box is reserved at a fixed size: the wordmark never nudges the line beneath it
            while it decodes. */}
        <div className="flex h-[70px] w-[240px] items-center justify-center sm:h-[84px] sm:w-[280px]">
          <motion.img
            src={LOGO}
            alt="Crème de la Crème Exotics"
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="block h-full w-full object-contain mix-blend-screen"
          />
        </div>

        <div className="mt-4 flex w-fit flex-col items-center">
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.5, ease: 'easeOut' }}
            className="font-mono-tech text-[8px] uppercase tracking-[0.46em] text-white/55"
          >
            Fleet Portal
          </motion.p>

          <motion.span
            className="mt-3 block h-px w-[120px] origin-center bg-cdlc-gold/45"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 0.42, duration: 0.6, ease: 'easeOut' }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}