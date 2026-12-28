import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

// Crème de la Crème's own logo is the loading screen. It sits on solid black, then the whole
// veil dissolves straight into the finished portal — the veil only lifts once the fleet data is
// actually ready, so there is never a second loader flashing behind it.
//
// Deliberately calm: nothing behind the mark moves (no pulsing glow, no scaling, no blurred
// animation) and the mark is fully decoded before it is shown. The only motion is one clean
// opacity dissolve, which is what keeps this screen smooth on every device.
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
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: EXIT_S, ease: EASE }}
      style={{ willChange: 'opacity' }}
    >
      {/* Still, layered light behind the mark: a warm halo with many gentle stops so it has no
          visible rings, a soft key light above it, and a vignette that keeps the edges black.
          Static on purpose — no animated blur or scaling, which read as stuttering before. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(58% 42% at 50% 44%, rgba(197,160,99,0.155) 0%, rgba(197,160,99,0.115) 16%, rgba(197,160,99,0.072) 30%, rgba(197,160,99,0.040) 44%, rgba(197,160,99,0.019) 58%, rgba(197,160,99,0.007) 72%, rgba(197,160,99,0) 88%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 78% at 50% -10%, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.022) 28%, rgba(255,255,255,0.006) 52%, rgba(255,255,255,0) 72%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,7,9,0.85) 0%, rgba(10,11,13,0) 26%, rgba(10,11,13,0) 72%, rgba(6,7,9,0.9) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(130% 110% at 50% 50%, rgba(0,0,0,0) 34%, rgba(0,0,0,0.22) 62%, rgba(0,0,0,0.58) 100%)',
        }}
      />
      {/* A whisper of grain, which is what stops a large soft gradient from banding on screen. */}
      <div className="grain-noise absolute inset-0" />

      <div className="relative flex flex-col items-center px-8">
        {/* Fixed box: the wordmark never nudges the line beneath it while it decodes. */}
        <div className="flex h-[92px] w-[316px] items-center justify-center sm:h-[108px] sm:w-[370px]">
          <img
            src={LOGO}
            alt="Crème de la Crème Exotics"
            className={`block h-full w-full object-contain mix-blend-screen transition-opacity duration-500 ease-out ${
              logoReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>

        <div className="mt-5 flex w-fit flex-col items-center">
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.25, duration: 0.5, ease: 'easeOut' }}
            className="font-mono-tech text-[8.5px] uppercase tracking-[0.46em] text-white/55"
          >
            Fleet Portal
          </motion.p>

          <motion.span
            className="mt-3 block h-px w-[130px] origin-center bg-cdlc-gold/45"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 0.3, duration: 0.55, ease: 'easeOut' }}
          />
        </div>
      </div>
    </motion.div>
  );
}