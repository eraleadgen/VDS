// Partner booking request — the embedded form on a referral partner's private landing page
// (e.g. /harborview). A referred client picks their partner rate, gives their vehicle and
// contact details, and chooses a day and time from the live calendar.
//
// The chosen slot comes from the same availability the main booking flow reads (business
// hours, specialist availability, Google Calendar events) and is re-checked here before the
// booking is written, so a slot can never be double-booked. Rain is re-checked server-side
// too: a day the forecast puts at 50%+ chance of rain is never scheduled.
//
// Creates: a Customer, a priced Quote, a Job on the calendar, the Appointment mirror, the
// Google Calendar event, the PartnerReferral attribution, and an internal email.
// Price is always resolved server-side from the PartnerRate row — never from the client.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { findOrCreateCustomer } from '../../shared/customer.ts';
import { resolveBusinessIdFromHost } from '../../shared/tenantContext.ts';
import { rateLimit, clientIp } from '../../shared/rateLimit.ts';
import { loadBusinessContact } from '../../shared/businessContact.ts';
import { isRainBlocked } from '../../shared/weatherGuard.ts';
import { gcal } from '../../shared/gcal.ts';
import { sendCustomerEmail } from '../../shared/customerEmail.ts';

const MONO = "'Space Mono','Courier New',monospace";
const SERIF = "'Fraunces',Georgia,serif";

// Every appointment occupies three hours on the calendar (matches the scheduling engine).
const APPOINTMENT_MINUTES = 180;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
}

// "9:00 AM" → "09:00"
function parseTimeTo24h(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return '';
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const meridiem = (match[3] || '').toUpperCase();
  if (meridiem === 'PM' && hours !== 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

function getTzOffsetMs(date, tz) {
  const tzDate = new Date(date.toLocaleString('en-US', { timeZone: tz }));
  const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
  return tzDate.getTime() - utcDate.getTime();
}

function zonedToUtc(dateStr, timeStr, tz) {
  const wallAsUtc = new Date(`${dateStr}T${timeStr}:00.000Z`);
  return new Date(wallAsUtc.getTime() - getTzOffsetMs(wallAsUtc, tz));
}

function row(label, value) {
  if (!value) return '';
  return `<tr>
    <td style="padding:12px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-family:${MONO};font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#7C8698;white-space:nowrap;">${label}</td>
    <td align="right" style="padding:12px 0 12px 16px;border-bottom:1px solid rgba(255,255,255,0.05);font-size:14px;line-height:20px;color:#E2E8F0;">${esc(value)}</td>
  </tr>`;
}

function buildTeamEmail({ contact, name, phone, vehicle, address, rateLabel, price, partnerName, dateLabel, time, service }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0A0B0D;font-family:'Space Grotesk','Segoe UI',Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0B0D;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#14161A;border:1px solid rgba(255,255,255,0.07);">
  <tr><td style="padding:24px 32px;border-bottom:1px solid rgba(255,255,255,0.07);">
    <span style="font-size:14px;font-weight:700;letter-spacing:4px;color:#FFFFFF;">${esc(contact.businessName)}</span>
    <span style="float:right;font-family:${MONO};font-size:9px;letter-spacing:2px;color:#D0A539;text-transform:uppercase;padding-top:3px;">New request</span>
  </td></tr>
  <tr><td style="padding:32px 32px 8px 32px;">
    <p style="margin:0 0 10px 0;font-family:${MONO};font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#7C8698;">${esc(partnerName)} preferred rate</p>
    <h1 style="margin:0;font-family:${SERIF};font-size:28px;line-height:34px;color:#F5F2EC;font-weight:400;">${esc(name)}</h1>
    <p style="margin:8px 0 0 0;font-family:${MONO};font-size:11px;line-height:18px;letter-spacing:1px;color:#D0A539;">${esc(service)} &nbsp;&middot;&nbsp; ${esc(rateLabel)} &nbsp;&middot;&nbsp; $${price}</p>
  </td></tr>
  <tr><td style="padding:20px 32px 0 32px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid rgba(255,255,255,0.05);">
      ${row('Service', service)}
      ${row('Day', dateLabel)}
      ${row('Time', time)}
      ${row('Phone', phone)}
      ${row('Address', address)}
      ${row('Vehicle', vehicle)}
    </table>
  </td></tr>
  <tr><td style="padding:20px 32px 30px 32px;">
    <p style="margin:0 0 10px 0;font-size:13px;line-height:21px;color:#8A94A6;">The client has been texted that we received their request and will confirm within 24 hours.</p>
    <p style="margin:0;font-size:13px;line-height:21px;color:#D0A539;">Text Valerie to confirm or reschedule. The slot is held for 24 hours, then released.</p>
  </td></tr>
  <tr><td style="padding:18px 32px;background:#0F1115;border-top:1px solid rgba(255,255,255,0.05);">
    <p style="margin:0;font-family:${MONO};font-size:9px;letter-spacing:1.5px;text-transform:uppercase;color:#5C6675;">${esc(contact.businessName)} &middot; ${esc(partnerName)} &middot; ${esc(dateLabel)}</p>
  </td></tr>
</table>
</td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const businessId = await resolveBusinessIdFromHost(base44, req);

    // Browser-originated requests must come from one of the business's own domains. A request
    // with no Origin/Referer is a server-side call (admin tooling, tests) and is allowed.
    const originHeader = req.headers.get('Origin') || req.headers.get('Referer') || '';
    if (originHeader) {
      let host = '';
      try { host = new URL(originHeader).host.toLowerCase(); } catch { host = ''; }
      let cfgLinks = {};
      try {
        const cfgs = await base44.asServiceRole.entities.BusinessConfig.filter({ business_id: businessId, is_active: true });
        cfgLinks = (cfgs && cfgs[0] && cfgs[0].website_links) || {};
      } catch {}
      const tenantHosts = [];
      for (const url of Object.values(cfgLinks)) {
        if (url) { try { tenantHosts.push(new URL(url).host.toLowerCase()); } catch {} }
      }
      const allowed = tenantHosts.includes(host)
        || host === 'localhost'
        || host.endsWith('.localhost')
        || host.endsWith('.base44.app')
        || host.endsWith('.base44.com');
      if (!allowed) return Response.json({ success: false, error: 'Forbidden — invalid origin.' }, { status: 403 });
    }

    if (!rateLimit('partnerBooking:' + clientIp(req), 8, 15 * 60 * 1000)) {
      return Response.json({ success: false, error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const {
      partner_code, rate_key,
      first_name, last_name, phone, address,
      year, make, model, color,
      date, time,
    } = body;

    if (!partner_code || !rate_key) {
      return Response.json({ success: false, error: 'Please choose a rate.' }, { status: 400 });
    }
    if (!first_name || !phone || !year || !make || !model) {
      return Response.json({ success: false, error: 'Please complete your name, phone and vehicle.' }, { status: 400 });
    }
    if (!address || !String(address).trim()) {
      return Response.json({ success: false, error: 'Please enter the address where we should detail your vehicle.' }, { status: 400 });
    }
    if (!date || !time) {
      return Response.json({ success: false, error: 'Please choose a day and time.' }, { status: 400 });
    }
    const phoneDigits = String(phone).replace(/\D/g, '');
    if (phoneDigits.length < 7) {
      return Response.json({ success: false, error: 'Please enter a valid phone number.' }, { status: 400 });
    }

    // ── Partner + rate card (server-authoritative price) ───────────────────
    const partners = await base44.asServiceRole.entities.Partner
      .filter({ business_id: businessId, referral_code: partner_code })
      .catch(() => []);
    const partner = (partners || [])[0];
    if (!partner || partner.status === 'inactive') {
      return Response.json({ success: false, error: 'This partner page is no longer active.' }, { status: 403 });
    }

    const rateRows = await base44.asServiceRole.entities.PartnerRate
      .filter({ business_id: businessId, partner_code, key: rate_key, is_active: true })
      .catch(() => []);
    const rate = (rateRows || [])[0];
    if (!rate) {
      return Response.json({ success: false, error: 'That rate is not available.' }, { status: 400 });
    }
    const price = Number(rate.price) || 0;
    const classification = (rate.classifications || [])[0] || 'sedan';

    let cfg = null;
    try {
      const cfgs = await base44.asServiceRole.entities.BusinessConfig.filter({ business_id: businessId, is_active: true });
      cfg = cfgs && cfgs[0];
    } catch (e) { console.error('Config load failed:', e.message); }

    const mapping = (cfg && cfg.classification_to_pricing_group) || {};
    const pricingGroup = mapping[classification] || (classification === 'truck_3_row_suv' ? 'truck_suv' : 'sedan_coupe');
    const partnerName = partner.dealership || partner.name || 'Partner';
    const tz = (cfg && cfg.timezone) || 'America/New_York';

    // The rate row carries its service (full detail / interior only / exterior only), so the job,
    // the quote and the calendar all record the service the client actually picked.
    const serviceKey = ['full_detail', 'interior_detail', 'exterior_detail'].includes(rate.service)
      ? rate.service
      : 'full_detail';
    const serviceLabel = rate.service_label
      || { full_detail: 'Full Detail', interior_detail: 'Interior Only', exterior_detail: 'Exterior Only' }[serviceKey];

    const firstName = String(first_name).trim();
    const lastName = String(last_name || '').trim();
    const fullName = `${firstName} ${lastName}`.trim();
    const vehicleInfo = `${year} ${make} ${model}${color ? `, ${color}` : ''}`.trim();
    const serviceAddress = String(address).trim();
    const time24 = parseTimeTo24h(time);
    if (!time24) {
      return Response.json({ success: false, error: 'Please choose a time.' }, { status: 400 });
    }

    // ── Rain guard — never schedule a day forecast for rain ────────────────
    if (await isRainBlocked(date, tz)) {
      return Response.json({ success: false, error: 'A high chance of rain is forecast that day. Please choose another day.' }, { status: 409 });
    }

    // ── Re-check the slot against the live calendar (no double booking) ────
    let slots = [];
    try {
      const avail = await base44.asServiceRole.functions.invoke('scheduler', {
        action: 'check_availability',
        business_id: businessId,
        service: serviceKey,
        vehicle_type: classification,
        date,
      });
      const availData = avail?.data || avail;
      slots = Array.isArray(availData?.slots) ? availData.slots : [];
    } catch (e) { console.error('Availability re-check failed:', e.message); }

    if (!slots.some(s => s.time === time24)) {
      return Response.json({ success: false, error: 'That time is no longer available. Please choose another.' }, { status: 409 });
    }

    // ── Customer (shared CRM helper — one canonical record per person) ─────
    let customer = null;
    try {
      const result = await findOrCreateCustomer(base44, {
        phone: phoneDigits,
        firstName,
        lastName,
        email: null,
        linkedUserId: null,
        address: serviceAddress,
        smsConsent: true,
        businessId,
      });
      customer = result.customer;
    } catch (e) { console.error('Customer find/create failed:', e.message); }

    // ── Quote (priced from the rate card) ──────────────────────────────────
    let quote = null;
    try {
      quote = await base44.asServiceRole.entities.Quote.create({
        business_id: businessId,
        customer_name: fullName,
        customer_phone: phoneDigits,
        vehicle_classification: classification,
        vehicle_year: String(year),
        vehicle_make: make,
        vehicle_model: model,
        vehicle_type: pricingGroup,
        requested_services: [serviceKey],
        paint_protection: 'none',
        starting_price: price,
        final_price: price,
        estimated_duration_minutes: APPOINTMENT_MINUTES,
        quote_summary: `${partnerName} rate — ${serviceLabel} — ${rate.label} — $${price}`,
        expiration_date: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
        status: 'booked',
        sms_consent: true,
      });
    } catch (e) { console.error('Quote create failed:', e.message); }

    // ── Job (the operational record, now on the calendar) ──────────────────
    let job = null;
    try {
      job = await base44.asServiceRole.entities.Job.create({
        business_id: businessId,
        customer_id: customer ? customer.id : null,
        customer_name: fullName,
        customer_phone: phoneDigits,
        customer_email: '',
        vehicle_info: vehicleInfo,
        vehicle_classification: classification,
        pricing_group: pricingGroup,
        service_package: serviceKey,
        service_label: serviceLabel,
        address: serviceAddress,
        appointment_date: date,
        appointment_time: time,
        status: 'appointment_scheduled',
        job_status: 'assigned',
        estimated_price: price,
        estimated_duration_minutes: APPOINTMENT_MINUTES,
        sms_consent: true,
        quote_id: quote ? quote.id : null,
        notes: `${partnerName} preferred rate — ${serviceLabel} — ${rate.label} — $${price}\nVehicle: ${vehicleInfo}\nAddress: ${serviceAddress}`,
      });
    } catch (e) { console.error('Job create failed:', e.message); }

    if (quote && job) {
      try { await base44.asServiceRole.entities.Quote.update(quote.id, { job_id: job.id }); }
      catch (e) { console.error('Quote link failed:', e.message); }
    }

    // ── Google Calendar mirror + Appointment record (this is what blocks the slot) ──
    let eventId = null;
    let appt = null;
    try {
      const duration = APPOINTMENT_MINUTES;
      const startUtc = zonedToUtc(date, time24, tz);
      const endUtc = new Date(startUtc.getTime() + duration * 60000);
      const businessName = (cfg && cfg.business_name) || 'VDS';

      const { accessToken } = await base44.asServiceRole.connectors.getConnection('googlecalendar');
      const created = await gcal(accessToken, 'POST', '/calendars/primary/events', {
        summary: `${businessName} — ${serviceLabel} — ${fullName}`,
        description: [
          `CLIENT: ${fullName}`,
          `Phone: ${phoneDigits}`,
          `Address: ${serviceAddress}`,
          `Vehicle: ${vehicleInfo}`,
          `Service: ${serviceLabel} — ${rate.label}`,
          `Rate: $${price}`,
          `Referred by: ${partnerName}`,
        ].join('\n'),
        start: { dateTime: startUtc.toISOString(), timeZone: tz },
        end: { dateTime: endUtc.toISOString(), timeZone: tz },
        extendedProperties: { shared: { type: 'vds_appointment', service: serviceKey, partner_code } },
      });
      eventId = created?.id || null;

      appt = await base44.asServiceRole.entities.Appointment.create({
        business_id: businessId,
        job_id: job ? job.id : null,
        service_type: serviceKey,
        service_label: serviceLabel,
        vehicle_info: vehicleInfo,
        preferred_date: date,
        preferred_time: time,
        estimated_duration_minutes: duration,
        google_calendar_event_id: eventId || '',
        // A booking arrives as a REQUEST — the team confirms it through Valerie, which is what
        // moves this to 'confirmed'. Availability counts any non-cancelled appointment, so the
        // slot is still held while it waits.
        status: 'pending',
        job_status: 'assigned',
        customer_name: fullName,
        customer_phone: phoneDigits,
        customer_email: '',
        service_address: serviceAddress,
        sms_consent: true,
        notes: `${partnerName} preferred rate — ${serviceLabel} — ${rate.label} — $${price}`,
      });

      if (job && eventId) {
        await base44.asServiceRole.entities.Job.update(job.id, { google_calendar_event_id: eventId });
      }
    } catch (e) { console.error('Calendar mirror failed:', e.message); }

    // ── Auto-assign the best available specialist (same as the main booking flow) ──
    if (appt) {
      try {
        const assigned = await base44.asServiceRole.functions.invoke('scheduler', {
          action: 'auto_assign',
          business_id: businessId,
          appointment_id: appt.id,
          scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
        });
        const a = assigned?.data || assigned;
        if (job && a?.contractor?.id) {
          await base44.asServiceRole.entities.Job.update(job.id, {
            specialist_id: a.contractor.id,
            specialist_name: a.contractor.name || '',
            status: 'specialist_assigned',
          });
        }
      } catch (e) { console.error('Auto-assign failed:', e.message); }
    }

    // ── Partner attribution (first-touch on the customer, then the referral) ─
    try {
      if (customer) {
        const updates = {};
        if (!customer.referred_by_partner_id) updates.referred_by_partner_id = partner.id;
        if (!customer.referral_source) updates.referral_source = 'Partner Referral';
        if (Object.keys(updates).length) {
          await base44.asServiceRole.entities.Customer.update(customer.id, updates);
        }
        if (!customer.referred_by_partner_id) {
          await base44.asServiceRole.entities.Partner.update(partner.id, {
            referral_count: (partner.referral_count || 0) + 1,
          });
        }
      }
      if (job) {
        await base44.asServiceRole.entities.PartnerReferral.create({
          business_id: businessId,
          partner_id: partner.id,
          customer_id: customer ? customer.id : null,
          job_id: job.id,
          service_package: serviceKey,
          status: 'referred',
          revenue: 0,
          attributed: false,
        });
      }
    } catch (e) { console.error('Partner attribution failed:', e.message); }

    // ── Client text + internal notification ────────────────────────────────
    // The client gives only a phone number here, so the text is their confirmation. It goes
    // through the Communication Rules Engine like every other outbound message.
    let emailed = false;
    let texted = false;
    const contact = await loadBusinessContact(base44, businessId);

    if (appt) {
      try {
        const dayLabel = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
          weekday: 'long', month: 'long', day: 'numeric',
        });
        const msg = [
          `Hi ${firstName} — we've received your ${contact.businessName} booking request.`,
          '',
          `${dayLabel} at ${time}`,
          `${serviceLabel} · ${rate.label} · $${price}`,
          `Address: ${serviceAddress}`,
          '',
          'We will confirm it within 24 hours.',
          'Reply here with any changes.',
        ].join('\n');
        const r = await base44.asServiceRole.functions.invoke('sendMessage', {
          customer_id: customer ? customer.id : null,
          customer_phone: phoneDigits,
          customer_name: fullName,
          message_type: 'booking_confirmation',
          content: msg,
          business_id: businessId,
          scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
        });
        const d = r?.data || r;
        texted = d?.sent === true;
        if (!texted) console.error('Client confirmation text not sent:', d?.reason || d?.error || JSON.stringify(d));
      } catch (e) { console.error('Client confirmation text failed:', e.message); }
    }

    // Internal notification — same hybrid delivery (platform, then ESP) as every other
    // notification, so the business inbox actually receives it.
    try {
      const r = await sendCustomerEmail(base44, {
        to: contact.internalEmail,
        subject: `${partnerName} request — ${fullName} — ${date} ${time}`,
        html: buildTeamEmail({
          contact, name: fullName, phone: phoneDigits, vehicle: vehicleInfo,
          address: serviceAddress,
          rateLabel: rate.label, price, partnerName, dateLabel: date, time,
          service: serviceLabel,
        }),
        fromName: contact.businessName,
        businessId,
      });
      emailed = r.sent;
      if (!r.sent) console.error('Team notification failed:', r.error);
    } catch (e) { console.error('Team notification failed:', e.message); }

    // ── Audit trail ────────────────────────────────────────────────────────
    try {
      await base44.asServiceRole.functions.invoke('logEvent', {
        scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
        event_type: 'appointment_scheduled',
        business_id: businessId,
        entity_type: 'job',
        entity_id: job ? job.id : null,
        customer_id: customer ? customer.id : null,
        description: `${partnerName} booking from ${fullName} — ${date} ${time} — ${rate.label} $${price}`,
        metadata: { partner_code, rate_key, source: 'partner_landing_page', date, time, emailed, texted },
      });
    } catch (e) { console.error('logEvent failed:', e.message); }

    return Response.json({
      success: true,
      job_id: job ? job.id : null,
      appointment_id: appt ? appt.id : null,
      customer_id: customer ? customer.id : null,
      price,
      rate_label: rate.label,
      service_label: serviceLabel,
      date,
      time,
      texted,
      emailed,
    });
  } catch (error) {
    console.error('partnerBookingRequest error:', error.message);
    return Response.json({ success: false, error: 'We could not submit your request. Please try again or text us.' }, { status: 500 });
  }
});