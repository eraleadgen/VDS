import { motion } from 'framer-motion';

// VDS-branded hero for the Harborview Private page. The photograph carries the page: the wordmark
// sits at its top, and the copy sits beneath it on the dark ground so nothing covers the car.
// Everything stays hidden while the opening curtain is up, then enters as the veil dissolves.
const EASE = [0.16, 1, 0.3, 1];

export default function HarborviewHero({ heroImage, logoUrl, businessName, animate = true }) {
  const enter = (delay, from = 14) => ({
    initial: { opacity: 0, y: from },
    animate: animate ? { opacity: 1, y: 0 } : { opacity: 0, y: from },
    transition: { duration: 0.8, delay, ease: EASE },
  });

  return (
    <section className="relative isolate bg-obsidian">
      <div className="relative aspect-[4/3] overflow-hidden sm:aspect-[16/7]">
        {heroImage && (
          <img
            src={heroImage}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
        {/* Fades into the page at the bottom so the photograph and the copy meet without an edge. */}
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/65 via-transparent to-obsidian" />

        {/* A dark band behind the wordmark. Its screen blend needs a dark backdrop: over the
            bright sky its chrome washes out to flat white, which reads as the logo changing
            colour the moment the intro veil lifts. */}
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-obsidian/90 via-obsidian/55 to-transparent" />

        {/* Hidden — never faded — while the intro veil is up: an opacity layer here would form a
            stacking context and stop the wordmark's screen blend from reaching the photograph, so
            the logo would visibly change colour the moment the reveal finished. Visibility flips
            instantly under the veil, so the page simply appears as the intro dissolves. */}
        {/* The lockup hugs the very top edge so the lettering clears the car in the photograph. */}
        <div className={`absolute inset-x-0 top-0 px-6 pt-1 sm:pt-2 ${animate ? '' : 'invisible'}`}>
          {/* The lockup only slides in — never fades, for the same reason. */}
          <motion.div
            initial={{ y: -10 }}
            animate={{ y: animate ? 0 : -10 }}
            transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
            className="flex flex-col items-center gap-0 text-center"
          >
            {/* The wordmark is white chrome on a black plate — screen blending drops the plate
                so the lettering sits on the photograph instead of a black square. */}
            <img
              src={logoUrl}
              alt={businessName}
              className={`block h-[5.25rem] w-auto mix-blend-screen sm:h-24 ${animate ? 'hv-logo-shimmer' : ''}`}
            />
            {/* The wrapper shrink-wraps the text, so the rule above it is exactly as long as the
                wordmark line. It also pulls up into the wordmark's own empty plate margin, so the
                rule and text sit right under the lettering. */}
            <div className="-mt-3 flex w-fit flex-col items-center">
              <span className="block h-px w-full bg-hv-ivory/35" />
              <p className="mt-1 font-mono-tech text-[9px] uppercase tracking-[0.3em] text-hv-ivory/80 sm:text-[10px]">
                Harborview Private
              </p>
            </div>
          </motion.div>
        </div>
      </div>

      <div className={`relative -mt-3 px-6 pb-8 text-center sm:pb-12 ${animate ? '' : 'invisible'}`}>
        <motion.h1
          {...enter(0.25)}
          className="gold-shine-text whitespace-nowrap font-mono-tech text-[clamp(0.7rem,3.4vw,1.25rem)] uppercase leading-[1.25] tracking-[0.12em] sm:tracking-[0.16em]"
        >
          Protect your automotive investment.
        </motion.h1>

        <motion.p
          {...enter(0.38)}
          className="mx-auto mt-3 max-w-[19rem] font-mono-tech text-[8px] uppercase leading-[1.9] tracking-[0.14em] text-white sm:mt-4 sm:max-w-md sm:text-[10px]"
        >
          Preferred rates for Harborview Private clients, anywhere in Metro Atlanta.
        </motion.p>
      </div>
    </section>
  );
}