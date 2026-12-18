import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

// Harborview-flavoured opening, echoing the Harborview Private site: the hollow serif HV
// monogram draws itself on the brand navy, the wordmark settles in beneath it, then the
// curtain lifts to reveal the page. Their clients land somewhere that already feels familiar.
const HOLD_MS = 1850;
const EXIT_S = 0.95;

export default function HarborviewIntro({ onDone }) {
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);
  // Held in a ref so a re-render of the page never restarts the sequence.
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    // The page underneath starts its own entrance as the curtain lifts, so the reveal is one
    // continuous move rather than a blank frame followed by a fade.
    const toExit = setTimeout(() => { setExiting(true); onDoneRef.current?.(); }, HOLD_MS);
    const toGone = setTimeout(() => setGone(true), HOLD_MS + EXIT_S * 1000);
    return () => { clearTimeout(toExit); clearTimeout(toGone); };
  }, []);

  if (gone) return null;

  return (
    <motion.div
      aria-hidden
      className="fixed inset-0 z-[110] flex flex-col items-center justify-center overflow-hidden"
      initial={{ y: 0 }}
      animate={{ y: exiting ? '-100%' : 0 }}
      transition={{ duration: EXIT_S, ease: [0.76, 0, 0.24, 1] }}
    >
      {/* A gradient veil rather than a flat wall: the hero photograph stays faintly behind the
          monogram, lit by a soft teal glow. It deepens quickly below the mark so the page's own
          panels never show through as dark blocks. */}
      <div className="absolute inset-0 bg-gradient-to-b from-hv-navy/55 via-hv-deep/90 to-hv-deep" />
      <motion.div
        className="absolute left-1/2 top-[40%] h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-hv-teal/25 blur-[90px]"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.6, ease: 'easeOut' }}
      />
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-obsidian/85 to-transparent" />

      <svg viewBox="0 0 320 170" className="relative w-[180px] sm:w-[230px]" fill="none">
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

      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8, duration: 0.7, ease: 'easeOut' }}
        className="relative mt-1 font-mono-tech text-[9px] uppercase tracking-[0.42em] text-hv-ivory/60"
      >
        Harborview Private
      </motion.p>

      <motion.span
        className="relative mt-5 block h-px bg-hv-ivory/25"
        initial={{ width: 0 }}
        animate={{ width: 96 }}
        transition={{ delay: 0.95, duration: 0.8, ease: 'easeOut' }}
      />
    </motion.div>
  );
}