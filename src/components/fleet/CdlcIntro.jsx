import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

// Crème de la Crème's own logo is the loading screen: it settles onto black over a soft gold
// glow, a hairline draws beneath it, then the whole veil dissolves to reveal the portal.
const LOGO = 'https://imagedelivery.net/xaKlCos5cTg_1RWzIu_h-A/dd59575d-0db1-44a0-a2ab-f5d256743600/publicContain';
const HOLD_MS = 2000;
const EXIT_S = 1.1;
const EASE = [0.4, 0, 0.2, 1];

export default function CdlcIntro({ onDone }) {
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);
  // Held in a ref so a re-render of the page never restarts the sequence.
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    const toExit = setTimeout(() => { setExiting(true); onDoneRef.current?.(); }, HOLD_MS);
    const toGone = setTimeout(() => setGone(true), HOLD_MS + EXIT_S * 1000);
    return () => { clearTimeout(toExit); clearTimeout(toGone); };
  }, []);

  if (gone) return null;

  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[110] flex flex-col items-center justify-center overflow-hidden bg-obsidian"
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: EXIT_S, ease: EASE }}
    >
      {/* Soft gold light behind the mark — the only thing that moves while the intro holds. */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cdlc-gold/15 blur-[110px]"
        initial={{ opacity: 0, scale: 0.75 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 2, ease: 'easeOut' }}
      />

      <motion.div
        className="relative flex flex-col items-center px-8"
        animate={exiting ? { opacity: 0, y: -14, scale: 1.03 } : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: EXIT_S * 0.8, ease: 'easeInOut' }}
      >
        {/* Their logo sits on a black plate, so screen blending drops it onto the dark ground. */}
        <motion.img
          src={LOGO}
          alt="Crème de la Crème Exotics"
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.1, ease: 'easeOut' }}
          className="block w-[210px] max-w-full mix-blend-screen sm:w-[260px]"
        />

        <div className="mt-3 flex w-fit flex-col items-center">
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.75, duration: 0.7, ease: 'easeOut' }}
            className="font-mono-tech text-[8px] uppercase tracking-[0.46em] text-white/60"
          >
            Fleet Portal
          </motion.p>

          <motion.span
            className="mt-3 block h-px w-[120px] origin-center bg-cdlc-gold/50"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 0.95, duration: 0.8, ease: 'easeOut' }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}