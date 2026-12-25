import { motion } from 'framer-motion';

// The portal opens on their own photograph and their logo, exactly as the Harborview page does
// for that partner — the fleet work sits underneath, on the black ground.
const LOGO = 'https://imagedelivery.net/xaKlCos5cTg_1RWzIu_h-A/dd59575d-0db1-44a0-a2ab-f5d256743600/publicContain';
const HERO = 'https://imagedelivery.net/xaKlCos5cTg_1RWzIu_h-A/3a839c64-ff3f-4d1a-9504-bf2b6045d500/public';
const EASE = [0.16, 1, 0.3, 1];

export default function CdlcHero({ animate = true, perCar = 200 }) {
  const enter = (delay, from = 14) => ({
    initial: { opacity: 0, y: from },
    animate: animate ? { opacity: 1, y: 0 } : { opacity: 0, y: from },
    transition: { duration: 0.8, delay, ease: EASE },
  });

  return (
    <section className="relative isolate bg-obsidian">
      <div className="relative aspect-[4/3] overflow-hidden sm:aspect-[16/7]">
        <img
          src={HERO}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/70 via-obsidian/10 to-obsidian" />
        {/* A dark band behind the lockup so the logo's screen blend reads on the photograph. */}
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-obsidian/90 via-obsidian/50 to-transparent" />

        <div className={`absolute inset-x-0 top-0 px-6 ${animate ? '' : 'invisible'}`}>
          <motion.div
            initial={{ y: -10 }}
            animate={{ y: animate ? 0 : -10 }}
            transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
            className="flex justify-center"
          >
            <img
              src={LOGO}
              alt="Crème de la Crème Exotics"
              className="block w-[190px] max-w-[62%] mix-blend-screen sm:w-[230px]"
            />
          </motion.div>
        </div>
      </div>

      <div className={`relative -mt-2 px-6 text-center ${animate ? '' : 'invisible'}`}>
        <motion.h1
          {...enter(0.22)}
          className="font-grotesk text-[clamp(1.15rem,4.8vw,2rem)] font-semibold uppercase leading-[1.12] tracking-[0.05em] text-white"
        >
          Unlimited details.
          <br />
          <span className="text-cdlc-gold">Every car in the fleet.</span>
        </motion.h1>

        <motion.p
          {...enter(0.34)}
          className="mx-auto mt-3 max-w-[22rem] font-mono-tech text-[8.5px] uppercase leading-[1.9] tracking-[0.18em] text-white/55 sm:max-w-md sm:text-[9.5px]"
        >
          Your VDS Gold fleet portal · Private access
        </motion.p>
      </div>

      {/* Three facts, set like their site's feature bar. */}
      <motion.div
        {...enter(0.46, 10)}
        className={`mx-auto mt-7 grid max-w-2xl grid-cols-3 border-y border-white/10 ${animate ? '' : 'invisible'}`}
      >
        {[
          { top: `$${perCar}`, bottom: 'per car / month' },
          { top: 'Unlimited', bottom: 'details included' },
          { top: 'VDS Gold', bottom: 'billed monthly' },
        ].map((item, i) => (
          <div
            key={item.top}
            className={`px-2 py-4 text-center ${i > 0 ? 'border-l border-white/10' : ''}`}
          >
            <p className="font-grotesk text-[13px] font-semibold uppercase tracking-[0.1em] text-cdlc-gold sm:text-[15px]">
              {item.top}
            </p>
            <p className="mt-1 font-mono-tech text-[7.5px] uppercase leading-relaxed tracking-[0.16em] text-white/40 sm:text-[8.5px]">
              {item.bottom}
            </p>
          </div>
        ))}
      </motion.div>
    </section>
  );
}