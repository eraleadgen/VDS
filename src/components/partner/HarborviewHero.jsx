import { ArrowRight } from 'lucide-react';

// Co-branded hero for the Harborview Private partner page.
// Harborview's own visual language — deep sea navy, an outlined serif monogram, a
// "Clarity. Confidence." headline — carried on VDS's brass accent.
export default function HarborviewHero({ heroImage }) {
  return (
    <section className="relative isolate overflow-hidden bg-hv-deep">
      {heroImage && (
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-hv-deep via-hv-deep/92 to-hv-deep/25" />
      <div className="absolute inset-0 bg-gradient-to-t from-hv-deep via-hv-deep/10 to-hv-deep/60" />

      {/* Oversized outlined monogram — Harborview's signature, kept faint */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 top-1/2 hidden -translate-y-1/2 select-none font-display text-[19rem] leading-none text-transparent md:block"
        style={{ WebkitTextStroke: '1px rgba(245,242,236,0.10)' }}
      >
        HV
      </span>

      <div className="relative mx-auto max-w-6xl px-6 pb-16 pt-24 sm:px-10 sm:pb-24 sm:pt-36">
        <div className="flex items-center gap-4">
          <span className="h-px w-10 bg-gold/70" />
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.32em] text-gold">
            A private rate for Harborview clients
          </p>
        </div>

        <h1 className="mt-8 max-w-2xl font-display text-[2.6rem] leading-[1.02] tracking-[-0.01em] text-hv-ivory sm:text-6xl lg:text-7xl">
          Clarity. Confidence.
          <span className="mt-1 block italic text-hv-mist">A flawless finish.</span>
        </h1>

        <p className="mt-7 max-w-lg text-[15px] leading-[1.75] text-hv-ivory/60 sm:text-lg">
          A preferred rate on mobile detailing, reserved for clients of Harborview Private. We come
          to your home or office anywhere in Metro Atlanta — the same standard of care you give your
          clients, applied to your car.
        </p>

        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
          <a
            href="#reserve"
            className="group inline-flex items-center justify-center gap-2.5 bg-gold px-7 py-4 font-mono-tech text-[11px] uppercase tracking-[0.22em] text-hv-deep transition-colors hover:bg-gold-light"
          >
            Reserve your detail
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
          </a>
          <a
            href="#rates"
            className="inline-flex items-center justify-center border border-hv-ivory/20 px-7 py-4 font-mono-tech text-[11px] uppercase tracking-[0.22em] text-hv-ivory/70 transition-colors hover:border-gold/60 hover:text-hv-ivory"
          >
            Your rates
          </a>
        </div>
      </div>

      {/* Hairline fact strip */}
      <div className="relative border-t border-hv-ivory/10">
        <div className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-hv-ivory/10 px-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-10">
          {[
            ['Metro Atlanta', 'At your home or office'],
            ['Two to two and a half hours', 'A full interior and exterior detail'],
            ['Fully insured', 'Self-contained, we bring everything'],
          ].map(([title, sub]) => (
            <div key={title} className="py-5 sm:px-6 sm:first:pl-0 sm:last:pr-0">
              <p className="font-display text-base text-hv-ivory">{title}</p>
              <p className="mt-1 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-hv-ivory/35">
                {sub}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}