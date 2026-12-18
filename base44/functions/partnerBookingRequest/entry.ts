// Partner booking request — the embedded form on a referral partner's private landing page
// (e.g. /harborview). A referred client picks their partner rate and gives their vehicle and
// contact details; no account, no address, no date.
//
// Unlike submitBooking (which schedules an appointment), this creates an UNSCHEDULED request:
// a Customer, a priced Quote, a Job in 'quote_requested' status, the PartnerReferral
// attribution, and an internal email so the team can call and lock in a time.
// Price is always resolved server-side from the PartnerRate row — never from the client.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { findOrCreateCustomer } from '../../shared/customer.ts';
import { resolveBusinessIdFromHost } from '../../shared/tenantContext.ts';
import { rateLimit, clientIp } from '../../shared/rateLimit.ts';
import { loadBusinessContact } from '../../shared/businessContact.ts';

const MONO = "'Space Mono','Courier New',monospace";
const SERIF = "'Fraunces',Georgia,serif";

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
}

function row(label, value) {
  if (!value) return '';
  return `<tr><td style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
    <span style="font-family:${MONO};font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#879DA8;">${label}</span><br>
    <span style="font-size:15px;color:#E2E8F0;">${esc(value)}</span>
  </td></tr>`;
}

function buildTeamEmail({ contact, name, phone, vehicle, rateLabel, price, partnerName }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0A0B0D;font-family:'Space Grotesk','Segoe UI',Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0B0D;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#14161A;border:1px solid rgba(208,165,57,0.2);">
  <tr><td style="padding:22px 28px;border-bottom:2px solid #D0A539;">
    <span style="font-size:16px;font-weight:700;letter-spacing:3px;color:#FFFFFF;">${esc(contact.businessNameHeader)}</span>
    <span style="float:right;font-family:${MONO};font-size:10px;letter-spacing:2px;color:#D0A539;text-transform:uppercase;">Partner request</span>
  </td></tr>
  <tr><td style="padding:26px 28px 4px 28px;">
    <p style="margin:0 0 6px 0;font-family:${MONO};font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#D0A539;">Call to schedule</p>
    <h1 style="margin:0;font-family:${SERIF};font-size:26px;line-height:32px;color:#E2E8F0;font-weight:400;">${esc(name)}</h1>
    <p style="margin:6px 0 0 0;font-family:${MONO};font-size:12px;color:#879DA8;">${esc(partnerName)} &middot; ${esc(rateLabel)} &middot; $${price}</p>
  </td></tr>
  <tr><td style="padding:18px 28px 4px 28px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${row('Phone', phone)}
      ${row('Vehicle', vehicle)}
      ${row('Partner rate', `${rateLabel} — $${price}`)}
    </table>
  </td></tr>
  <tr><td style="padding:18px 28px 26px 28px;">
    <p style="margin:0;font-size:14px;line-height:22px;color:#94A3B8;">No date was selected. Call the client to confirm a time, then add the appointment in the admin portal.</p>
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
      first_name, last_name, phone,
      year, make, model, color,
    } = body;

    if (!partner_code || !rate_key) {
      return Response.json({ success: false, error: 'Please choose a rate.' }, { status: 400 });
    }
    if (!first_name || !phone || !year || !make || !model) {
      return Response.json({ success: false, error: 'Please complete your name, phone and vehicle.' }, { status: 400 });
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

    const firstName = String(first_name).trim();
    const lastName = String(last_name || '').trim();
    const fullName = `${firstName} ${lastName}`.trim();
    const vehicleInfo = `${year} ${make} ${model}${color ? `, ${color}` : ''}`.trim();

    // ── Customer (shared CRM helper — one canonical record per person) ─────
    let customer = null;
    try {
      const result = await findOrCreateCustomer(base44, {
        phone: phoneDigits,
        firstName,
        lastName,
        email: null,
        linkedUserId: null,
        address: null,
        smsConsent: true,
        businessId,
      });
      customer = result.customer;
    } catch (e) { console.error('Customer find/create failed:', e.message); }

    // ── Quote (priced from the rate card) ──────────────────────────────────
    const detailKey = ((cfg && cfg.services) || []).find(s => s.key === 'full_detail' && s.category === 'detail')
      ? 'full_detail'
      : (((cfg && cfg.services) || []).find(s => s.category === 'detail') || {}).key || 'full_detail';
    const detailLabel = ((cfg && cfg.services) || []).find(s => s.key === detailKey)?.label || 'Full Detail';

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
        requested_services: [detailKey],
        paint_protection: 'none',
        starting_price: price,
        final_price: price,
        estimated_duration_minutes: rate.duration_minutes || 120,
        quote_summary: `${partnerName} rate — ${rate.label} — $${price}`,
        expiration_date: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
        status: 'booked',
        sms_consent: true,
      });
    } catch (e) { console.error('Quote create failed:', e.message); }

    // ── Job (unscheduled request — the team calls to confirm a time) ───────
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
        service_package: detailKey,
        service_label: detailLabel,
        status: 'quote_requested',
        job_status: 'assigned',
        estimated_price: price,
        estimated_duration_minutes: rate.duration_minutes || 120,
        sms_consent: true,
        quote_id: quote ? quote.id : null,
        notes: `${partnerName} preferred rate — ${rate.label} — $${price}\nVehicle: ${vehicleInfo}\nNo date selected — call to schedule.`,
      });
    } catch (e) { console.error('Job create failed:', e.message); }

    if (quote && job) {
      try { await base44.asServiceRole.entities.Quote.update(quote.id, { job_id: job.id }); }
      catch (e) { console.error('Quote link failed:', e.message); }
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
          service_package: detailKey,
          status: 'referred',
          revenue: 0,
          attributed: false,
        });
      }
    } catch (e) { console.error('Partner attribution failed:', e.message); }

    // ── Internal notification — the team must know to call ─────────────────
    let emailed = false;
    try {
      const contact = await loadBusinessContact(base44, businessId);
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: contact.internalEmail,
        subject: `${partnerName} request — ${fullName} — ${rate.label} $${price}`,
        body: buildTeamEmail({ contact, name: fullName, phone: phoneDigits, vehicle: vehicleInfo, rateLabel: rate.label, price, partnerName }),
        from_name: contact.businessName,
      });
      emailed = true;
    } catch (e) { console.error('Team notification failed:', e.message); }

    // ── Audit trail ────────────────────────────────────────────────────────
    try {
      await base44.asServiceRole.functions.invoke('logEvent', {
        scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
        event_type: 'quote_requested',
        business_id: businessId,
        entity_type: 'job',
        entity_id: job ? job.id : null,
        customer_id: customer ? customer.id : null,
        description: `${partnerName} rate request from ${fullName} — ${rate.label} $${price}`,
        metadata: { partner_code, rate_key, source: 'partner_landing_page', emailed },
      });
    } catch (e) { console.error('logEvent failed:', e.message); }

    return Response.json({
      success: true,
      job_id: job ? job.id : null,
      customer_id: customer ? customer.id : null,
      price,
      rate_label: rate.label,
    });
  } catch (error) {
    console.error('partnerBookingRequest error:', error.message);
    return Response.json({ success: false, error: 'We could not submit your request. Please call us.' }, { status: 500 });
  }
});