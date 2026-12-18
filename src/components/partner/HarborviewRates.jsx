import { ArrowUpRight } from 'lucide-react';

// The Harborview rate card, set as an editorial table rather than pricing boxes:
// hairline rules, serif prices, and the whole row is the call to action. Choosing a row
// carries the rate straight into the reserve form below.
export default function HarborviewRates({ rates, selectedRate, onSelect }) {
  return (
    <div className="border-t border-hv-navy/15">
      {rates.map((rate, i) => {
        const active = selectedRate === rate.key;
        return (
          <button
            key={rate.id || rate.key}
            type="button"
            onClick={() => onSelect(rate.key)}
            aria-pressed={active}
            className={`group grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 border-b border-hv-navy/15 py-6 text-left transition-colors sm:gap-8 sm:py-7 ${
              active ? 'bg-hv-navy/[0.04]' : 'hover:bg-hv-navy/[0.03]'
            }`}
          >
            <span className="font-mono-tech text-[10px] tracking-[0.18em] text-hv-teal/70">
              {String(i + 1).padStart(2, '0')}
            </span>

            <span className="min-w-0">
              <span className="block font-display text-xl leading-tight text-hv-navy sm:text-2xl">
                {rate.label}
              </span>
              <span className="mt-1 block font-mono-tech text-[10px] uppercase tracking-[0.16em] text-hv-navy/40">
                Full detail · we come to you
              </span>
            </span>

            <span className="flex items-center gap-4 sm:gap-7">
              <span className="font-display text-2xl leading-none text-hv-navy sm:text-3xl">
                <span className="align-top text-sm text-hv-teal">$</span>
                {rate.price}
              </span>
              <span
                className={`hidden font-mono-tech text-[10px] uppercase tracking-[0.18em] transition-colors sm:inline ${
                  active ? 'text-gold-dark' : 'text-hv-navy/30 group-hover:text-hv-teal'
                }`}
              >
                {active ? 'Selected' : 'Reserve'}
              </span>
              <ArrowUpRight
                size={16}
                className={`shrink-0 transition-all ${
                  active
                    ? 'text-gold-dark'
                    : 'text-hv-navy/25 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-hv-teal'
                }`}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}