import { motion } from 'framer-motion';

// VDS-branded hero for the Harborview Private page. The photograph carries the page: it stays
// clear through the middle so the car reads, with a soft dark band at the top for the white
// wordmark and an ivory wash at the bottom so the copy sits in deep navy on a bright page.
// Copy enters with the same soft fade-and-rise rhythm as the Harborview Private site, once the
// opening curtain has lifted.
const EASE = [0.16, 1, 0.3, 1];

export default function HarborviewHero({ heroImage, logoUrl, businessName, animate = true }) {
  const enter = (delay, from = 14) => ({
    initial: { opacity: 0, y: from },
    animate: animate ? { opacity: 1, y: 0 } : { opacity: 0, y: from },
    transition: { duration: 0.8, delay, ease: EASE },
  });

  return (
    <section className="relative isolate flex aspect-[4/3] overflow-hidden bg-obsidian sm:aspect-auto sm:min-h-[540px]">
      {heroImage && (
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-[1.13] -translate-y-[6%] object-cover object-center"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-obsidian/70 via-obsidian/20 to-obsidian/85" />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col justify-between px-6 pb-7 pt-4 text-center sm:px-8 sm:pb-10 sm:pt-7">
        {/* The lockup only slides in — never fades. An ancestor opacity below 1 forms its own
            stacking context, which would stop the wordmark's screen blend from reaching the
            photograph, so the logo would visibly change the moment the fade finished. */}
        <motion.div
          initial={{ y: -10 }}
          animate={{ y: animate ? 0 : -10 }}
          transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
          className="flex flex-col items-center gap-0"
        >
          {/* The wordmark is white chrome on a black plate — screen blending drops the plate
              so the lettering sits on the photograph instead of a black square. */}
          <img
            src={logoUrl}
            alt={businessName}
            className="h-14 w-auto mix-blend-screen drop-shadow-[0_1px_8px_rgba(0,0,0,0.5)] sm:h-16"
          />
          <p className="-mt-1 font-mono-tech text-[9px] uppercase tracking-[0.3em] text-hv-ivory/80 sm:text-[10px]">
            Harborview Private
          </p>
        </motion.div>

        <div>
          <motion.h1
            {...enter(0.25)}
            className="whitespace-nowrap font-mono-tech text-[clamp(0.7rem,3.4vw,1.25rem)] uppercase leading-[1.25] tracking-[0.12em] text-gold sm:tracking-[0.16em]"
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
      </div>
    </section>
  );
}