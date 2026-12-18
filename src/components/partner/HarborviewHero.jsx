import { ArrowRight } from 'lucide-react';

// VDS-branded hero for the Harborview partner page. Harborview is named as the client;
// the page itself speaks in VDS's own voice — obsidian, brass, Space Grotesk + Fraunces.
const FACTS = [
  ['Mon–Fri', '9am – 5pm'],
  ['Metro Atlanta', 'At your door'],
  ['Fully insured', 'Self-contained'],
];

export default function HarborviewHero({ heroImage }) {
  return (
    <section className="relative isolate overflow-hidden bg-obsidian">
      {heroImage && (
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-obsidian via-obsidian/92 to-obsidian/25" />
      <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/20 to-obsidian/70" />

      <div className="relative mx-auto max-w-6xl px-6 pb-14 pt-14 sm:px-8 sm:pb-24 sm:pt-28">
        <div className="flex items-center gap-3">
          <span className="h-px w-8 bg-gold" />
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-gold">
            VDS <span className="text-vapor/30">×</span> Harborview Private
          </p>
        </div>

        <h1 className="mt-6 max-w-xl font-display text-[2.5rem] leading-[1.03] tracking-[-0.01em] text-vapor sm:text-6xl lg:text-7xl">
          A flawless finish.
          <span className="mt-1 block italic text-gold">At your door.</span>
        </h1>

        <p className="mt-6 max-w-md text-[15px] leading-[1.7] text-vapor/55 sm:text-base">
          Mobile detailing at your home or office, anywhere in Metro Atlanta. Harborview clients
          book at a preferred flat rate — pick a day and we bring the studio to you.
        </p>

        <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
          <a
            href="#reserve"
            className="group inline-flex items-center justify-center gap-2.5 bg-gold px-7 py-4 font-mono-tech text-[11px] uppercase tracking-[0.2em] text-obsidian transition-colors hover:bg-gold-light"
          >
            Reserve a detail
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
          </a>
          <a
            href="#rates"
            className="inline-flex items-center justify-center border border-vapor/20 px-7 py-4 font-mono-tech text-[11px] uppercase tracking-[0.2em] text-vapor/70 transition-colors hover:border-gold/60 hover:text-vapor"
          >
            See your rates
          </a>
        </div>
      </div>

      <div className="relative border-t border-vapor/10">
        <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-vapor/10 px-6 sm:px-8">
          {FACTS.map(([title, sub]) => (
            <div key={title} className="px-3 py-4 first:pl-0 sm:px-6">
              <p className="text-[13px] font-medium text-vapor sm:text-base">{title}</p>
              <p className="mt-0.5 font-mono-tech text-[9px] uppercase tracking-[0.14em] text-vapor/35 sm:text-[10px]">
                {sub}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}