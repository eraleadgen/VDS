import { ArrowUpRight } from 'lucide-react';

// The Harborview rate card, set as an editorial table: hairline rules, serif prices, and the
// whole row is the call to action. Choosing a row carries the rate into the form below.
export default function HarborviewRates({ rates, selectedRate, onSelect }) {
  return (
    <div className="border-t border-vapor/10">
      {rates.map((rate, i) => {
        const active = selectedRate === rate.key;
        return (
          <button
            key={rate.id || rate.key}
            type="button"
            onClick={() => onSelect(rate.key)}
            aria-pressed={active}
            className={`group grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-vapor/10 py-5 text-left transition-colors sm:grid-cols-[auto_1fr_auto] sm:gap-6 sm:py-6 ${
              active ? 'bg-gold/[0.06]' : 'hover:bg-vapor/[0.03]'
            }`}
          >
            <span className="hidden font-mono-tech text-[10px] tracking-[0.18em] text-vapor/25 sm:block">
              {String(i + 1).padStart(2, '0')}
            </span>

            <span className="min-w-0">
              <span className="block font-display text-xl leading-tight text-vapor sm:text-2xl">
                {rate.label}
              </span>
              <span className="mt-1 block font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/35 sm:text-[10px]">
                Full detail · we come to you
              </span>
            </span>

            <span className="flex items-center gap-3 sm:gap-6">
              <span className="font-display text-2xl leading-none text-vapor sm:text-3xl">
                <span className="align-top text-sm text-gold">$</span>
                {rate.price}
              </span>
              <span
                className={`hidden font-mono-tech text-[10px] uppercase tracking-[0.16em] transition-colors sm:inline ${
                  active ? 'text-gold' : 'text-vapor/25 group-hover:text-vapor/60'
                }`}
              >
                {active ? 'Selected' : 'Reserve'}
              </span>
              <ArrowUpRight
                size={16}
                className={`shrink-0 transition-all ${
                  active
                    ? 'text-gold'
                    : 'text-vapor/25 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold'
                }`}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}