// Cancellation Notification — internal email to the business + customer notice when an
// appointment is cancelled (cancelAppointment, the emailed cancel link, scheduler cancel,
// admin status change).
// POST /functions/sendCancellationNotification
// Auth: SCHEDULER_TOKEN (internal) or admin session.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { sendCustomerEmail } from '../../shared/customerEmail.ts';
import { loadBusinessContact } from '../../shared/businessContact.ts';
import { getInternalBusinessId } from '../../shared/tenantContext.ts';
import { checkFeature } from '../../shared/planFeatures.ts';
import { buildCancelledEmail, buildCancelledInternalEmail, appointmentView } from '../../shared/appointmentEmails.ts';

// Send an outbound SMS — routed through sendMessage → Communication Rules Engine.
async function sendTwilioSms(base44, to, body, customerName, messageType) {
  if (!to) return false;
  try {
    await base44.asServiceRole.functions.invoke('sendMessage', {
      customer_phone: to, message_type: messageType || 'cancellation_confirmation', content: body,
      customer_name: customerName || '', scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
      suppress_email_fallback: true,
    });
    return true;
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
    // Cancellation notices ride the email automations tier (Basic+). The old
    // 'simple_automations' key is not a real plan feature, so it always failed and
    // silently blocked every cancellation email.
    const fc = await checkFeature(base44, businessId, 'email_automations');
    if (!fc.ok) return Response.json({ error: 'Automated notifications are not available on your current plan.' }, { status: 403 });

    const appt = await base44.asServiceRole.entities.Appointment.get(apptId);
    if (!appt) return Response.json({ error: 'Appointment not found.' }, { status: 404 });
    // Tenant guard: asServiceRole bypasses RLS — reject cross-tenant appointment lookups.
    if (appt.business_id && appt.business_id !== businessId) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const contact = await loadBusinessContact(base44, businessId);
    const view = appointmentView(appt, null);
    const firstName = (appt.customer_name || '').split(' ')[0] || 'there';
    const results = { internal: false, customer: false, customer_sms: false };

    // Business notice — always sent.
    try {
      const r = await sendCustomerEmail(base44, {
        to: contact.internalEmail,
        subject: `Appointment Cancelled — ${view.customer_name} — ${view.date} ${view.time}`,
        html: buildCancelledInternalEmail(view, contact),
        fromName: contact.businessName,
        businessId,
      });
      results.internal = r.sent;
      if (!r.sent) console.error('Internal cancellation email failed:', r.error);
    } catch (e) { console.error('Internal cancellation email failed:', e.message); }

    // Client email — hybrid delivery so guests (non-members) actually receive it.
    if (view.customer_email) {
      try {
        const r = await sendCustomerEmail(base44, {
          to: view.customer_email,
          subject: `Your ${contact.businessName} Appointment Has Been Cancelled — ${view.date} at ${view.time}`,
          html: buildCancelledEmail(view, contact),
          fromName: contact.businessName,
          businessId,
        });
        results.customer = r.sent;
        if (!r.sent) console.error('Customer cancellation email failed:', r.error);
      } catch (e) { console.error('Customer cancellation email failed:', e.message); }
    }

    if (appt.customer_phone && appt.sms_consent !== false) {
      const msg = `Hi ${firstName}, your ${contact.businessName} appointment for ${appt.preferred_date} at ${appt.preferred_time} has been cancelled. We're sorry we won't be servicing your vehicle as scheduled. To reschedule, call/text ${contact.phone} or visit ${contact.websiteDisplay}. — ${contact.businessName}`;
      results.customer_sms = await sendTwilioSms(base44, appt.customer_phone, msg, appt.customer_name, 'cancellation_confirmation');
    }

    return Response.json({ success: true, ...results });
  } catch (error) {
    console.error('sendCancellationNotification error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});