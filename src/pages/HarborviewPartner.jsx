import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { setPartnerRef } from '@/lib/partnerRef';
import Footer from '@/components/vds/Footer';
import PartnerRateGrid from '@/components/partner/PartnerRateGrid';

// Private landing page for Harborview Private clients.
// Visual language: Harborview's navy / teal / ivory editorial calm, carried on VDS's gold
// accent and monospaced labels. Every booking CTA carries the partner code into /book, so the
// booking runs through the existing scheduler, notifications and review automations.

const PARTNER_CODE = 'harborview';
const HERO_IMAGE = 'https://media.base44.com/images/public/6a191df337222815cd0b1f5e/7cb4b185e0adf0bee77e06c2ba360358_generated_image.png';

const INCLUDED = [
  'Hand wash and clay decontamination',
  'Wheels, tires and wheel wells',
  'Interior vacuum, steam and glass',
  'Leather cleaned and conditioned',
  'Door jambs and exterior trim',
  'Delivered at your home or office',
];

const STEPS = [
  { n: '01', title: 'Choose your vehicle size', copy: 'Four flat rates, priced by the vehicle — nothing added at the end.' },
  { n: '02', title: 'Pick your date and time', copy: 'Live availability, booked in under two minutes.' },
  { n: '03', title: 'We come to you', copy: 'We arrive with everything we need, work quietly, and leave the car finished.' },
];

export default function HarborviewPartner() {
  const [rates, setRates] = useState([]);

  useEffect(() => {
    // Persist attribution immediately so the code survives if the visitor browses elsewhere first.
    setPartnerRef(PARTNER_CODE);
    base44.entities.PartnerRate.filter({ partner_code: PARTNER_CODE, is_active: true })
      .then((rows) => setRates((rows || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))))
      .catch(() => {});
  }, []);

  return (
    <div className="bg-hv-ivory min-h-screen">
      {/* ── Co-brand bar ── */}
      <header className="sticky top-0 z-40 bg-hv-deep/95 backdrop-blur border-b border-white/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono-tech tracking-[0.25em] text-gold">VDS</span>
            <span className="w-px h-4 bg-white/20" />
            <span className="text-xs font-mono-tech tracking-[0.25em] text-white/60">HARBORVIEW</span>
          </div>
          <Link
            to={`/book?ref=${PARTNER_CODE}`}
            className="text-[10px] font-mono-tech tracking-[0.2em] text-hv-deep bg-gold px-4 py-2 hover:bg-gold-light transition-colors"
          >
            BOOK
          </Link>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative bg-hv-deep overflow-hidden">
        <img src={HERO_IMAGE} alt="" className="absolute inset-0 w-full h-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-r from-hv-deep via-hv-deep/85 to-hv-deep/40" />
        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-20 pb-24 sm:pt-28 sm:pb-32">
          <p className="text-[10px] font-mono-tech tracking-[0.35em] text-gold mb-7">
            A PRIVATE RATE FOR HARBORVIEW CLIENTS
          </p>
          <h1 className="font-display text-white text-4xl sm:text-6xl lg:text-7xl leading-[1.05] max-w-3xl mb-7">
            Clarity. Confidence.
            <span className="block text-hv-mist italic">A flawless finish.</span>
          </h1>
          <p className="text-white/60 text-base sm:text-lg leading-relaxed max-w-xl mb-10">
            A preferred rate on mobile detailing for clients of Harborview Private. We come to your
            home or office anywhere in Metro Atlanta — the same standard of care you give your
            clients, applied to your car.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              to={`/book?ref=${PARTNER_CODE}`}
              className="inline-flex items-center justify-center gap-2 bg-gold text-hv-deep px-7 py-4 text-xs font-mono-tech tracking-[0.2em] hover:bg-gold-light transition-colors"
            >
              BOOK AT YOUR RATE <ArrowRight size={14} />
            </Link>
            <a
              href="#rates"
              className="inline-flex items-center justify-center gap-2 border border-white/25 text-white/80 px-7 py-4 text-xs font-mono-tech tracking-[0.2em] hover:border-gold hover:text-gold transition-colors"
            >
              SEE THE RATES
            </a>
          </div>
        </div>
      </section>

      {/* ── Rates ── */}
      <section id="rates" className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-28">
        <div className="max-w-2xl mb-12">
          <p className="text-[10px] font-mono-tech tracking-[0.3em] text-hv-teal mb-5">PREFERRED RATES</p>
          <h2 className="font-display text-hv-navy text-3xl sm:text-5xl leading-tight mb-4">
            One flat price, by the vehicle.
          </h2>
          <p className="text-hv-navy/60 leading-relaxed">
            Full interior and exterior detail, at your home or office. No condition multipliers,
            no surprises at the end — the rate you see is the rate you pay.
          </p>
        </div>
        {rates.length > 0 ? (
          <PartnerRateGrid rates={rates} partnerCode={PARTNER_CODE} />
        ) : (
          <div className="h-40 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-hv-navy/15 border-t-hv-teal rounded-full animate-spin" />
          </div>
        )}
        <p className="text-[11px] font-mono-tech text-hv-navy/40 mt-6">
          Add-ons and paint protection are quoted separately in the booking flow.
        </p>
      </section>

      {/* ── Included ── */}
      <section className="bg-hv-navy">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-28 grid lg:grid-cols-2 gap-12 lg:gap-20">
          <div>
            <p className="text-[10px] font-mono-tech tracking-[0.3em] text-gold mb-5">EVERY DETAIL INCLUDED</p>
            <h2 className="font-display text-white text-3xl sm:text-4xl leading-tight mb-6">
              Considered, top to bottom.
            </h2>
            <p className="text-white/55 leading-relaxed mb-8">
              A full detail typically takes two to two and a half hours. We arrive self-contained
              and work around your schedule — at the office while you work, or at home on a
              Saturday morning.
            </p>
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 text-white/60 text-sm">
                <MapPin size={14} className="text-gold shrink-0" /> Metro Atlanta, at your address
              </div>
              <div className="flex items-center gap-3 text-white/60 text-sm">
                <Clock size={14} className="text-gold shrink-0" /> Two to two and a half hours
              </div>
              <div className="flex items-center gap-3 text-white/60 text-sm">
                <ShieldCheck size={14} className="text-gold shrink-0" /> Fully insured, fully mobile
              </div>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4 self-center">
            {INCLUDED.map((item) => (
              <div key={item} className="flex items-start gap-3 border-b border-white/10 pb-4">
                <Check size={14} className="text-gold mt-0.5 shrink-0" />
                <span className="text-sm text-white/70 leading-snug">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-28">
        <p className="text-[10px] font-mono-tech tracking-[0.3em] text-hv-teal mb-5">HOW IT WORKS</p>
        <div className="grid md:grid-cols-3 gap-10 md:gap-8">
          {STEPS.map((s) => (
            <div key={s.n} className="border-t border-hv-navy/15 pt-6">
              <p className="font-display text-hv-teal/60 text-2xl mb-4">{s.n}</p>
              <h3 className="font-display text-hv-navy text-xl mb-2">{s.title}</h3>
              <p className="text-hv-navy/55 text-sm leading-relaxed">{s.copy}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Closing CTA ── */}
      <section className="bg-hv-deep">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-20 sm:py-24 text-center">
          <h2 className="font-display text-white text-3xl sm:text-4xl leading-tight mb-5">
            Your rate is already applied.
          </h2>
          <p className="text-white/55 leading-relaxed mb-9 max-w-lg mx-auto">
            Booking through this page carries the Harborview rate automatically — no code to
            remember, no mention needed.
          </p>
          <Link
            to={`/book?ref=${PARTNER_CODE}`}
            className="inline-flex items-center justify-center gap-2 bg-gold text-hv-deep px-8 py-4 text-xs font-mono-tech tracking-[0.2em] hover:bg-gold-light transition-colors"
          >
            BOOK YOUR DETAIL <ArrowRight size={14} />
          </Link>
          <p className="text-white/30 text-[11px] font-mono-tech tracking-widest mt-8">
            REFERRED BY HARBORVIEW PRIVATE
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
}