import { ArrowRight } from 'lucide-react';

// VDS-branded hero for the Harborview partner page. The photograph carries the page: the
// overlay stays light through the middle so the car reads, and darkens only at the top for the
// lockup and at the bottom for the copy.
export default function HarborviewHero({ heroImage, logoUrl, businessName }) {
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
        <div className="flex items-center justify-center gap-3 sm:justify-start">
          <img src={logoUrl} alt={businessName} className="h-7 w-auto" />
          <span className="h-3.5 w-px bg-vapor/25" />
          <p className="font-mono-tech text-[9px] uppercase tracking-[0.18em] text-gold">
            For Harborview Clients
          </p>
        </div>

        <div>
          <h1 className="mx-auto max-w-lg font-display text-[1.75rem] leading-[1.1] tracking-[-0.01em] text-vapor sm:mx-0 sm:text-5xl">
            Mobile detailing, at your door.
          </h1>

          <p className="mx-auto mt-3 max-w-sm text-[13px] leading-[1.65] text-vapor/60 sm:mt-4 sm:mx-0 sm:text-base">
            Preferred rates for Harborview clients. We come to your home or office, anywhere in
            Metro Atlanta.
          </p>

          <a
            href="#reserve"
            className="group mt-6 inline-flex items-center justify-center gap-2 bg-gold px-6 py-3.5 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-obsidian transition-colors hover:bg-gold-light"
          >
            Reserve a detail
            <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
          </a>
        </div>
      </div>
    </section>
  );
}