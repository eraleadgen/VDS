// Valerie Tools — ERA Core Phase 3 (v3 — classification-aware pricing + accurate catalog)
// POST /functions/valerieTools
// Internal tool executor for Valerie's OpenAI function-calling loop. All pricing,
// services, scheduling, and CRM logic lives here — Valerie (the LLM) contains none.
// Reads from BusinessConfig + Customer/Job/Quote/Appointment entities (ERA Core schema).
// Quote delivery routes through sendMessage → Communication Rules Engine.
// Protected by SCHEDULER_TOKEN — called only by the valerie function.
//
// PRICING: Tier resolution matches the pricingEngine exactly — classification key
// first, then pricing group, then first available. This ensures Valerie's quotes
// always match the website's custom pricing engine UI.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { loadBusinessContact } from '../../shared/businessContact.ts';
import { findFleetByPhone, savedAddresses, FLEET_PORTAL_PATH, FLEET_PER_CAR_PRICE } from '../../shared/fleetContext.ts';

function normalizePhone(p) { return p ? p.replace(/[^\d+]/g, '') : ''; }
function toE164(phone) {
  if (!phone) return '';
  let d = phone.replace(/\D/g, '');
  if (d.length === 10) d = '1' + d;
  return d.length >= 10 ? '+' + d : '';
}
function vehicleTier(type) {
  if (!type) return 'sedan_coupe';
  const map = { suv: 'truck_suv', truck: 'truck_suv', 'truck/suv': 'truck_suv', sedan: 'sedan_coupe', coupe: 'sedan_coupe', 'sedan/coupe': 'sedan_coupe' };
  return map[type.toLowerCase()] || (type === 'truck_suv' || type === 'sedan_coupe' ? type : 'sedan_coupe');
}
function serviceKey(service) {
  if (!service) return 'full_detail';
  const s = service.toLowerCase();
  if (s.includes('full')) return 'full_detail';
  if (s.includes('exterior')) return 'exterior_detail';
  if (s.includes('interior')) return 'interior_detail';
  if (s.includes('engine')) return 'engine_bay';
  if (s.includes('headlight')) return 'headlight_restoration';
  if (s.includes('sealant')) return 'ceramic_sealant';
  if (s.includes('correction')) return 'paint_correction';
  if (s.includes('coating')) return 'ceramic_coating';
  if (s.includes('gold')) return 'vds_gold';
  return 'full_detail';
}

async function loadConfig(base44, businessId = 'vds') {
  // Scoped to the caller's tenant. Reading "the first active config" picked whichever tenant
  // happened to sort first, which left Valerie with another business's empty catalog and no
  // customers at all.
  const configs = await base44.asServiceRole.entities.BusinessConfig.filter({ business_id: businessId, is_active: true });
  const cfg = configs && configs[0];
  if (!cfg) return null;
  const bookingUrl = (cfg.website_links && cfg.website_links.booking_url) || 'https://vdsmobile.com/book';
  return { cfg, services: cfg.services || [], classMap: cfg.classification_to_pricing_group || {}, bookingUrl };
}

// Resolve a service tier: classification key first, then pricing group, then first available.
// Matches the pricingEngine logic exactly so Valerie's quotes always match the website.
function resolveTier(svc, classification, pricingGroup) {
  return (svc.tiers || []).find(t => t.tier === classification)
    || (svc.tiers || []).find(t => t.tier === pricingGroup)
    || (svc.tiers || [])[0];
}

// Map a pricing group back to a default classification (for tier lookup when the
// LLM only provides vehicleType=sedan_coupe|truck_suv, not a specific classification).
function defaultClassification(pricingGroup) {
  return pricingGroup === 'truck_suv' ? 'truck_3_row_suv' : 'sedan';
}

// Find a Customer by phone (E.164 exact, then last-10-digit match) or by email.
async function findCustomer(base44, phone, email, businessId = 'vds') {
  if (phone) {
    const e164 = toE164(phone);
    let customers = await base44.asServiceRole.entities.Customer.filter({ business_id: businessId, phone: e164 }).catch(() => []);
    if (!customers.length) {
      const d = phone.replace(/\D/g, '');
      if (d.length >= 10) {
        const all = await base44.asServiceRole.entities.Customer.filter({ business_id: businessId }).catch(() => []);
        customers = (all || []).filter(c => (c.phone || '').replace(/\D/g, '').slice(-10) === d.slice(-10));
      }
    }
    if (customers.length) return customers[0];
  }
  if (email) {
    const e = email.toLowerCase();
    const all = await base44.asServiceRole.entities.Customer.filter({ business_id: businessId }).catch(() => []);
    const found = (all || []).find(c => c.email && c.email.toLowerCase() === e);
    if (found) return found;
  }
  return null;
}

// Find vehicles for a Customer — tries customer_id (new schema), falls back to linked_user_id (old records).
async function findCustomerVehicles(base44, customer, businessId = 'vds') {
  if (!customer) return [];
  let vehicles = await base44.asServiceRole.entities.MemberVehicle.filter({ business_id: businessId, customer_id: customer.id }).catch(() => []);
  if (!vehicles.length && customer.linked_user_id) {
    vehicles = await base44.asServiceRole.entities.MemberVehicle.filter({ business_id: businessId, created_by_id: customer.linked_user_id }).catch(() => []);
  }
  return vehicles || [];
}

function customerFullName(c) { return c ? [c.first_name, c.last_name].filter(Boolean).join(' ') || 'there' : 'there'; }

// ── Action Handlers ────────────────────────────────────────────────────
async function actLookupCustomer(base44, data, businessId) {
  const { phone, email } = data;
  if (!phone && !email) return { error: 'phone or email is required.' };
  const customer = await findCustomer(base44, phone, email, businessId);
  if (!customer) return { success: true, customer: null, found: false };

  const [vehicles, subs, appts] = await Promise.all([
    findCustomerVehicles(base44, customer, businessId),
    base44.asServiceRole.entities.VehicleSubscription.filter({ business_id: businessId, status: 'active' }).catch(() => []),
    // Appointments store the phone as digits (10 or E.164 depending on the booking path), so an
    // exact E.164 match silently returned no history — Valerie could never tell a returning
    // client about their last visit. Match on the last 10 digits instead.
    base44.asServiceRole.entities.Appointment.filter({ business_id: businessId }).catch(() => []),
  ]);
  const vIds = vehicles.map(v => v.id);
  const goldSubs = (subs || []).filter(s => vIds.includes(s.vehicle_id));
  const phoneKey = String(customer.phone || '').replace(/\D/g, '').slice(-10);
  const mine = (appts || []).filter(a =>
    phoneKey && String(a.customer_phone || '').replace(/\D/g, '').slice(-10) === phoneKey
  );
  const recent = mine.filter(a => a.status === 'completed').sort((a, b) => new Date(b.preferred_date || 0) - new Date(a.preferred_date || 0));

  return {
    success: true, found: true,
    customer: {
      customerId: customer.id, name: customerFullName(customer), goldMember: goldSubs.length > 0,
      phone: customer.phone, email: customer.email,
      vehicles: vehicles.map(v => ({ year: v.year, make: v.make, model: v.model, vehicleType: v.vehicle_type || v.pricing_group, isGoldRegistered: v.is_gold_registered })),
      lastService: recent[0]?.service_label || null,
      lastVisit: recent[0]?.preferred_date || null,
      totalVisits: customer.total_jobs || recent.length,
      lifetimeSpend: customer.lifetime_revenue ?? null,
      notes: customer.notes || null,
      preferredContactMethod: customer.preferred_contact_method || 'sms',
    },
  };
}

// A fleet client texts from the number on his FleetAccount. He books in his own portal, so
// this answers the questions he actually asks: which cars are in the garage, which are enrolled,
// and how many details each has had.
async function actLookupFleet(base44, data, businessId) {
  const fleet = await findFleetByPhone(base44, businessId, data.phone);
  if (!fleet) return { success: true, found: false, fleet: null };
  const { account, cars } = fleet;
  const contact = await loadBusinessContact(base44, businessId);
  const perCar = account.per_car_price || FLEET_PER_CAR_PRICE;
  const enrolled = cars.filter((c) => c.is_enrolled !== false);
  return {
    success: true, found: true,
    fleet: {
      brand: account.brand_name,
      owner: account.owner_name || '',
      portalLink: contact.website + FLEET_PORTAL_PATH,
      perCarPrice: perCar,
      subscriptionStatus: account.subscription_status || 'none',
      enrolledCount: enrolled.length,
      monthlyTotal: enrolled.length * perCar,
      addresses: savedAddresses(account),
      cars: cars.map((c) => ({
        id: c.id,
        name: [c.nickname, [c.year, c.make, c.model].filter(Boolean).join(' ')].filter(Boolean).join(' '),
        enrolled: c.is_enrolled !== false,
        washes: c.washes || 0,
      })),
    },
  };
}

async function actCreateQuote(base44, data, config, businessId) {
  const { phone, service, vehicleType, vehicleClassification, vehicleYear, vehicleMake, vehicleModel, vehicleCount = 1 } = data;
  if (!phone) return { error: 'phone is required.' };
  if (!service) return { error: 'service is required.' };

  const pricingGroup = vehicleTier(vehicleType);
  // Use the specific classification if provided (per-classification pricing like Full Detail);
  // otherwise fall back to a default classification for the pricing group.
  const classification = vehicleClassification || defaultClassification(pricingGroup);
  const svcKey = serviceKey(service);
  // Coatings and paint correction are catalogued per tier (ceramic_coating_2yr, paint_correction_stage1…),
  // so an exact key never matched and the quote failed. Fall back to the first service whose key
  // starts with the mapped name.
  const svc = config.services.find(s => s.key === svcKey)
    || config.services.find(s => String(s.key).startsWith(svcKey));
  if (!svc) return { error: `Service '${service}' is not in the catalog.` };

  const tier = resolveTier(svc, classification, pricingGroup);
  if (!tier || tier.price == null) return { error: `No pricing found for ${svc.label} on this vehicle type.` };

  const count = Math.max(1, Number(vehicleCount) || 1);
  const startingPrice = tier.price != null ? tier.price * count : null;
  const vehicleDesc = [vehicleYear, vehicleMake, vehicleModel].filter(Boolean).join(' ') || (pricingGroup === 'truck_suv' ? 'SUV/Truck' : 'Sedan/Coupe');
  const quoteSummary = `${svc.label} — ${pricingGroup === 'truck_suv' ? 'SUV/Truck' : 'Sedan/Coupe'}`;

  const customer = await findCustomer(base44, phone, null, businessId);
  const customerName = customer ? customerFullName(customer) : 'Unknown';
  const customerEmail = customer?.email || '';
  const smsConsent = customer?.sms_consent ?? true;
  const expiration = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const quote = await base44.asServiceRole.entities.Quote.create({
    business_id: businessId,
    customer_name: customerName, customer_phone: toE164(phone), customer_email: customerEmail,
    vehicle_year: String(vehicleYear || ''), vehicle_make: vehicleMake || '', vehicle_model: vehicleModel || '',
    vehicle_type: pricingGroup, requested_services: [svcKey],
    starting_price: startingPrice ?? 0, final_price: startingPrice ?? 0,
    quote_summary: quoteSummary, booking_url: config.bookingUrl,
    expiration_date: expiration, status: 'pending', sms_consent: smsConsent,
  });

  const speech = svc.requires_consultation
    ? `For a ${svc.label} on your ${vehicleDesc}, pricing starts at $${startingPrice}, though the final quote and scheduling need a quick specialist consultation. Would you like me to text you this quote with a booking link?`
    : `For a ${svc.label} on your ${vehicleDesc}, pricing starts at $${startingPrice}. Would you like me to text you this quote with a link to book?`;

  return { success: true, quoteId: quote.id, startingPrice, quoteSummary, bookingUrl: config.bookingUrl, speech };
}

async function actSendQuote(base44, data, config, businessId) {
  let { quoteId } = data;
  const lookupPhone = toE164(data.phone || data.customer_phone);

  if (!quoteId) {
    if (!lookupPhone) return { error: "I need the customer's phone number to find the quote. Ask them for it, then call send_quote again." };
    const quotes = await base44.asServiceRole.entities.Quote.filter({ business_id: businessId, customer_phone: lookupPhone });
    const recent = (quotes || []).filter(q => !q.sms_sent && q.status !== 'expired').sort((a, b) => new Date(b.created_date) - new Date(a.created_date))[0];
    quoteId = recent?.id;
    if (!quoteId) return { error: 'No pending quote found for that number. Create a quote first using create_quote.' };
  }

  const quote = await base44.asServiceRole.entities.Quote.get(quoteId);
  if (!quote) return { error: 'Quote not found.' };
  // Tenant guard: asServiceRole bypasses RLS — reject cross-tenant quote lookups.
  if (quote.business_id && quote.business_id !== businessId) return { error: 'Quote not found.' };

  const firstName = (quote.customer_name || 'there').split(' ')[0];
  const serviceLabel = quote.quote_summary || 'Detail Service';
  const vehicleDesc = [quote.vehicle_year, quote.vehicle_make, quote.vehicle_model].filter(Boolean).join(' ') || 'Vehicle';
  const priceText = quote.final_price != null ? `$${quote.final_price}` : (quote.starting_price != null ? `$${quote.starting_price}` : '—');
  const smsText = `Hi ${firstName}! Here's your VDS quote:\n\n• Service: ${serviceLabel}\n• Vehicle: ${vehicleDesc}\n• Starting Price: ${priceText}\n\nBook online:\n${config.bookingUrl}\n\nReply if you have questions!\n-Valerie`;

  // Deliver the quote through the Rules Engine + sendMessage (consent-aware).
  try {
    await base44.asServiceRole.functions.invoke('sendMessage', {
      customer_phone: lookupPhone || quote.customer_phone,
      message_type: 'quote_delivery', content: smsText,
      customer_name: quote.customer_name, business_id: businessId, scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    });
  } catch (e) { console.error('sendQuote delivery error:', e.message); }

  await base44.asServiceRole.entities.Quote.update(quoteId, { status: 'sent', sms_sent: true });
  return { success: true, sms_text: smsText, speech: "I've sent your quote to your phone — check your texts! Anything else I can help with?" };
}

async function actCheckGoldStatus(base44, data, businessId) {
  const { phone, email } = data;
  if (!phone && !email) return { error: 'phone or email is required.' };
  const customer = await findCustomer(base44, phone, email, businessId);
  if (!customer) return { success: true, active: false };

  const [vehicles, subs, records] = await Promise.all([
    findCustomerVehicles(base44, customer, businessId),
    base44.asServiceRole.entities.VehicleSubscription.filter({ business_id: businessId, status: 'active' }).catch(() => []),
    base44.asServiceRole.entities.ServiceRecord.filter({ business_id: businessId }).catch(() => []),
  ]);
  const vIds = vehicles.map(v => v.id);
  const goldSubs = (subs || []).filter(s => vIds.includes(s.vehicle_id));
  if (!goldSubs.length) return { success: true, active: false };

  const now = new Date();
  const monthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const myRecords = (records || []).filter(r => vIds.includes(r.vehicle_id) && r.month_year === monthYear);
  const interiorUsed = myRecords.filter(r => r.service_type === 'full_detail').length;
  const interiorDetails = Math.max(0, 1 - interiorUsed);

  return {
    success: true, active: true,
    renewalDate: goldSubs[0]?.current_period_end || goldSubs[0]?.started_date || null,
    remainingBenefits: { interiorDetails },
    vehicleCount: goldSubs.length,
  };
}

async function actSpecialistFollowup(base44, data, businessId) {
  const { phone, reason, notes } = data;
  if (!phone) return { error: 'phone is required.' };
  if (!reason) return { error: 'reason is required.' };
  const cleanPhone = toE164(phone);
  const customer = await findCustomer(base44, phone, null, businessId);
  const name = customer ? customerFullName(customer) : 'Customer';

  await base44.asServiceRole.entities.AILog.create({
    business_id: businessId,
    action: 'specialist_followup', customer_phone: cleanPhone, customer_name: name,
    outcome: 'other', raw_request: JSON.stringify({ phone: cleanPhone, reason, notes }),
    raw_response: JSON.stringify({ success: true }),
  });

  return { success: true, speech: `I've flagged this for our specialist team. They'll reach out to you at ${cleanPhone} shortly.` };
}

// ── Team flow: "we just finished the detail for the Hendersons" → review request ──
// Only reachable from the team's own phones (valerie decides that before exposing the tool).
const STOP_WORDS = new Set(['the', 'for', 'job', 'done', 'finished', 'wrapped', 'detail', 'just', 'and', 'with', 'was', 'are', 'our', 'this', 'that', 'them', 'his', 'her', 'today', 'yesterday', 'send', 'review', 'request']);

// Confirming is said as "confirm the Hendersons tomorrow at 10" — the action and day words
// must not be mistaken for the customer's name.
const CONFIRM_STOP_WORDS = new Set([...STOP_WORDS, 'confirm', 'confirmed', 'confirmation', 'appointment', 'appt', 'booking', 'book', 'booked', 'text', 'customer', 'client', 'him', 'tomorrow', 'morning', 'afternoon', 'evening', 'noon', 'lock', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'am', 'pm']);

// Match jobs against what the team typed — customer name tokens, or the phone digits.
function matchJobsByText(jobs, q, stopWords) {
  const qDigits = q.replace(/\D/g, '');
  const tokens = q.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !stopWords.has(w));
  return jobs.filter(j => {
    const name = (j.customer_name || '').toLowerCase();
    if (tokens.length && tokens.some(t => name.includes(t))) return true;
    const phone = (j.customer_phone || '').replace(/\D/g, '');
    if (qDigits.length >= 7 && phone) return phone.slice(-10) === qDigits.slice(-10);
    if (qDigits.length >= 4 && phone) return phone.slice(-10).includes(qDigits.slice(-4));
    return false;
  });
}

// The team answers a candidate list in words ("the Dec 27 at noon one") and the model can pass
// that phrasing through as job_id instead of the id it was handed. Resolve it against the
// appointment's own date and time so a valid choice is never rejected.
function parseDateHint(hint, refYear) {
  const h = String(hint || '');
  const iso = h.match(/\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const named = h.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})/i);
  if (named) {
    const m = months.indexOf(named[1].toLowerCase().slice(0, 3)) + 1;
    return `${refYear}-${String(m).padStart(2, '0')}-${String(Number(named[2])).padStart(2, '0')}`;
  }
  const slash = h.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slash) {
    let y = slash[3] ? Number(slash[3]) : refYear;
    if (y < 100) y += 2000;
    return `${y}-${String(Number(slash[1])).padStart(2, '0')}-${String(Number(slash[2])).padStart(2, '0')}`;
  }
  return '';
}

function parseTimeHint(hint) {
  const h = String(hint || '').toLowerCase();
  if (/\bnoon\b/.test(h)) return '12:00 PM';
  if (/\bmidnight\b/.test(h)) return '12:00 AM';
  const m = h.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
  if (!m) return '';
  let hh = parseInt(m[1], 10) % 12;
  if (m[3] === 'pm') hh += 12;
  return `${hh % 12 === 0 ? 12 : hh % 12}:${m[2] || '00'} ${hh >= 12 ? 'PM' : 'AM'}`;
}

function resolveJobHint(jobs, hint) {
  const list = jobs || [];
  const norm = s => String(s || '').replace(/\s/g, '').toLowerCase();
  const first = list.find(j => j.appointment_date) || {};
  const refYear = Number(String(first.appointment_date || '').slice(0, 4)) || new Date().getFullYear();
  const date = parseDateHint(hint, refYear);
  const time = parseTimeHint(hint);
  if (!date && !time) return null;
  const pool = date ? list.filter(j => j.appointment_date === date) : list;
  if (!pool.length) return null;
  if (time) {
    const byTime = pool.filter(j => norm(j.appointment_time) === norm(time));
    if (byTime.length === 1) return byTime[0];
  }
  return pool.length === 1 ? pool[0] : null;
}

// "We just finished the Hendersons" → the client hears their vehicle is done, the team hears
// back, and a review request goes only if this client has never had one.
async function actCompleteJob(base44, data, businessId) {
  const jobs = await base44.asServiceRole.entities.Job
    .filter({ business_id: businessId }, '-appointment_date', 100)
    .catch(() => []);
  const open = (jobs || []).filter(j => j.status !== 'cancelled');

  let job = null;
  if (data.job_id) {
    job = open.find(j => j.id === data.job_id) || resolveJobHint(open, data.job_id) || null;
  }
  if (!job) {
    const q = String(data.customer || '').trim();
    if (!q) return { error: data.job_id ? "That job is cancelled, or I can't find it." : 'Which customer was that job for?' };
    const matches = matchJobsByText(open, q, STOP_WORDS);

    if (!matches.length) return { error: `I don't have a job matching "${q}".` };
    if (matches.length > 1) {
      return {
        error: 'More than one job matches — which one?',
        candidates: matches.slice(0, 5).map(j => ({
          job_id: j.id, customer: j.customer_name, date: j.appointment_date, service: j.service_label,
        })),
      };
    }
    job = matches[0];
  }

  const r = await base44.asServiceRole.functions.invoke('scheduler', {
    action: 'internal_complete_job', business_id: businessId, job_id: job.id,
    scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
  });
  const res = r?.data ?? r;
  if (!res || res.error) return { error: res?.error || 'The completion notice could not be sent.' };

  const firstName = (job.customer_name || 'there').split(' ')[0];
  const speech = `Marked ${firstName}'s job complete, ${res.client_notified ? 'texted them their vehicle is ready' : "but couldn't reach them"}, and emailed you the details${res.review_request ? ' with the review request' : ' — no review request, they were already asked once'}.`;
  return {
    success: true, customer: job.customer_name,
    client_notified: !!res.client_notified, review_request: res.review_request || null,
    speech,
  };
}

// ── Team flow: "confirm the Hendersons for Friday" → the customer gets their confirmation ──
function formatDayLabel(dateStr, timezone) {
  const s = String(dateStr || '').trim();
  const [y, m, d] = s.split('-').map(Number);
  if (!y || !m || !d) return s;
  // Midday UTC keeps the calendar day intact in every US timezone.
  const dt = new Date(Date.UTC(y, m - 1, d, 15, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: timezone || 'America/New_York',
  }).format(dt);
}

function formatTimeLabel(t) {
  const s = String(t || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return s;
  let h = Number(m[1]);
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m[2]} ${suffix}`;
}

async function actConfirmAppointment(base44, data, config, businessId) {
  const jobs = await base44.asServiceRole.entities.Job
    .filter({ business_id: businessId }, '-appointment_date', 100)
    .catch(() => []);
  const today = new Date().toISOString().split('T')[0];
  const upcoming = (jobs || []).filter(j =>
    j.appointment_date && j.appointment_date >= today &&
    !['cancelled', 'completed', 'review_requested'].includes(j.status)
  );

  let job = null;
  if (data.job_id) {
    job = upcoming.find(j => j.id === data.job_id) || resolveJobHint(upcoming, data.job_id) || null;
  }
  if (!job) {
    const q = String(data.customer || '').trim();
    if (!q) return { error: data.job_id ? 'I could not find that appointment on the calendar.' : 'Which appointment should I confirm?' };
    const matches = matchJobsByText(upcoming, q, CONFIRM_STOP_WORDS);
    if (!matches.length) return { error: `I don't have an upcoming appointment matching "${q}".` };
    if (matches.length > 1) {
      return {
        error: 'More than one appointment matches — which one?',
        candidates: matches.slice(0, 5).map(j => ({
          job_id: j.id, customer: j.customer_name, date: j.appointment_date,
          time: j.appointment_time, service: j.service_label,
        })),
      };
    }
    job = matches[0];
  }

  const firstName = (job.customer_name || 'there').split(' ')[0];
  const when = [formatDayLabel(job.appointment_date, config.cfg.timezone), formatTimeLabel(job.appointment_time)]
    .filter(Boolean).join(' at ');
  const vehicle = job.vehicle_info ? ` for your ${job.vehicle_info}` : '';
  const price = job.final_price != null ? ` The price is $${job.final_price}.` : '';
  const smsText = `Hi ${firstName}! Your ${job.service_label || 'detail'}${vehicle} is confirmed for ${when}.${price} We'll text you when your specialist is on the way. Reply here with any questions. — ${(config.cfg.concierge && config.cfg.concierge.name) || 'Valerie'}`;

  let delivery = { sent: false, channel: 'suppressed' };
  try {
    const r = await base44.asServiceRole.functions.invoke('sendMessage', {
      customer_phone: job.customer_phone, message_type: 'booking_confirmation', content: smsText,
      customer_name: job.customer_name, business_id: businessId, scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    });
    delivery = r?.data || r || delivery;
  } catch (e) { console.error('confirm delivery error:', e.message); }

  if (!delivery?.sent) {
    const why = delivery?.reason || delivery?.error || 'it was blocked';
    return { error: `I couldn't text ${firstName} the confirmation (${why}). The appointment is still on the calendar — give them a call.` };
  }

  await base44.asServiceRole.entities.Job.update(job.id, { status: 'appointment_confirmed' }).catch(() => {});

  // Keep the scheduling mirror in step.
  try {
    const appts = await base44.asServiceRole.entities.Appointment.filter({ business_id: businessId, job_id: job.id }).catch(() => []);
    for (const a of appts || []) {
      if (a.status !== 'confirmed') await base44.asServiceRole.entities.Appointment.update(a.id, { status: 'confirmed' });
    }
  } catch (e) { console.error('appointment mirror update failed:', e.message); }

  // The confirmation email — the real one, with the cancel button. The client already got an
  // acknowledgement when they booked; this tells them it is locked in.
  try {
    const appts = await base44.asServiceRole.entities.Appointment.filter({ business_id: businessId, job_id: job.id }).catch(() => []);
    await base44.asServiceRole.functions.invoke('sendAppointmentConfirmedEmail', {
      job_id: job.id,
      appointment_id: (appts || [])[0]?.id || null,
      business_id: businessId,
      scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    });
  } catch (e) { console.error('Confirmation email failed:', e.message); }

  return {
    success: true, customer: job.customer_name, date: job.appointment_date,
    time: job.appointment_time, channel: delivery.channel || null,
    speech: `Confirmed ${firstName} for ${when} — the text is out.`,
  };
}

// ── Team flow: everything else about a client ──────────────────────────
// The team texts Valerie about clients; she finds the right person, then messages,
// reschedules, cancels, or answers questions about them.
const CLIENT_STOP_WORDS = new Set([...CONFIRM_STOP_WORDS, 'move', 'push', 'reschedule', 'change', 'switch', 'cancel', 'tell', 'say', 'ask', 'let', 'know', 'message', 'msg', 'info', 'number', 'phone', 'when', 'what', 'who', 'about', 'their', 'they', 'them', 'resched']);

// Find the client the team is talking about — CRM records first, then job history
// (so a guest who never registered is still found).
async function findClients(base44, businessId, q) {
  const raw = String(q || '').trim();
  const qDigits = raw.replace(/\D/g, '');
  const tokens = raw.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !CLIENT_STOP_WORDS.has(w));
  if (!tokens.length && qDigits.length < 4) return [];

  const [customers, jobs] = await Promise.all([
    base44.asServiceRole.entities.Customer.filter({ business_id: businessId }, '-created_date', 300).catch(() => []),
    base44.asServiceRole.entities.Job.filter({ business_id: businessId }, '-appointment_date', 200).catch(() => []),
  ]);

  const hit = (name, phone) => {
    const n = String(name || '').toLowerCase();
    const p = String(phone || '').replace(/\D/g, '');
    if (tokens.length && tokens.some(t => n.includes(t))) return true;
    if (qDigits.length >= 7 && p) return p.slice(-10) === qDigits.slice(-10);
    if (qDigits.length >= 4 && p) return p.slice(-10).includes(qDigits.slice(-4));
    return false;
  };
  const keyOf = (phone, name) => String(phone || '').replace(/\D/g, '').slice(-10) || String(name || '').toLowerCase();

  const out = new Map();
  for (const c of customers || []) {
    const name = [c.first_name, c.last_name].filter(Boolean).join(' ');
    if (hit(name, c.phone)) out.set(keyOf(c.phone, name), { customer_id: c.id, name, phone: c.phone });
  }
  for (const j of jobs || []) {
    if (!hit(j.customer_name, j.customer_phone)) continue;
    const k = keyOf(j.customer_phone, j.customer_name);
    if (!out.has(k)) out.set(k, { customer_id: j.customer_id || null, name: j.customer_name, phone: j.customer_phone });
  }
  return [...out.values()];
}

function askWhichClient(matches) {
  return {
    error: 'More than one client matches — which one?',
    candidates: matches.slice(0, 5).map(m => ({ customer: m.name, phone: m.phone })),
  };
}

async function findUpcomingJob(base44, businessId, q, jobId) {
  const jobs = await base44.asServiceRole.entities.Job
    .filter({ business_id: businessId }, '-appointment_date', 100)
    .catch(() => []);
  const today = new Date().toISOString().split('T')[0];
  const upcoming = (jobs || []).filter(j =>
    j.appointment_date && j.appointment_date >= today &&
    !['cancelled', 'completed', 'review_requested'].includes(j.status)
  );
  if (jobId) {
    const job = upcoming.find(j => j.id === jobId) || resolveJobHint(upcoming, jobId);
    if (job) return { job };
  }
  if (!String(q || '').trim()) return { error: 'Which client is this about?' };
  const matches = matchJobsByText(upcoming, String(q).trim(), CONFIRM_STOP_WORDS);
  if (!matches.length) return { error: `I don't have an upcoming appointment matching "${q}".` };
  if (matches.length > 1) {
    return {
      error: 'More than one appointment matches — which one?',
      candidates: matches.slice(0, 5).map(j => ({
        job_id: j.id, customer: j.customer_name, date: j.appointment_date,
        time: j.appointment_time, service: j.service_label,
      })),
    };
  }
  return { job: matches[0] };
}

// "What's Marcus's number / when is the Hendersons' appointment / how much have the Lees spent"
async function actLookupClient(base44, data, businessId) {
  const matches = await findClients(base44, businessId, data.customer);
  if (!matches.length) return { error: `I can't find a client matching "${data.customer}".` };
  if (matches.length > 1) return askWhichClient(matches);
  const m = matches[0];

  const customer = m.customer_id
    ? await base44.asServiceRole.entities.Customer.get(m.customer_id).catch(() => null)
    : await findCustomer(base44, m.phone, null, businessId);
  const vehicles = await findCustomerVehicles(base44, customer, businessId);
  const jobs = await base44.asServiceRole.entities.Job
    .filter({ business_id: businessId }, '-appointment_date', 200)
    .catch(() => []);
  const phoneKey = String(m.phone || '').replace(/\D/g, '').slice(-10);
  const mine = (jobs || []).filter(j =>
    (customer && j.customer_id && j.customer_id === customer.id) ||
    (phoneKey && String(j.customer_phone || '').replace(/\D/g, '').slice(-10) === phoneKey)
  );
  const today = new Date().toISOString().split('T')[0];
  const upcoming = mine
    .filter(j => j.appointment_date && j.appointment_date >= today && !['cancelled', 'completed', 'review_requested'].includes(j.status))
    .sort((a, b) => String(a.appointment_date).localeCompare(String(b.appointment_date)))[0] || null;
  const done = mine.filter(j => ['completed', 'review_requested'].includes(j.status));
  const lastJob = done.sort((a, b) => String(b.appointment_date || '').localeCompare(String(a.appointment_date || '')))[0] || null;

  return {
    success: true,
    client: {
      name: m.name || customerFullName(customer),
      phone: m.phone || customer?.phone || '',
      email: customer?.email || '',
      vehicles: vehicles.map(v => [v.year, v.make, v.model].filter(Boolean).join(' ')),
      completed_jobs: done.length,
      lifetime_revenue: customer?.lifetime_revenue || 0,
      review_status: customer?.review_status || 'no_review',
      upcoming: upcoming
        ? { date: upcoming.appointment_date, time: upcoming.appointment_time, service: upcoming.service_label, status: upcoming.status, price: upcoming.final_price ?? upcoming.estimated_price }
        : null,
      last_job: lastJob
        ? { date: lastJob.appointment_date, service: lastJob.service_label, price: lastJob.final_price ?? lastJob.estimated_price }
        : null,
      notes: customer?.notes || '',
    },
  };
}

// "Text Marcus we're running 20 minutes late"
async function actMessageClient(base44, data, businessId) {
  const text = String(data.message || '').trim();
  if (!text) return { error: 'What should I say to them?' };
  const matches = await findClients(base44, businessId, data.customer);
  if (!matches.length) return { error: `I can't find a client matching "${data.customer}".` };
  if (matches.length > 1) return askWhichClient(matches);
  const m = matches[0];
  if (!m.phone) return { error: `I don't have a phone number for ${m.name}.` };

  const r = await base44.asServiceRole.functions.invoke('sendMessage', {
    customer_phone: m.phone, customer_id: m.customer_id || undefined,
    message_type: 'valerie_reply', content: text,
    customer_name: m.name, business_id: businessId,
    scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
  }).catch(() => null);
  const res = r?.data ?? r;
  if (!res || res.error) return { error: res?.error || 'The message could not be sent.' };
  if (!res.sent) return { error: `I couldn't reach ${m.name} (${res.reason || res.channel || 'blocked'}).` };

  return {
    success: true, customer: m.name, phone: m.phone, channel: res.channel,
    speech: `Sent to ${m.name} by ${res.channel}.`,
  };
}

// "Push the Hendersons to Tuesday at 10" — the appointment is cancelled and the client is texted
// the link to pick a new time themselves, so the old slot frees up right away instead of holding
// a time the client never agreed to.
async function actRescheduleClient(base44, data, config, businessId) {
  const found = await findUpcomingJob(base44, businessId, data.customer, data.job_id);
  if (!found.job) return found;
  const job = found.job;

  const appts = await base44.asServiceRole.entities.Appointment
    .filter({ business_id: businessId, job_id: job.id }).catch(() => []);
  const appt = (appts || [])[0];

  if (appt) {
    const r = await base44.asServiceRole.functions.invoke('scheduler', {
      action: 'cancel', business_id: businessId, appointment_id: appt.id,
      scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    });
    const res = r?.data ?? r;
    if (res && res.error) return { error: res.error };
  } else {
    await base44.asServiceRole.entities.Job.update(job.id, { status: 'cancelled' }).catch(() => {});
  }

  // Where they rebook: a fleet car goes back to the fleet's own portal, a partner-referred
  // client through their partner's page (harborview keeps its own landing page), everyone
  // else to the standard booking link.
  const contact = await loadBusinessContact(base44, businessId);
  let link = contact.bookingUrl;
  if (job.fleet_vehicle_id) {
    link = contact.website + FLEET_PORTAL_PATH;
  } else if (job.customer_id) {
    const cust = await base44.asServiceRole.entities.Customer.get(job.customer_id).catch(() => null);
    if (cust && cust.referred_by_partner_id) {
      const partner = await base44.asServiceRole.entities.Partner.get(cust.referred_by_partner_id).catch(() => null);
      const code = String((partner && partner.referral_code) || '').toLowerCase();
      if (code) link = `${contact.website}/${code}`;
    }
  }

  const firstName = (job.customer_name || 'there').split(' ')[0];
  let delivery = { sent: false };
  if (job.customer_phone) {
    const r2 = await base44.asServiceRole.functions.invoke('sendMessage', {
      customer_phone: job.customer_phone, customer_id: job.customer_id || undefined,
      message_type: 'valerie_reply',
      content: `Hi ${firstName}, we need to reschedule your ${job.service_label || 'detail'}. Your appointment has been canceled — please pick a new time here: ${link}`,
      customer_name: job.customer_name, business_id: businessId,
      scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    }).catch(() => null);
    delivery = r2?.data ?? r2 ?? delivery;
  }

  return {
    success: true, customer: job.customer_name, rebook_link: link,
    notified: !!delivery?.sent, channel: delivery?.channel || null,
    speech: `Canceled ${firstName}'s appointment and ${delivery?.sent ? 'texted them the link to rebook' : "couldn't reach them by text"}.`,
  };
}

// "Cancel the Nguyens"
async function actCancelClient(base44, data, businessId) {
  const found = await findUpcomingJob(base44, businessId, data.customer, data.job_id);
  if (!found.job) return found;
  const job = found.job;

  const appts = await base44.asServiceRole.entities.Appointment
    .filter({ business_id: businessId, job_id: job.id }).catch(() => []);
  const appt = (appts || [])[0];

  if (appt) {
    const r = await base44.asServiceRole.functions.invoke('scheduler', {
      action: 'cancel', business_id: businessId, appointment_id: appt.id,
      scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    });
    const res = r?.data ?? r;
    if (res && res.error) return { error: res.error };
  } else {
    await base44.asServiceRole.entities.Job.update(job.id, { status: 'cancelled' }).catch(() => {});
  }

  return {
    success: true, customer: job.customer_name,
    date: job.appointment_date, time: job.appointment_time,
    speech: `Cancelled ${(job.customer_name || '').split(' ')[0]}'s appointment.`,
  };
}

function actGetServices(config) {
  const catalog = config.services
    .filter(s => s.category !== 'membership')
    .map(svc => ({
      key: svc.key,
      label: svc.label,
      category: svc.category,
      requiresConsultation: svc.requires_consultation || false,
      tiers: (svc.tiers || []).map(t => ({ tier: t.tier, price: t.price, durationMinutes: t.duration_minutes })),
    }));
  return { success: true, services: catalog, classificationToPricingGroup: config.classMap };
}

// ── Main Handler ────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  const t0 = Date.now();
  console.log('valerieTools v3 invoked');
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();

    const SCHEDULER_TOKEN = Deno.env.get('SCHEDULER_TOKEN');
    if (!SCHEDULER_TOKEN || body.scheduler_token !== SCHEDULER_TOKEN) {
      return Response.json({ error: 'Unauthorized.' }, { status: 401 });
    }
    delete body.scheduler_token;

    const action = body.action;
    const data = body.data || {};
    if (!action) return Response.json({ error: 'action is required.' }, { status: 400 });

    // The tenant comes from the caller (valerie passes the business_id it resolved from the
    // Twilio number), falling back to VDS. Never inferred from whichever config loads first.
    const businessId = body.business_id || 'vds';
    const config = await loadConfig(base44, businessId);
    if (!config) return Response.json({ error: 'Business configuration not found.' }, { status: 500 });

    let result = {};
    let outcome = 'other';

    switch (action) {
      case 'lookup_customer':
        result = await actLookupCustomer(base44, data, businessId); outcome = 'info_provided'; break;
      case 'lookup_fleet':
        result = await actLookupFleet(base44, data, businessId); outcome = 'info_provided'; break;
      case 'get_services':
        result = actGetServices(config); outcome = 'info_provided'; break;
      case 'create_quote':
        result = await actCreateQuote(base44, data, config, businessId); outcome = result.success ? 'quote_created' : 'error'; break;
      case 'send_quote':
        result = await actSendQuote(base44, data, config, businessId); outcome = result.success ? 'info_provided' : 'error'; break;
      case 'check_gold_status':
        result = await actCheckGoldStatus(base44, data, businessId); outcome = 'info_provided'; break;
      case 'specialist_followup':
        result = await actSpecialistFollowup(base44, data, businessId); outcome = 'other'; break;
      case 'job_completed':
        result = await actCompleteJob(base44, data, businessId); outcome = result.success ? 'other' : 'error'; break;
      case 'confirm_appointment':
        result = await actConfirmAppointment(base44, data, config, businessId); outcome = result.success ? 'appointment_booked' : 'error'; break;
      case 'lookup_client':
        result = await actLookupClient(base44, data, businessId); outcome = 'info_provided'; break;
      case 'message_client':
        result = await actMessageClient(base44, data, businessId); outcome = result.success ? 'other' : 'error'; break;
      case 'reschedule_client':
        result = await actRescheduleClient(base44, data, config, businessId); outcome = result.success ? 'appointment_booked' : 'error'; break;
      case 'cancel_client':
        result = await actCancelClient(base44, data, businessId); outcome = result.success ? 'other' : 'error'; break;
      case 'check_availability': {
        const r = await base44.asServiceRole.functions.invoke('scheduler', { action: 'check_availability', business_id: businessId, date: data.date, service: data.service, vehicle_type: data.vehicleType });
        result = r?.data ?? r; outcome = 'info_provided'; break;
      }
      case 'book_appointment': {
        const r = await base44.asServiceRole.functions.invoke('scheduler', {
          action: 'book', business_id: businessId, date: data.date, startUtc: data.startUtc, service: data.service,
          vehicle_type: data.vehicleType, customer_name: data.customerName, customer_phone: data.phone,
          customer_email: data.email, vehicle_info: [data.vehicleYear, data.vehicleMake, data.vehicleModel].filter(Boolean).join(' '),
          service_address: data.serviceAddress, notes: data.notes,
        });
        result = r?.data ?? r; outcome = result && result.success ? 'appointment_booked' : 'error'; break;
      }
      case 'reschedule_appointment':
      case 'cancel_appointment': {
        if (!data.appointmentId) {
          result = { error: 'No appointment specified.' }; outcome = 'error'; break;
        }
        if (!data.phone) {
          result = { error: 'Caller phone is required to modify an appointment.' }; outcome = 'error'; break;
        }
        let appt = null;
        try {
          appt = await base44.asServiceRole.entities.Appointment.get(data.appointmentId).catch(() => null);
        } catch (e) { /* not found below */ }
        if (!appt) {
          result = { error: 'Appointment not found.' }; outcome = 'error'; break;
        }
        const callerDigits = normalizePhone(data.phone).replace(/\D/g, '').slice(-10);
        const ownerDigits = (appt.customer_phone || '').replace(/\D/g, '').slice(-10);
        if (!callerDigits || callerDigits !== ownerDigits) {
          result = { error: 'You can only modify appointments booked from your own phone number.' }; outcome = 'error'; break;
        }
        if (action === 'cancel_appointment') {
          const r = await base44.asServiceRole.functions.invoke('scheduler', {
            action: 'cancel', business_id: businessId, appointment_id: data.appointmentId,
            scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
          });
          result = r?.data ?? r; outcome = 'other';
        } else {
          const r = await base44.asServiceRole.functions.invoke('scheduler', {
            action: 'reschedule', business_id: businessId, appointment_id: data.appointmentId, new_startUtc: data.newStartUtc, new_date: data.newDate,
            scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
          });
          result = r?.data ?? r; outcome = result && result.success ? 'appointment_booked' : 'error';
        }
        break;
      }
      default:
        result = { error: `Unknown action: ${action}` }; outcome = 'error';
    }

    try {
      await base44.asServiceRole.entities.AILog.create({
        business_id: businessId,
        action, customer_phone: normalizePhone(data.phone || ''), customer_name: data.customerName || '',
        vehicle_info: [data.vehicleYear, data.vehicleMake, data.vehicleModel].filter(Boolean).join(' '),
        outcome, quote_id: result?.quoteId || '', duration_seconds: Date.now() - t0,
        raw_request: JSON.stringify({ action, data }), raw_response: JSON.stringify(result),
      });
    } catch (e) { console.error('AILog error:', e.message); }

    return Response.json(result);
  } catch (error) {
    console.error('valerieTools error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});