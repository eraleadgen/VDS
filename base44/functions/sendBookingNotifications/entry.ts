// Booking Notifications — client booking acknowledgement + internal booking email.
// POST /functions/sendBookingNotifications
// Called after a booking request is created (submitBooking, scheduler book, admin book).
// This is the ACKNOWLEDGEMENT: the request has arrived and is waiting for the team to
// confirm it. The real confirmation email (with the cancel button) is sent separately by
// sendAppointmentConfirmedEmail once the appointment is confirmed.
// Auth: SCHEDULER_TOKEN (internal) or admin session.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { sendCustomerEmail } from '../../shared/customerEmail.ts';
import { loadBusinessContact } from '../../shared/businessContact.ts';
import { getInternalBusinessId } from '../../shared/tenantContext.ts';
import { checkFeature } from '../../shared/planFeatures.ts';
import { emailAutomationsEnabled, smsAutomationsEnabled } from '../../shared/automationSettings.ts';
import { buildBookingReceivedEmail, buildBookingInternalEmail, appointmentView } from '../../shared/appointmentEmails.ts';

// Send an outbound SMS — routed through sendMessage → Communication Rules Engine.
async function sendTwilioSms(base44, to, body, customerName, messageType) {
  if (!to) return false;
  try {
    const r = await base44.asServiceRole.functions.invoke('sendMessage', {
      customer_phone: to, message_type: messageType || 'booking_confirmation', content: body,
      customer_name: customerName || '', scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
      suppress_email_fallback: true,
    });
    return (r && (r.data?.sent || r.sent)) === true;
  } catch (e) { console.error('sendMessage error:', e.message); return false; }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    // Auth: SCHEDULER_TOKEN (internal calls) or admin
    const schedulerToken = Deno.env.get('SCHEDULER_TOKEN');
    const tokenOk = !!(schedulerToken && body.scheduler_token && body.scheduler_token === schedulerToken);
    if (!tokenOk) {
      const me = await base44.auth.me().catch(() => null);
      if (!me || me.role !== 'admin') return Response.json({ error: 'Unauthorized.' }, { status: 403 });
    }

    const apptId = body.appointment_id;
    if (!apptId) return Response.json({ error: 'appointment_id is required.' }, { status: 400 });

    const businessId = getInternalBusinessId(body);
    // Booking notifications are always-on within their channel tier (no per-toggle):
    // email on Basic+, SMS on Growth+. The internal booking notification always sends.
    const fc = await checkFeature(base44, businessId, 'email_automations');
    if (!fc.cfg) return Response.json({ error: 'Business configuration not found.' }, { status: 404 });
    const cfg = fc.cfg;

    const appt = await base44.asServiceRole.entities.Appointment.get(apptId);
    if (!appt) return Response.json({ error: 'Appointment not found.' }, { status: 404 });
    // Tenant guard: asServiceRole bypasses RLS — reject cross-tenant appointment lookups.
    if (appt.business_id && appt.business_id !== businessId) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const firstName = (appt.customer_name || '').split(' ')[0] || 'there';
    const contact = await loadBusinessContact(base44, businessId);
    const view = appointmentView(appt, null);
    const results = { sms: false, email: false, internal: false };

    // 1. Customer SMS — a request received, not a confirmation.
    if (smsAutomationsEnabled(cfg) && appt.customer_phone && appt.sms_consent !== false) {
      const msg = `Hi ${firstName}, we've received your ${contact.businessName} booking request for ${appt.preferred_date} at ${appt.preferred_time}. We'll text you again as soon as it's confirmed. Questions? Call/text ${contact.phone}. — ${contact.businessName}`;
      results.sms = await sendTwilioSms(base44, appt.customer_phone, msg, appt.customer_name, 'booking_confirmation');
    }

    // 2. Customer email acknowledgement (Basic+) — hybrid delivery: registered recipients
    //    go through the platform's SendEmail, guests through the external ESP (Resend).
    if (emailAutomationsEnabled(cfg) && appt.customer_email) {
      try {
        const r = await sendCustomerEmail(base44, {
          to: appt.customer_email,
          subject: `Booking Received — ${contact.businessName} — ${appt.preferred_date} at ${appt.preferred_time}`,
          html: buildBookingReceivedEmail(view, contact),
          fromName: contact.businessName,
          businessId,
        });
        results.email = r.sent;
        if (!r.sent) console.error('Customer booking email failed:', r.error);
      } catch (e) { console.error('Customer booking email failed:', e.message); }
    }

    // 3. Internal notification email — the business always hears about a new booking.
    try {
      const r = await sendCustomerEmail(base44, {
        to: contact.internalEmail,
        subject: `New Booking — ${appt.customer_name} — ${appt.preferred_date} ${appt.preferred_time}`,
        html: buildBookingInternalEmail(view, contact),
        fromName: contact.businessName,
        businessId,
      });
      results.internal = r.sent;
      if (!r.sent) console.error('Internal booking email failed:', r.error);
    } catch (e) { console.error('Internal booking email failed:', e.message); }

    return Response.json({ success: true, ...results });
  } catch (error) {
    console.error('sendBookingNotifications error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});