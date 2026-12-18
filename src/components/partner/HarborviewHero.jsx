import { ArrowRight } from 'lucide-react';

// VDS-branded hero for the Harborview partner page — a short, quiet opening:
// who we are, why they're here, and one way forward.
export default function HarborviewHero({ heroImage, logoUrl, businessName }) {
  return (
    <section className="relative isolate overflow-hidden bg-obsidian">
      {heroImage && (
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-obsidian via-obsidian/92 to-obsidian/30" />
      <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/30 to-obsidian/70" />

      <div className="relative mx-auto max-w-6xl px-6 pb-14 pt-10 sm:px-8 sm:pb-24 sm:pt-16">
        <div className="flex items-center gap-3">
          <img src={logoUrl} alt={businessName} className="h-8 w-auto" />
          <span className="h-4 w-px bg-vapor/20" />
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-gold">
            For Harborview Private
          </p>
        </div>

        <h1 className="mt-12 max-w-xl font-display text-[2.5rem] leading-[1.03] tracking-[-0.01em] text-vapor sm:text-6xl">
          A flawless finish.
          <span className="mt-1 block italic text-gold">At your door.</span>
        </h1>

        <p className="mt-5 max-w-md text-[15px] leading-[1.7] text-vapor/55 sm:text-base">
          Mobile detailing at your home or office, anywhere in Metro Atlanta — at a preferred
          flat rate for Harborview clients.
        </p>

        <a
          href="#reserve"
          className="group mt-8 inline-flex items-center justify-center gap-2.5 bg-gold px-7 py-4 font-mono-tech text-[11px] uppercase tracking-[0.2em] text-obsidian transition-colors hover:bg-gold-light"
        >
          Reserve a detail
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
        </a>
      </div>
    </section>
  );
}