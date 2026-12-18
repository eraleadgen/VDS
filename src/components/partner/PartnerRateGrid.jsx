import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

// Partner rate cards. Each card deep-links into the standard booking flow with the partner
// referral code and the chosen rate key, so pricing, notifications and review automations all
// run through the same submitBooking pipeline.
export default function PartnerRateGrid({ rates, partnerCode, variant = 'light' }) {
  const dark = variant === 'dark';
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
      {(rates || []).map((rate) => (
        <div
          key={rate.id || rate.key}
          className={`group flex flex-col justify-between p-5 sm:p-6 transition-colors duration-300 ${
            dark
              ? 'bg-hv-navy/60 border border-white/10 hover:border-gold/50'
              : 'bg-white border border-hv-navy/10 hover:border-hv-teal/50'
          }`}
        >
          <div>
            <p className={`text-[10px] font-mono-tech tracking-[0.2em] mb-3 ${dark ? 'text-hv-mist' : 'text-hv-teal'}`}>
              {rate.label.toUpperCase()}
            </p>
            <p className={`font-display leading-none mb-1 ${dark ? 'text-white' : 'text-hv-navy'}`}>
              <span className={`align-top text-lg ${dark ? 'text-gold' : 'text-hv-teal'}`}>$</span>
              <span className="text-4xl sm:text-5xl">{rate.price}</span>
            </p>
            <p className={`text-[11px] font-mono-tech mb-5 ${dark ? 'text-white/40' : 'text-hv-navy/45'}`}>
              Full detail · we come to you
            </p>
          </div>
          <Link
            to={`/book?ref=${encodeURIComponent(partnerCode)}&tier=${encodeURIComponent(rate.key)}`}
            className={`flex items-center justify-between gap-2 px-3 py-2.5 text-[10px] font-mono-tech tracking-[0.18em] border transition-colors duration-300 ${
              dark
                ? 'border-gold/40 text-gold hover:bg-gold hover:text-hv-deep'
                : 'border-hv-navy/20 text-hv-navy hover:bg-hv-navy hover:text-hv-ivory'
            }`}
          >
            BOOK THIS RATE
            <ArrowRight size={12} className="shrink-0" />
          </Link>
        </div>
      ))}
    </div>
  );
}