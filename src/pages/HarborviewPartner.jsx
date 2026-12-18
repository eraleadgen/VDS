import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { setPartnerRef } from '@/lib/partnerRef';
import { useBusinessConfig } from '@/lib/BusinessConfigContext';
import Footer from '@/components/vds/Footer';
import HarborviewHero from '@/components/partner/HarborviewHero';
import HarborviewRates from '@/components/partner/HarborviewRates';
import HarborviewReserve from '@/components/partner/HarborviewReserve';

// Preferred-rate landing page for Harborview Private clients.
// VDS is the brand; Harborview is the client we are hosting. Booking happens here: rate,
// vehicle, a real day and time from the live calendar, and a phone number.
const PARTNER_CODE = 'harborview';
const LOGO = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/6a27779cd_1773368635248-a065bd31-ddf6-4b1c-87dc-3a6080dc60f8.png';
const HERO_IMAGE = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/579e803666ab0bd0845bd4f5f89756bb_generated_image.png';

const INCLUDED = [
  'Hand wash and clay decontamination',
  'Wheels, tires and wheel wells',
  'Interior vacuum, steam and glass',
  'Leather cleaned and conditioned',
  'Door jambs and exterior trim',
  'Delivered at your home or office',
];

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

  const openWeekdays = (config?.business_hours || []).filter((h) => !h.closed).map((h) => h.day);

  const chooseRate = (key) => {
    setSelectedRate(key);
    const el = document.getElementById('reserve');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-obsidian">
      <header className="sticky top-0 z-40 glass-header">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6 sm:px-8">
          <a href="#top" className="flex min-w-0 items-center gap-3">
            <img src={config?.logo_url || LOGO} alt={config?.business_name || 'VDS'} className="h-8 w-auto shrink-0" />
            <span className="hidden h-4 w-px shrink-0 bg-vapor/20 sm:block" />
            <span className="truncate font-mono-tech text-[9px] uppercase tracking-[0.2em] text-gold sm:text-[10px]">
              For Harborview Private
            </span>
          </a>
          <a
            href="#reserve"
            className="shrink-0 bg-gold px-4 py-2 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-obsidian transition-colors hover:bg-gold-light"
          >
            Reserve
          </a>
        </div>
      </header>

      <div id="top">
        <HarborviewHero heroImage={HERO_IMAGE} />
      </div>

      {/* ── Rates ── */}
      <section id="rates" className="scroll-mt-16 border-b border-vapor/10">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:px-8 sm:py-24">
          <div className="max-w-xl">
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-gold">Your rates</p>
            <h2 className="mt-4 font-display text-3xl leading-[1.1] text-vapor sm:text-5xl">
              One flat price,
              <span className="block italic text-gold">by the vehicle.</span>
            </h2>
            <p className="mt-5 text-[15px] leading-[1.7] text-vapor/55">
              A full interior and exterior detail, at your home or office. No condition
              multipliers, nothing added at the end — the rate you see is the rate you pay.
            </p>
          </div>

          <div className="mt-10">
            {rates.length > 0 ? (
              <HarborviewRates rates={rates} selectedRate={selectedRate} onSelect={chooseRate} />
            ) : (
              <div className="flex h-28 items-center justify-center">
                <div className="vds-spin h-5 w-5 rounded-full border-2 border-vapor/15 border-t-gold" />
              </div>
            )}
          </div>

          <p className="mt-5 font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/25">
            Add-ons and paint protection are quoted separately
          </p>
        </div>
      </section>

      {/* ── Reserve ── */}
      <section id="reserve" className="scroll-mt-16">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1fr_minmax(0,440px)] lg:gap-16">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-gold">Reserve</p>
            <h2 className="mt-4 font-display text-3xl leading-[1.1] text-vapor sm:text-5xl">
              Pick your day.
              <span className="block italic text-gold">We do the rest.</span>
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-[1.7] text-vapor/55">
              Choose your rate, tell us what you drive, and pick a time from the live calendar.
              Your Harborview rate is applied automatically — there's no code to remember.
            </p>

            <div className="mt-9 divide-y divide-vapor/10 border-t border-vapor/10">
              {[
                ['Hours', 'Monday to Friday, 9am – 5pm'],
                ['Service area', 'Metro Atlanta, at your home or office'],
                ['Weather', 'We never book a day forecast for rain'],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                  <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-vapor/35">{k}</span>
                  <span className="text-[15px] text-vapor/75 sm:text-right">{v}</span>
                </div>
              ))}
            </div>

            {config?.business_phone && (
              <p className="mt-7 text-[15px] text-vapor/55">
                Prefer to call?{' '}
                <a
                  href={`tel:${config.business_phone.replace(/[^0-9+]/g, '')}`}
                  className="text-gold transition-colors hover:text-gold-light"
                >
                  {config.business_phone}
                </a>
              </p>
            )}
          </div>

          <HarborviewReserve
            rates={rates}
            partnerCode={PARTNER_CODE}
            selectedRate={selectedRate}
            onSelectRate={setSelectedRate}
            openWeekdays={openWeekdays}
            phone={config?.business_phone}
          />
        </div>
      </section>

      {/* ── Included ── */}
      <section className="border-t border-vapor/10 bg-asphalt/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:px-8 sm:py-24 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-gold">Every detail included</p>
            <h2 className="mt-4 font-display text-3xl leading-[1.1] text-vapor sm:text-4xl">
              Considered,
              <span className="block italic text-gold">top to bottom.</span>
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-[1.7] text-vapor/55">
              A full detail takes two to two and a half hours. We arrive self-contained and work
              around your schedule — at the office while you work, or at home on a Friday morning.
            </p>
          </div>
          <div className="grid gap-x-8 self-center sm:grid-cols-2">
            {INCLUDED.map((item) => (
              <div key={item} className="flex items-start gap-3 border-b border-vapor/10 py-3.5">
                <Check size={13} className="mt-1 shrink-0 text-gold" />
                <span className="text-sm leading-snug text-vapor/70">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Closing ── */}
      <section className="border-t border-vapor/10">
        <div className="mx-auto max-w-2xl px-6 py-14 text-center sm:px-8 sm:py-20">
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-gold">
            Preferred rate for Harborview Private
          </p>
          <p className="mt-4 font-display text-2xl leading-snug text-vapor/85 sm:text-3xl">
            The same standard of care you give your clients, applied to your car.
          </p>
          <a
            href="#reserve"
            className="mt-8 inline-flex bg-gold px-7 py-4 font-mono-tech text-[11px] uppercase tracking-[0.2em] text-obsidian transition-colors hover:bg-gold-light"
          >
            Reserve a detail
          </a>
        </div>
      </section>

      <Footer />
    </div>
  );
}