import { useEffect } from 'react';

// The portal opens on their own photograph and their logo, exactly as the Harborview page does
// for that partner. Nothing here animates: the intro veil dissolves over it, which reveals the
// whole hero in one motion — and keeps the logo's screen blend intact, since an animated
// (transformed or faded) wrapper would trap the blend and show its black plate over the photo.
const LOGO = 'https://imagedelivery.net/xaKlCos5cTg_1RWzIu_h-A/dd59575d-0db1-44a0-a2ab-f5d256743600/publicContain';
const HERO = 'https://imagedelivery.net/xaKlCos5cTg_1RWzIu_h-A/3a839c64-ff3f-4d1a-9504-bf2b6045d500/public';

export default function CdlcHero({ perCar = 200 }) {
  // Decode the photograph while the veil is still up, so the reveal never pops.
  useEffect(() => {
    const img = new Image();
    img.src = HERO;
    img.decode?.().catch(() => {});
  }, []);

  return (
    <section className="relative isolate bg-obsidian">
      <div className="relative aspect-[4/3] overflow-hidden sm:aspect-[16/7]">
        <img
          src={HERO}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="absolute inset-0 h-full w-full scale-[1.1] -translate-x-[4%] object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/70 via-obsidian/10 to-obsidian" />
        {/* A dark band behind the lockup so the logo's screen blend reads on the photograph. */}
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-obsidian/90 via-obsidian/50 to-transparent" />

        <div className="absolute inset-x-0 top-0 px-6 pt-4 sm:pt-6">
          <div className="flex justify-center">
            {/* Fixed box: the wordmark never nudges the layout while it decodes. */}
            <div className="flex h-[80px] w-[274px] items-center justify-center sm:h-[100px] sm:w-[343px]">
              <img
                src={LOGO}
                alt="Crème de la Crème Exotics"
                className="block h-full w-full object-contain mix-blend-screen"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="relative -mt-2 px-6 text-center">
        <h1 className="font-grotesk text-[clamp(1.15rem,4.8vw,2rem)] font-semibold uppercase leading-[1.12] tracking-[0.05em] text-white">
          Unlimited details.
          <br />
          <span className="text-cdlc-gold">Every car in the fleet.</span>
        </h1>

        <p className="mx-auto mt-3 max-w-[22rem] font-mono-tech text-[8.5px] uppercase leading-[1.9] tracking-[0.18em] text-white/55 sm:max-w-md sm:text-[9.5px]">
          Your VDS Gold fleet portal · Private access
        </p>
      </div>

      {/* Three facts, set like their site's feature bar. */}
      <div className="mx-auto mt-7 grid max-w-2xl grid-cols-3 border-y border-white/10">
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
      </div>
    </section>
  );
}