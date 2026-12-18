import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { setPartnerRef } from '@/lib/partnerRef';
import { useBusinessConfig } from '@/lib/BusinessConfigContext';
import Footer from '@/components/vds/Footer';
import HarborviewHero from '@/components/partner/HarborviewHero';
import HarborviewRates from '@/components/partner/HarborviewRates';
import HarborviewReserve from '@/components/partner/HarborviewReserve';

// Private landing page for Harborview Private clients.
// The visual language is Harborview's own — deep sea navy, ivory, an outlined serif monogram,
// editorial hairlines — carrying VDS's brass accent as the one shared thread. Booking happens
// on this page: rate, vehicle, name, phone. Everything lands in the same Customer / Quote /
// Job pipeline and notifies the team to call and confirm a time.

const PARTNER_CODE = 'harborview';
const HERO_IMAGE = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/579e803666ab0bd0845bd4f5f89756bb_generated_image.png';

const INCLUDED = [
  'Hand wash and clay decontamination',
  'Wheels, tires and wheel wells',
  'Interior vacuum, steam and glass',
  'Leather cleaned and conditioned',
  'Door jambs and exterior trim',
  'Delivered at your home or office',
];

const STEPS = [
  ['01', 'Choose your rate', 'Four flat rates, priced by the vehicle.'],
  ['02', 'Tell us your car', 'Year, make and model — nothing else.'],
  ['03', 'We call to confirm', 'A day and time that suits you, then we arrive.'],
];

const Eyebrow = ({ children, tone = 'teal' }) => (
  <p
    className={`font-mono-tech text-[10px] uppercase tracking-[0.3em] ${
      tone === 'gold' ? 'text-gold' : 'text-hv-teal'
    }`}
  >
    {children}
  </p>
);

export default function HarborviewPartner() {
  const config = useBusinessConfig();
  const [rates, setRates] = useState([]);
  const [selectedRate, setSelectedRate] = useState(null);

  useEffect(() => {
    // Persist attribution immediately so the code survives if the visitor browses elsewhere first.
    setPartnerRef(PARTNER_CODE);
    base44.entities.PartnerRate
      .filter({ partner_code: PARTNER_CODE, is_active: true })
      .then((rows) => setRates((rows || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))))
      .catch(() => {});
  }, []);

  const chooseRate = (key) => {
    setSelectedRate(key);
    const el = document.getElementById('reserve');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div id="top" className="min-h-screen bg-hv-ivory">
      {/* ── Co-brand bar ── */}
      <header className="sticky top-0 z-40 border-b border-hv-ivory/10 bg-hv-deep/92 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6 sm:px-10">
          <a href="#top" className="flex min-w-0 items-center gap-3">
            <span className="font-display text-lg leading-none text-hv-ivory">HV</span>
            <span className="h-4 w-px shrink-0 bg-hv-ivory/20" />
            <span className="truncate font-mono-tech text-[10px] uppercase tracking-[0.26em] text-hv-mist">
              Harborview<span className="hidden sm:inline"> Private</span>
            </span>
            <span className="shrink-0 font-mono-tech text-[10px] text-hv-ivory/25">×</span>
            <span className="shrink-0 font-mono-tech text-[10px] uppercase tracking-[0.26em] text-gold">VDS</span>
          </a>
          <a
            href="#reserve"
            className="shrink-0 bg-gold px-4 py-2 font-mono-tech text-[10px] uppercase tracking-[0.2em] text-hv-deep transition-colors hover:bg-gold-light"
          >
            Reserve
          </a>
        </div>
      </header>

      <HarborviewHero heroImage={HERO_IMAGE} />

      {/* ── Rates ── */}
      <section id="rates" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:px-10 sm:py-28">
          <div className="max-w-xl">
            <Eyebrow>Preferred rates</Eyebrow>
            <h2 className="mt-5 font-display text-3xl leading-[1.1] text-hv-navy sm:text-5xl">
              One flat price,
              <span className="block italic text-hv-teal/80">by the vehicle.</span>
            </h2>
            <p className="mt-6 text-[15px] leading-[1.75] text-hv-navy/55">
              A full interior and exterior detail, at your home or office. No condition
              multipliers, nothing added at the end — the rate you see is the rate you pay.
            </p>
          </div>

          <div className="mt-12">
            {rates.length > 0 ? (
              <HarborviewRates rates={rates} selectedRate={selectedRate} onSelect={chooseRate} />
            ) : (
              <div className="flex h-32 items-center justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-hv-navy/15 border-t-hv-teal" />
              </div>
            )}
          </div>

          <p className="mt-6 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-hv-navy/35">
            Add-ons and paint protection are quoted separately
          </p>
        </div>
      </section>

      {/* ── Reserve ── */}
      <section id="reserve" className="scroll-mt-16 bg-hv-navy">
        <div className="mx-auto grid max-w-6xl gap-14 px-6 py-20 sm:px-10 sm:py-28 lg:grid-cols-[1fr_minmax(0,420px)] lg:gap-20">
          <div>
            <Eyebrow tone="gold">Reserve</Eyebrow>
            <h2 className="mt-5 font-display text-3xl leading-[1.1] text-hv-ivory sm:text-5xl">
              Your rate is
              <span className="block italic text-hv-mist">already applied.</span>
            </h2>
            <p className="mt-6 max-w-md text-[15px] leading-[1.75] text-hv-ivory/55">
              Choose your rate and tell us what you drive. There's no code to remember and nothing
              to mention — we call you back to confirm a day and time.
            </p>

            <div className="mt-12 divide-y divide-hv-ivory/10 border-t border-hv-ivory/10">
              {STEPS.map(([n, title, copy]) => (
                <div key={n} className="flex items-baseline gap-5 py-5">
                  <span className="font-mono-tech text-[10px] tracking-[0.18em] text-gold/70">{n}</span>
                  <div>
                    <p className="font-display text-lg text-hv-ivory">{title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-hv-ivory/45">{copy}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <HarborviewReserve
            rates={rates}
            partnerCode={PARTNER_CODE}
            selectedRate={selectedRate}
            onSelectRate={setSelectedRate}
            phone={config?.business_phone}
          />
        </div>
      </section>

      {/* ── Included ── */}
      <section>
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-20 sm:px-10 sm:py-28 lg:grid-cols-2 lg:gap-20">
          <div>
            <Eyebrow>Every detail included</Eyebrow>
            <h2 className="mt-5 font-display text-3xl leading-[1.1] text-hv-navy sm:text-4xl">
              Considered,
              <span className="block italic text-hv-teal/80">top to bottom.</span>
            </h2>
            <p className="mt-6 max-w-md text-[15px] leading-[1.75] text-hv-navy/55">
              A full detail typically takes two to two and a half hours. We arrive self-contained
              and work around your schedule — at the office while you work, or at home on a
              Saturday morning.
            </p>
          </div>
          <div className="grid gap-x-10 self-center sm:grid-cols-2">
            {INCLUDED.map((item) => (
              <div key={item} className="flex items-start gap-3 border-b border-hv-navy/12 py-3.5">
                <Check size={13} className="mt-1 shrink-0 text-hv-teal" />
                <span className="text-sm leading-snug text-hv-navy/70">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Closing ── */}
      <section className="border-t border-hv-ivory/10 bg-hv-deep">
        <div className="mx-auto max-w-2xl px-6 py-16 text-center sm:px-10 sm:py-20">
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.3em] text-gold">
            Referred by Harborview Private
          </p>
          <p className="mt-5 font-display text-2xl leading-snug text-hv-ivory/85 sm:text-3xl">
            A quiet, considered finish — reserved for the clients of one firm.
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
}