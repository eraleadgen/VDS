// Web Chat — ERA Core AI Chat Widget Backend
// POST /functions/webChat
// Public endpoint (no auth required) — powers the floating chat widget on the website.
// Uses OpenAI tool-calling (gpt-4o-mini) with the same BusinessConfig-grounded system prompt
// pattern as Valerie (SMS concierge). Conversation history stored in ConversationHistory
// keyed by "web:" + conversation_id.
//
// Configurability: persona, greeting, services, pricing, hours, scheduling rules, gold
// membership, and feature flag all come from BusinessConfig — nothing is hardcoded.
// The feature_flags.web_chat_enabled flag toggles the widget off entirely.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { loadConfig, formatCatalog, formatConditions, formatHours, formatGold, formatFaq, callOpenAI } from '../../shared/conciergeHelpers.ts';
import { loadBusinessContact } from '../../shared/businessContact.ts';
import { resolveBusinessIdFromHost } from '../../shared/tenantContext.ts';

// ── Per-IP rate limiter ─────────────────────────────────────────────────
const _rlHits = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const hits = (_rlHits.get(key) || []).filter(ts => now - ts < windowMs);
  if (hits.length >= max) return false;
  hits.push(now);
  _rlHits.set(key, hits);
  return true;
}
function clientIp(req) {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

// ── Prompt builder ─────────────────────────────────────────────────────
// Config helpers imported from shared/conciergeHelpers.ts

function buildSystemPrompt(cfg, partnerText) {
  const c = cfg.concierge || {};
  const name = c.name || 'Valerie';
  const persona = c.persona || 'Warm, professional, concise.';
  const summary = c.business_summary || ('Chat concierge for ' + cfg.business_name + '.');
  const goldLabel = (cfg.membership_plans && cfg.membership_plans[0] && (cfg.membership_plans[0].short_label || cfg.membership_plans[0].label)) || 'Gold';
  const todayStr = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return [
    'You are ' + name + ', the chat concierge for ' + cfg.business_name + '.' + (cfg.tagline ? ' ' + cfg.tagline : ''),
    'ROLE: ' + summary,
    '',
    'PERSONA & FORMAT: ' + persona + ' This is a web chat interface. Keep messages concise and natural (usually 1-4 sentences). You may use short line breaks for lists. Never invent information.',
    'PLAIN TEXT ONLY: this chat does not render markdown. Never use **bold**, bullet glyphs, or [label](url) links — write any link as a bare URL on its own line.',
    '',
    'TODAY\'S DATE: ' + todayStr + '. Use this to resolve relative dates (e.g. "this Thursday", "next Monday") into YYYY-MM-DD format before calling tools that require a date.',
    '',
    'BUSINESS INFO:',
    '- Phone: ' + (cfg.business_phone || 'n/a'),
    '- Email: ' + (cfg.business_email || 'n/a'),
    '- Service areas: ' + (cfg.service_areas || []).join(', '),
    '- Hours: ' + formatHours(cfg),
    '- Timezone: ' + (cfg.timezone || 'America/New_York'),
    '',
    'SERVICES & STARTING PRICES (always say "starting at"):',
    formatCatalog(cfg),
    '',
    'VEHICLE CLASSIFICATIONS & PRICING:',
    '- Some services are priced per vehicle classification: ' + ((cfg.vehicle_classifications || []).map(v => v.label || v.key).join(', ')) + '.',
    '- Others are priced by vehicle group: Sedan/Coupe or Truck/SUV.',
    '- Always confirm the customer vehicle type (and year/make/model) before quoting.',
    '',
    'CONDITION MULTIPLIERS (applied by the pricing engine to the base price):',
    formatConditions(cfg),
    '- Paint protection (PPF or ceramic coating) on the vehicle: 20% discount on the base detail.',
    '- Add-ons are priced at face value (not multiplied by condition).',
    '',
    'SCHEDULING RULES:',
    '- Booking buffer: ' + (cfg.scheduling_rules && cfg.scheduling_rules.booking_buffer_hours != null ? cfg.scheduling_rules.booking_buffer_hours : 24) + 'h',
    '- Minimum notice: ' + (cfg.scheduling_rules && cfg.scheduling_rules.min_notice_hours != null ? cfg.scheduling_rules.min_notice_hours : 24) + 'h',
    '- Slot interval: ' + (cfg.scheduling_rules && cfg.scheduling_rules.slot_interval_minutes != null ? cfg.scheduling_rules.slot_interval_minutes : 60) + ' min',
    '- Max bookings/day: ' + (cfg.scheduling_rules && cfg.scheduling_rules.max_bookings_per_day != null ? cfg.scheduling_rules.max_bookings_per_day : 4),
    '',
    goldLabel + ':',
    formatGold(cfg),
    '- To sign up, direct customers to ' + ((cfg.website_links && cfg.website_links.gold_signup_url) || 'our website') + '.',
    '',
    'CONSULTATION SERVICES (high-ticket — require specialist follow-up):',
    '- Ceramic Coatings and Paint Correction are high-ticket services that require an in-depth consultation. Do NOT attempt to quote these directly.',
    '- When a client asks about ceramic coatings, paint correction, or wants to speak to a team member, use the request_consultation tool to send their contact info and description to our team. Collect their name, phone, and what they need before calling the tool.',
    '- Tell the client that a specialist will reach out to them directly to discuss options and pricing.',
    '',
    'BOOKING & QUOTES — YOU CAN BOOK DIRECTLY IN THE CHAT:',
    '- BOOKING FLOW (follow this order, every step):',
    '  1. Confirm the service type (e.g. full_detail, exterior_detail, interior_detail). Ask if unsure.',
    '  2. Confirm the vehicle classification (coupe, sedan, hatchback, mid_size_suv, truck_3_row_suv, other) and year/make/model. Ask if the customer has not mentioned their vehicle.',
    '  3. Call create_quote with the service(s), vehicle_classification, condition, and add_ons. The quote is the ONLY source of price: never treat a lookup_pricing result as a quote, and never state a price that did not come from create_quote. Tell the customer the final_price it returns.',
    '  4. Call check_availability with the requested date (YYYY-MM-DD), service_type, and vehicle_classification to find open slots. Present the available times to the customer.',
    '  5. Once the customer picks a time, collect their full name, phone number, email address, and service address. These are REQUIRED for booking — the phone and email are used to send booking confirmation and reminder messages.',
    '  6. Call book_appointment with ALL collected fields (name, phone, email, address, service_type, vehicle_classification, vehicle_info, preferred_date, preferred_time) AND the quote_id from step 3. The server rejects any booking without a valid quote_id, so never call book_appointment before step 3 has succeeded. The booking is automatically added to Google Calendar and a specialist is auto-assigned.',
    '  7. Confirm the booking to the customer with the date, time, service, and address. Let them know they will receive a confirmation and reminder via SMS and email.',
    '- If create_quote fails, do NOT book. Tell the customer you could not price it and offer to have a specialist follow up.',
    '- For quotes on standard services (full detail, exterior detail, etc.), the quote is displayed with a "Book Now" button that takes them to the booking page. Offer this as an alternative if the customer wants to see a formal quote first.',
    '- For availability, use check_availability to see open time slots for a specific date. Always convert relative dates to YYYY-MM-DD using TODAY\'S DATE above.',
    '- For pricing questions, use lookup_pricing to get exact starting prices.',
    '',
    'FAQ:',
    formatFaq(cfg),
    '',
    'NAVIGATION & APP GUIDE:',
    '- You are a general assistant helping clients navigate our website and services.',
    '- Booking page: ' + ((cfg.website_links && cfg.website_links.booking_url) || 'our website'),
    '- Membership signup: ' + ((cfg.website_links && cfg.website_links.gold_signup_url) || 'our website'),
    '- Gallery: ' + ((cfg.website_links && cfg.website_links.gallery_url) || 'our website'),
    '- Help clients find the right page for their needs (booking, membership, gallery, FAQ, pricing, services).',
    ...(partnerText ? [
      '',
      'PARTNER CLIENTS & PREFERRED RATES:',
      partnerText,
      '- If a visitor mentions one of these partners, says they are that partner\'s client, or asks about a partner, referral, preferred or discounted rate, send them that partner\'s exact link and tell them to book on that page.',
      '- Those flat rates replace the standard catalog prices for that partner\'s clients. Never quote standard prices to them and never book them at standard rates.',
    ] : []),
    '',
    'TOOL RULES:',
    '- Always confirm the vehicle type (classification) before creating a quote or booking.',
    '- For ceramic coatings, paint correction, or "speak to a team member" requests, use request_consultation — do NOT quote or book these services.',
    '- Execute all required tools FIRST, then write your final reply to the customer.',
    '- When you create a quote, mention the final price and that a "Book Now" button has been provided to take them to the booking page.',
    '- When you book an appointment, confirm the booking details (date, time, service, address) to the customer in your reply.',
    '- The check_availability tool returns times in AM/PM format (e.g. "9:00 AM", "2:00 PM"). Pass the chosen time to book_appointment in the same AM/PM format.',
  ].join('\n');
}

// Partner referral pages, read from the partner rate cards so the concierge always matches
// what those pages actually charge. A referred client who lands on the main site should be
// sent straight to their own page rather than priced from the standard catalog.
async function formatPartners(base44, businessId, appUrl) {
  const rates = await base44.asServiceRole.entities.PartnerRate
    .filter({ business_id: businessId, is_active: true })
    .catch(() => []);
  if (!rates || !rates.length) return '';

  const byCode = new Map();
  for (const r of rates) {
    if (!r.partner_code) continue;
    // Quote the headline full-detail rate only — interior-only and exterior-only rows would
    // otherwise be listed as if they were the partner's detail price.
    if ((r.service || 'full_detail') !== 'full_detail') continue;
    if (!byCode.has(r.partner_code)) byCode.set(r.partner_code, []);
    byCode.get(r.partner_code).push(r);
  }

  const lines = [];
  for (const [code, rows] of byCode) {
    const name = code.charAt(0).toUpperCase() + code.slice(1);
    const rateList = rows
      .slice()
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .map(r => r.label + ' $' + r.price)
      .join(', ');
    lines.push('- ' + name + ' clients: ' + appUrl + '/' + code + ' — ' + rateList + '.');
  }
  return lines.join('\n');
}

// ── Tool definitions (OpenAI function-calling) ─────────────────────────
const TOOLS = [
  { type: 'function', function: {
    name: 'lookup_pricing',
    description: 'Look up the starting price and duration for a service, optionally for a specific vehicle classification.',
    parameters: { type: 'object', properties: {
      service_key: { type: 'string', description: 'Service key from the catalog (e.g. full_detail, exterior_detail)' },
      vehicle_classification: { type: 'string', description: 'Vehicle classification key (coupe, sedan, hatchback, mid_size_suv, truck_3_row_suv, other)' },
    }, required: ['service_key'] },
  } },
  { type: 'function', function: {
    name: 'check_availability',
    description: 'Check available appointment time slots for a specific date. Returns slots in AM/PM format. The slots are computed from Google Calendar busy events, business hours, contractor availability, and the service duration for the vehicle type.',
    parameters: { type: 'object', properties: {
      date: { type: 'string', description: 'Date in YYYY-MM-DD format. Convert relative dates using TODAY\'S DATE from the system prompt.' },
      service_type: { type: 'string', description: 'Service key (e.g. full_detail, exterior_detail, interior_detail)' },
      vehicle_classification: { type: 'string', description: 'Vehicle classification key (coupe, sedan, hatchback, mid_size_suv, truck_3_row_suv, other) — used to determine the correct service duration' },
    }, required: ['date', 'service_type', 'vehicle_classification'] },
  } },
  { type: 'function', function: {
    name: 'create_quote',
    description: 'Create a custom quote for a set of services. Computes the exact price using the pricing engine (base x condition multiplier + add-ons - paint protection discount). Returns a quote ID and booking URL displayed to the customer.',
    parameters: { type: 'object', properties: {
      services: { type: 'array', items: { type: 'string' }, description: 'Array of service keys' },
      vehicle_classification: { type: 'string', description: 'Vehicle classification key' },
      condition: { type: 'string', description: 'Vehicle condition key (e.g. light, moderate, heavy) — optional' },
      add_ons: { type: 'array', items: { type: 'string' }, description: 'Add-on service keys — optional' },
      paint_protection: { type: 'string', enum: ['none', 'paint_protection'], description: 'Existing paint protection — optional' },
    }, required: ['services', 'vehicle_classification'] },
  } },
  { type: 'function', function: {
    name: 'book_appointment',
    description: 'Book an appointment directly through the chat. Collect all required fields from the customer first: name, phone, address, vehicle info, service type, preferred date and time. Use check_availability to find open slots before booking.',
    parameters: { type: 'object', properties: {
      name: { type: 'string', description: 'Customer full name' },
      phone: { type: 'string', description: 'Customer phone number' },
      email: { type: 'string', description: 'Customer email address — required for booking confirmation and reminder emails' },
      address: { type: 'string', description: 'Service address where the vehicle is located' },
      service_type: { type: 'string', description: 'Service key from the catalog (e.g. full_detail, exterior_detail, interior_detail)' },
      vehicle_classification: { type: 'string', description: 'Vehicle classification key (coupe, sedan, hatchback, mid_size_suv, truck_3_row_suv, other)' },
      vehicle_info: { type: 'string', description: 'Vehicle year/make/model (e.g. "2022 BMW M4")' },
      preferred_date: { type: 'string', description: 'YYYY-MM-DD' },
      preferred_time: { type: 'string', description: 'Time slot in AM/PM format (e.g. "10:00 AM") — must match a slot returned by check_availability' },
      quote_id: { type: 'string', description: 'REQUIRED. The quote_id returned by create_quote for this exact service and vehicle classification. The server rejects the booking when it is missing, unknown, no longer open, or does not match the service and vehicle.' },
    }, required: ['name', 'phone', 'email', 'address', 'service_type', 'vehicle_classification', 'vehicle_info', 'preferred_date', 'preferred_time'] },
  } },
  { type: 'function', function: {
    name: 'request_consultation',
    description: 'Request a specialist consultation for high-ticket services (ceramic coatings, paint correction) or when a client wants to speak to a team member. Sends the client contact info and description to the business team who will reach out directly.',
    parameters: { type: 'object', properties: {
      name: { type: 'string', description: 'Client name' },
      phone: { type: 'string', description: 'Client phone number' },
      email: { type: 'string', description: 'Client email — optional' },
      service_interest: { type: 'string', description: 'What the client is interested in (e.g. ceramic_coating, paint_correction, speak_to_team)' },
      description: { type: 'string', description: 'Brief description of what the client needs' },
    }, required: ['name', 'phone', 'service_interest', 'description'] },
  } },
];

// OpenAI call imported from shared/conciergeHelpers.ts

// ── Tool execution ────────────────────────────────────────────────────
async function executeTool(base44, cfg, businessId, name, args) {
  const SCHEDULER_TOKEN = Deno.env.get('SCHEDULER_TOKEN');
  switch (name) {
    case 'lookup_pricing': {
      const svc = (cfg.services || []).find(s => s.key === args.service_key);
      if (!svc) return { error: 'Service not found: ' + args.service_key };
      const map = cfg.classification_to_pricing_group || {};
      const pricingGroup = (args.vehicle_classification && map[args.vehicle_classification]) || 'sedan_coupe';
      const tier = (svc.tiers || []).find(t => t.tier === args.vehicle_classification)
        || (svc.tiers || []).find(t => t.tier === pricingGroup)
        || (svc.tiers || [])[0];
      return {
        service: svc.label,
        starting_price: tier ? tier.price : null,
        duration_minutes: tier ? tier.duration_minutes : null,
        requires_consultation: svc.requires_consultation || false,
        pricing_group: pricingGroup,
      };
    }
    case 'check_availability': {
      // Resolve pricing group from vehicle classification via BusinessConfig mapping
      const classMap = cfg.classification_to_pricing_group || {};
      const pricingGroup = (args.vehicle_classification && classMap[args.vehicle_classification]) || 'sedan_coupe';
      const res = await base44.asServiceRole.functions.invoke('scheduler', {
        action: 'check_availability',
        business_id: businessId,
        service: args.service_type || 'full_detail',
        vehicle_type: pricingGroup,
        date: args.date,
      });
      const data = res?.data || res;
      // Convert 24h "HH:MM" slots to AM/PM format so the LLM can pass them directly to book_appointment
      const toAmPm = (hhmm) => {
        if (!hhmm || !hhmm.includes(':')) return '';
        let h = parseInt(hhmm.split(':')[0], 10);
        const m = String(hhmm.split(':')[1]).padStart(2, '0');
        const ap = h >= 12 ? 'PM' : 'AM';
        if (h > 12) h -= 12;
        if (h === 0) h = 12;
        return h + ':' + m + ' ' + ap;
      };
      const slots = (data && Array.isArray(data.slots)) ? data.slots.map(s => toAmPm(s.time)).filter(Boolean) : [];
      return { date: args.date, available_slots: slots, reason: data?.reason || undefined, vehicle_classification: args.vehicle_classification, service_type: args.service_type };
    }
    case 'create_quote': {
      const res = await base44.asServiceRole.functions.invoke('pricingEngine', {
        scheduler_token: SCHEDULER_TOKEN,
        business_id: businessId,
        services: args.services,
        vehicle_classification: args.vehicle_classification,
        condition: args.condition,
        add_ons: args.add_ons,
        paint_protection: args.paint_protection,
      });
      const data = res?.data || res;
      if (data.error) return { error: data.error };
      const quote = await base44.asServiceRole.entities.Quote.create({
        business_id: businessId,
        requested_services: args.services,
        vehicle_classification: args.vehicle_classification,
        condition: args.condition || null,
        add_ons: args.add_ons || [],
        paint_protection: args.paint_protection || 'none',
        starting_price: data.base_price,
        final_price: data.starting_price,
        estimated_duration_minutes: data.estimated_duration_minutes,
        quote_summary: data.quote_summary,
        booking_url: data.booking_url,
        status: 'pending',
      });
      return {
        quote_id: quote.id,
        final_price: data.starting_price,
        quote_summary: data.quote_summary,
        estimated_duration: data.estimated_duration,
        requires_consultation: data.requires_consultation,
        booking_url: data.booking_url,
      };
    }
    case 'book_appointment': {
      // Server-side quote gate. The prompt asks the model to quote first, but a model can skip
      // the step or invent an id — so the rule is enforced here, where it cannot be argued with.
      if (!args.quote_id) {
        return { error: 'A quote is required before booking. Call create_quote first, then retry book_appointment with the returned quote_id. Nothing was booked.' };
      }
      const quote = await base44.asServiceRole.entities.Quote.get(args.quote_id).catch(() => null);
      if (!quote) {
        return { error: 'That quote_id does not exist. Call create_quote and retry with the new quote_id. Nothing was booked.' };
      }
      if (quote.business_id && quote.business_id !== businessId) {
        return { error: 'That quote belongs to a different business. Call create_quote and retry. Nothing was booked.' };
      }
      if (!['pending', 'sent'].includes(quote.status)) {
        return { error: 'That quote is no longer open (status: ' + quote.status + '). Call create_quote and retry. Nothing was booked.' };
      }
      if (!(quote.requested_services || []).includes(args.service_type)) {
        return { error: 'That quote does not cover ' + args.service_type + '. Call create_quote for this service and retry. Nothing was booked.' };
      }
      if (quote.vehicle_classification !== args.vehicle_classification) {
        return { error: 'That quote is for ' + (quote.vehicle_classification || 'no vehicle') + ', not ' + args.vehicle_classification + '. Call create_quote for this vehicle and retry. Nothing was booked.' };
      }

      // Resolve pricing group from vehicle classification via BusinessConfig mapping
      const map = cfg.classification_to_pricing_group || {};
      const pricingGroup = (args.vehicle_classification && map[args.vehicle_classification]) || 'sedan_coupe';
      const res = await base44.asServiceRole.functions.invoke('submitBooking', {
        scheduler_token: SCHEDULER_TOKEN,
        business_id: businessId,
        name: args.name,
        phone: args.phone,
        email: args.email || '',
        address: args.address,
        service_type: args.service_type,
        vehicle_type: pricingGroup,
        vehicle_classification: args.vehicle_classification,
        vehicle_info: args.vehicle_info,
        preferred_date: args.preferred_date,
        preferred_time: args.preferred_time,
        quote_id: args.quote_id,
        sms_consent: true,
      });
      const data = res?.data || res;
      return {
        success: data.success,
        job_id: data.job_id,
        google_calendar_event_id: data.google_calendar_event_id,
        error: data.error,
      };
    }
    case 'request_consultation': {
      try {
        const contact = await loadBusinessContact(base44, businessId);
        const serviceLabels = { ceramic_coating: 'Ceramic Coating', paint_correction: 'Paint Correction', speak_to_team: 'Speak to a Team Member' };
        const interestLabel = serviceLabels[args.service_interest] || args.service_interest;
        // Escape all visitor-controlled tool arguments before interpolating into the HTML
        // email body to prevent HTML injection (CWE-79). Tool args are extracted from the
        // visitor's free-text chat message by the LLM, so they are untrusted.
        const esc = (s) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/\//g, '&#x2F;');
        const eName = esc(args.name);
        const ePhone = esc(args.phone);
        const eEmail = esc(args.email);
        const eInterest = esc(interestLabel);
        const eDesc = esc(args.description);
        const subject = 'Consultation Request — ' + eInterest + ' — ' + eName;
        const html = '<!DOCTYPE html><html><body style="font-family:sans-serif;background:#0A0B0D;color:#E2E8F0;padding:24px;">'
          + '<h2 style="color:#D4AF37;margin:0 0 16px 0;">Consultation Request</h2>'
          + '<table style="width:100%;border-collapse:collapse;">'
          + '<tr><td style="padding:6px 0;color:#94A3B8;font-size:12px;text-transform:uppercase;">Service Interest</td><td style="padding:6px 0;color:#E2E8F0;font-weight:600;">' + eInterest + '</td></tr>'
          + '<tr><td style="padding:6px 0;color:#94A3B8;font-size:12px;text-transform:uppercase;">Client Name</td><td style="padding:6px 0;color:#E2E8F0;font-weight:600;">' + eName + '</td></tr>'
          + '<tr><td style="padding:6px 0;color:#94A3B8;font-size:12px;text-transform:uppercase;">Phone</td><td style="padding:6px 0;color:#E2E8F0;font-weight:600;">' + ePhone + '</td></tr>'
          + (eEmail ? '<tr><td style="padding:6px 0;color:#94A3B8;font-size:12px;text-transform:uppercase;">Email</td><td style="padding:6px 0;color:#E2E8F0;font-weight:600;">' + eEmail + '</td></tr>' : '')
          + '</table>'
          + '<p style="margin:16px 0 6px 0;color:#94A3B8;font-size:12px;text-transform:uppercase;">Description</p>'
          + '<div style="background:#14161A;padding:14px;border-radius:8px;border:1px solid rgba(212,175,55,0.15);color:#CBD5E1;line-height:1.6;">' + eDesc + '</div>'
          + '<p style="color:#64748B;font-size:11px;margin-top:20px;">This consultation request was submitted via the web chat widget.</p>'
          + '</body></html>';
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: contact.internalEmail,
          subject,
          body: html,
          from_name: contact.businessName,
        });
        return { success: true, message: 'Consultation request sent. A specialist will reach out directly.' };
      } catch (e) {
        return { error: e.message };
      }
    }
    default:
      return { error: 'Unknown tool: ' + name };
  }
}

// Deterministic short fingerprint (SHA-256, first 16 hex chars) of the exact system prompt
// sent to the model. Instrumentation only — lets a run's prompt be matched to source.
async function shortPromptHash(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ── Main ───────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Rate limit — public endpoint, no auth required.
    const ip = clientIp(req);
    if (!rateLimit('webChat:' + ip, 30, 15 * 60 * 1000)) {
      return Response.json({ error: 'Too many messages. Please try again later.' }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const { message, conversation_id } = body;
    if (!message || !message.trim()) return Response.json({ error: 'message is required.' }, { status: 400 });
    if (!conversation_id) return Response.json({ error: 'conversation_id is required.' }, { status: 400 });

    // Phase 4: resolve business_id from the request hostname (multi-tenant).
    const businessId = await resolveBusinessIdFromHost(base44, req);
    const cfg = await loadConfig(base44, businessId);
    if (!cfg) return Response.json({ error: 'BusinessConfig not found.' }, { status: 500 });

    // Respect the feature flag — admins can disable the widget from BusinessConfig.
    if (cfg.feature_flags && cfg.feature_flags.web_chat_enabled === false) {
      return Response.json({ error: 'Web chat is not available.' }, { status: 403 });
    }

    const sessionKey = 'web:' + conversation_id;

    // Load conversation history (last 20 exchanges), order chronologically.
    const history = await base44.asServiceRole.entities.ConversationHistory.filter(
      { business_id: businessId, customer_phone: sessionKey }, '-created_date', 20
    ).catch(() => []);
    const ordered = history.slice().reverse();

    // Absolute base URL for links the concierge sends (partner pages). Server-set header —
    // never derived from the request's Origin/Host.
    const appUrl = (cfg.custom_domain
      ? 'https://' + cfg.custom_domain
      : (req.headers.get('x-base44-app-url') || '')).replace(/\/$/, '');
    const partnerText = await formatPartners(base44, businessId, appUrl);

    const systemPrompt = buildSystemPrompt(cfg, partnerText);
    // Instrumentation: fingerprint the exact prompt sent to the model (records only).
    const promptHash = await shortPromptHash(systemPrompt);
    const messages = [{ role: 'system', content: systemPrompt }];
    for (const m of ordered) {
      if (m.role === 'user') messages.push({ role: 'user', content: m.content });
      else if (m.role === 'assistant' && m.content) messages.push({ role: 'assistant', content: m.content });
    }
    messages.push({ role: 'user', content: message });

    // Agent loop — execute tools, then produce final reply (max 5 tool rounds).
    let msg = await callOpenAI(messages, TOOLS, { temperature: 0.3 });
    let rounds = 0;
    let lastQuote = null;
    const toolNames = [];
    while (msg && msg.tool_calls && msg.tool_calls.length && rounds < 5) {
      rounds++;
      messages.push(msg);
      for (const tc of msg.tool_calls) {
        const toolName = tc.function.name;
        toolNames.push(toolName);
        let toolArgs = {};
        try { toolArgs = JSON.parse(tc.function.arguments || '{}'); } catch {}
        const result = await executeTool(base44, cfg, businessId, toolName, toolArgs);
        if (toolName === 'create_quote' && result && result.quote_id) lastQuote = result;
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
      }
      msg = await callOpenAI(messages, TOOLS, { temperature: 0.3 });
      }

    const finalText = (msg && msg.content) ? String(msg.content).trim() : "I'm sorry, I had trouble with that — could you rephrase?";

    // Persist conversation history.
    try {
      const telemetry = { prompt_hash: promptHash, tool_rounds: rounds, tools: toolNames };
      await base44.asServiceRole.entities.ConversationHistory.bulkCreate([
        { business_id: businessId, customer_phone: sessionKey, role: 'user', content: message, metadata: telemetry },
        { business_id: businessId, customer_phone: sessionKey, role: 'assistant', content: finalText, metadata: telemetry },
      ]);
    } catch (e) { console.error('History save error:', e.message); }

    return Response.json({ reply: finalText, quote: lastQuote, tool_rounds: rounds });
  } catch (error) {
    console.error('webChat error:', error.message);
    return Response.json(
      { error: error.message, reply: "I'm sorry, something went wrong — please try again in a moment." },
      { status: 500 }
    );
  }
});