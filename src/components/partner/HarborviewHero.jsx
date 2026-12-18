import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

// VDS-branded hero for the Harborview Private page. The photograph carries the page: the
// overlay stays light through the middle so the car reads, and darkens only at the top for the
// lockup and at the bottom for the copy. Copy enters with the same soft fade-and-rise rhythm
// as the Harborview Private site, once the opening curtain has lifted.
const EASE = [0.16, 1, 0.3, 1];

export default function HarborviewHero({ heroImage, logoUrl, businessName, animate = true }) {
  const enter = (delay, from = 14) => ({
    initial: { opacity: 0, y: from },
    animate: animate ? { opacity: 1, y: 0 } : { opacity: 0, y: from },
    transition: { duration: 0.8, delay, ease: EASE },
  });

  return (
    <section className="relative isolate flex min-h-[470px] overflow-hidden bg-obsidian sm:min-h-[540px]">
      {heroImage && (
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[80%_50%] sm:object-center"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-obsidian/80 via-obsidian/25 to-obsidian" />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col justify-between px-6 py-7 text-center sm:px-8 sm:py-10 sm:text-left">
        <motion.div
          {...enter(0.1, -10)}
          className="flex items-center justify-center gap-3 sm:justify-start"
        >
          <img src={logoUrl} alt={businessName} className="h-7 w-auto" />
          <span className="h-3.5 w-px bg-vapor/25" />
          <p className="font-mono-tech text-[9px] uppercase tracking-[0.18em] text-gold">
            Harborview Private
          </p>
        </motion.div>

        <div>
          <motion.h1
            {...enter(0.25)}
            className="mx-auto max-w-lg font-display text-[1.75rem] leading-[1.1] tracking-[-0.01em] text-vapor sm:mx-0 sm:text-5xl"
          >
            Mobile detailing, at your door.
          </motion.h1>

          <motion.p
            {...enter(0.38)}
            className="mx-auto mt-3 max-w-[17rem] text-[13px] leading-[1.6] text-vapor/60 sm:mt-4 sm:mx-0 sm:max-w-sm sm:text-base"
          >
            Preferred rates for Harborview Private clients, anywhere in Metro Atlanta.
          </motion.p>

          <motion.a
            {...enter(0.5)}
            href="#reserve"
            className="group mt-6 inline-flex items-center justify-center gap-2 bg-gold px-6 py-3.5 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-obsidian transition-colors hover:bg-gold-light"
          >
            Reserve a detail
            <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
          </motion.a>
        </div>
      </div>
    </section>
  );
}