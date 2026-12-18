import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { setPartnerRef } from '@/lib/partnerRef';
import { useBusinessConfig } from '@/lib/BusinessConfigContext';
import Footer from '@/components/vds/Footer';
import HarborviewHero from '@/components/partner/HarborviewHero';
import HarborviewRates from '@/components/partner/HarborviewRates';
import HarborviewReserve from '@/components/partner/HarborviewReserve';

// Preferred-rate landing page for Harborview Private clients. Kept deliberately short:
// the rate, the day, and the form. VDS is the brand; Harborview is the client we host.
const PARTNER_CODE = 'harborview';
const LOGO = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/6a27779cd_1773368635248-a065bd31-ddf6-4b1c-87dc-3a6080dc60f8.png';
const HERO_IMAGE = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/579e803666ab0bd0845bd4f5f89756bb_generated_image.png';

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
    document.getElementById('reserve')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-obsidian">
      <HarborviewHero
        heroImage={HERO_IMAGE}
        logoUrl={config?.logo_url || LOGO}
        businessName={config?.business_name || 'VDS'}
      />

      {/* ── Rates ── */}
      <section id="rates" className="border-b border-vapor/10">
        <div className="mx-auto max-w-6xl px-6 py-14 sm:px-8 sm:py-20">
          <h2 className="font-display text-2xl leading-tight text-vapor sm:text-4xl">
            Your rates <span className="text-vapor/30">—</span>{' '}
            <span className="italic text-gold">one flat price</span>
          </h2>

          <div className="mt-8">
            {rates.length > 0 ? (
              <HarborviewRates rates={rates} selectedRate={selectedRate} onSelect={chooseRate} />
            ) : (
              <div className="flex h-24 items-center justify-center">
                <div className="vds-spin h-5 w-5 rounded-full border-2 border-vapor/15 border-t-gold" />
              </div>
            )}
          </div>

          <p className="mt-5 font-mono-tech text-[9px] uppercase tracking-[0.16em] text-vapor/25">
            Full interior + exterior · Add-ons quoted separately
          </p>
        </div>
      </section>

      {/* ── Reserve ── */}
      <section id="reserve" className="scroll-mt-4">
        <div className="mx-auto max-w-xl px-6 py-14 sm:px-8 sm:py-20">
          <h2 className="font-display text-2xl leading-tight text-vapor sm:text-4xl">
            Pick your day
          </h2>
          <p className="mt-3 text-[15px] leading-[1.7] text-vapor/55">
            Choose a rate, tell us what you drive, and pick a time. Your Harborview rate is
            applied automatically.
          </p>

          <div className="mt-8">
            <HarborviewReserve
              rates={rates}
              partnerCode={PARTNER_CODE}
              selectedRate={selectedRate}
              onSelectRate={setSelectedRate}
              openWeekdays={openWeekdays}
              phone={config?.business_phone}
            />
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}