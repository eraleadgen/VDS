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
    <section className="relative isolate flex aspect-[16/10] overflow-hidden bg-obsidian sm:aspect-auto sm:min-h-[540px]">
      {heroImage && (
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      )}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(var(--obsidian)/0.62)_0%,transparent_34%,rgb(var(--hv-ivory)/0.96)_100%)]" />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col justify-between px-6 py-7 text-center sm:px-8 sm:py-10">
        <motion.div
          {...enter(0.1, -10)}
          className="flex flex-col items-center gap-2"
        >
          {/* The wordmark is white chrome on a black plate — screen blending drops the plate
              so the lettering sits on the photograph instead of a black square. */}
          <img
            src={logoUrl}
            alt={businessName}
            className="h-14 w-auto mix-blend-screen drop-shadow-[0_1px_8px_rgba(0,0,0,0.5)] sm:h-16"
          />
          <p className="font-mono-tech text-[9px] uppercase tracking-[0.3em] text-hv-ivory/80 sm:text-[10px]">
            Harborview Private
          </p>
        </motion.div>

        <div>
          <motion.h1
            {...enter(0.25)}
            className="whitespace-nowrap font-mono-tech text-[clamp(0.7rem,3.4vw,1.25rem)] uppercase leading-[1.25] tracking-[0.12em] text-hv-deep sm:tracking-[0.16em]"
          >
            Protect your automotive investment.
          </motion.h1>

          <motion.p
            {...enter(0.38)}
            className="mx-auto mt-3 max-w-[19rem] font-mono-tech text-[10px] uppercase leading-[1.9] tracking-[0.14em] text-hv-deep/70 sm:mt-4 sm:max-w-md sm:text-[11px]"
          >
            Preferred rates for Harborview Private clients, anywhere in Metro Atlanta.
          </motion.p>
        </div>
      </div>
    </section>
  );
}