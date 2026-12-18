import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

// Harborview-flavoured opening, echoing the Harborview Private site: the hollow serif HV
// monogram draws itself on the brand navy, the wordmark settles in beneath it, then the
// veil dissolves to reveal the page. Their clients land somewhere that already feels familiar.
const HOLD_MS = 1900;
const EXIT_S = 1.15;
const EASE = [0.4, 0, 0.2, 1];

// One continuous multi-stop veil — no band edges, so nothing reads as a dark block while it
// lifts. It is faint enough at the top that the hero photograph is already there behind it.
const VEIL =
  'linear-gradient(to bottom, rgba(15,30,43,0.62) 0%, rgba(13,26,37,0.84) 38%, rgba(11,22,32,0.95) 68%, rgba(11,22,32,0.97) 100%)';

export default function HarborviewIntro({ onDone }) {
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);
  // Held in a ref so a re-render of the page never restarts the sequence.
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    // The page underneath starts its own entrance as the veil lifts, so the reveal is one
    // continuous dissolve rather than a blank frame followed by a fade.
    const toExit = setTimeout(() => { setExiting(true); onDoneRef.current?.(); }, HOLD_MS);
    const toGone = setTimeout(() => setGone(true), HOLD_MS + EXIT_S * 1000);
    return () => { clearTimeout(toExit); clearTimeout(toGone); };
  }, []);

  if (gone) return null;

  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[110] flex flex-col items-center justify-center overflow-hidden"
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
        transition={{ duration: 0.9, ease: 'easeOut' }}
      />

      {/* Soft teal light behind the mark — the only thing that moves while the intro holds. */}
      <motion.div
        className="absolute left-1/2 top-[40%] h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-hv-teal/20 blur-[100px]"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
      />

      {/* The mark dissolves and eases upward a touch — it never travels with an opaque panel. */}
      <motion.div
        className="relative flex flex-col items-center"
        animate={exiting ? { opacity: 0, y: -14, scale: 1.03 } : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: EXIT_S * 0.8, ease: 'easeInOut' }}
      >
        <svg viewBox="0 0 320 170" className="w-[180px] sm:w-[230px]" fill="none">
          <text
            x="160"
            y="124"
            textAnchor="middle"
            className="hv-draw"
            stroke="rgb(245 242 236)"
            strokeWidth="0.9"
            fill="none"
            style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 126, letterSpacing: '0.01em' }}
          >
            HV
          </text>
        </svg>

        {/* The wrapper shrink-wraps the wordmark, so the rule grows to exactly the length of the
            text instead of a fixed guess. The calc drops the trailing letter-space the tracking
            adds after the last character. */}
        <div className="mt-1 flex w-fit flex-col">
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8, duration: 0.7, ease: 'easeOut' }}
            className="font-mono-tech text-[9px] uppercase tracking-[0.42em] text-hv-ivory/60"
          >
            Harborview Private
          </motion.p>

          <motion.span
            className="mt-2 block h-px w-[calc(100%-0.42em)] origin-left bg-hv-ivory/25"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 0.95, duration: 0.8, ease: 'easeOut' }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}