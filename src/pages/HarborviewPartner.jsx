import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { setPartnerRef } from '@/lib/partnerRef';
import { useBusinessConfig } from '@/lib/BusinessConfigContext';
import Footer from '@/components/vds/Footer';
import HarborviewHero from '@/components/partner/HarborviewHero';
import HarborviewIntro from '@/components/partner/HarborviewIntro';
import HarborviewReserve from '@/components/partner/HarborviewReserve';

// Preferred-rate landing page for Harborview clients. Two things only: the photograph, and the
// booking form that carries the rates. VDS is the brand; Harborview is the client we host.
const PARTNER_CODE = 'harborview';
const LOGO = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/6a27779cd_1773368635248-a065bd31-ddf6-4b1c-87dc-3a6080dc60f8.png';
const HERO_IMAGE = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/579e803666ab0bd0845bd4f5f89756bb_generated_image.png';

export default function HarborviewPartner() {
  const config = useBusinessConfig();
  const [rates, setRates] = useState([]);
  // The opening curtain plays on arrival; the hero then enters as it lifts.
  const [introDone, setIntroDone] = useState(false);

  useEffect(() => {
    // Persist attribution immediately so the code survives if the visitor browses elsewhere first.
    setPartnerRef(PARTNER_CODE);
    base44.entities.PartnerRate
      .filter({ partner_code: PARTNER_CODE, is_active: true })
      .then((rows) => setRates((rows || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))))
      .catch(() => {});
  }, []);

  const openWeekdays = (config?.business_hours || []).filter((h) => !h.closed).map((h) => h.day);

  return (
    <div className="min-h-screen bg-obsidian">
      <HarborviewIntro onDone={() => setIntroDone(true)} />

      <HarborviewHero
        heroImage={HERO_IMAGE}
        logoUrl={config?.logo_url || LOGO}
        businessName={config?.business_name || 'VDS'}
        animate={introDone}
      />

      <section id="reserve" className="scroll-mt-4">
        <div className="mx-auto max-w-xl px-5 py-8 sm:px-8 sm:py-14">
          <HarborviewReserve
            rates={rates}
            partnerCode={PARTNER_CODE}
            openWeekdays={openWeekdays}
            phone={config?.business_phone}
          />
        </div>
      </section>

      <Footer />
    </div>
  );
}