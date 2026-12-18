// Appointment Confirmed — the client's real confirmation email, with a cancel button,
// plus the internal "confirmed" notice to the business inbox.
// POST /functions/sendAppointmentConfirmedEmail
//
// The email a client gets at booking time is only an acknowledgement that their request
// arrived. This one is sent when the appointment is actually confirmed — by the team
// confirming it by text through Valerie, or by an admin setting the status in the dashboard.
// Auth: SCHEDULER_TOKEN (internal) or admin session.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { sendCustomerEmail } from '../../shared/customerEmail.ts';
import { loadBusinessContact } from '../../shared/businessContact.ts';
import { getInternalBusinessId } from '../../shared/tenantContext.ts';
import { appointmentCancelToken } from '../../shared/appointmentToken.ts';
import { buildConfirmedEmail, buildConfirmedInternalEmail, appointmentView } from '../../shared/appointmentEmails.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const schedulerToken = Deno.env.get('SCHEDULER_TOKEN');
    const tokenOk = !!(schedulerToken && body.scheduler_token && body.scheduler_token === schedulerToken);
    if (!tokenOk) {
      const me = await base44.auth.me().catch(() => null);
      if (!me || me.role !== 'admin') return Response.json({ error: 'Unauthorized.' }, { status: 403 });
    }

    const businessId = getInternalBusinessId(body);

    // Resolve the Appointment mirror (client-facing details) and the Job (price, specialist)
    // from whichever id the caller has.
    let appt = null;
    if (body.appointment_id) {
      appt = await base44.asServiceRole.entities.Appointment
        .get(body.appointment_id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    }
    if (!appt && body.job_id) {
      const linked = await base44.asServiceRole.entities.Appointment
        .filter({ business_id: businessId, job_id: body.job_id })
        .catch(() => []);
      appt = (linked && linked[0]) || null;
    }

    let job = null;
    const jobId = body.job_id || appt?.job_id;
    if (jobId) {
      job = await base44.asServiceRole.entities.Job
        .get(jobId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    }

    if (!appt && !job) return Response.json({ error: 'Appointment not found.' }, { status: 404 });

    const ownerBusiness = appt?.business_id || job?.business_id;
    if (ownerBusiness && ownerBusiness !== businessId) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const view = appointmentView(appt, job);
    const contact = await loadBusinessContact(base44, businessId);

    // The cancel button points at the app's own page with a signed token — the client has
    // no session, so the token is what authorises the cancellation.
    let cancelUrl = '';
    if (appt?.id) {
      const token = await appointmentCancelToken(appt.id);
      if (token) {
        cancelUrl = `${contact.website}/cancel-appointment?id=${encodeURIComponent(appt.id)}&t=${token}`;
      }
    }

    const results = { customer_email: false, internal: false };

    if (view.customer_email) {
      try {
        const r = await sendCustomerEmail(base44, {
          to: view.customer_email,
          subject: `Your ${contact.businessName} Appointment is Confirmed — ${view.date} at ${view.time}`,
          html: buildConfirmedEmail(view, contact, cancelUrl),
          fromName: contact.businessName,
          businessId,
        });
        results.customer_email = r.sent;
        if (!r.sent) console.error('Confirmed customer email failed:', r.error);
      } catch (e) { console.error('Confirmed customer email failed:', e.message); }
    }

    try {
      const r = await sendCustomerEmail(base44, {
        to: contact.internalEmail,
        subject: `Appointment Confirmed — ${view.customer_name} — ${view.date} ${view.time}`,
        html: buildConfirmedInternalEmail(view, contact),
        fromName: contact.businessName,
        businessId,
      });
      results.internal = r.sent;
      if (!r.sent) console.error('Confirmed internal email failed:', r.error);
    } catch (e) { console.error('Confirmed internal email failed:', e.message); }

    return Response.json({ success: true, ...results });
  } catch (error) {
    console.error('sendAppointmentConfirmedEmail error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});