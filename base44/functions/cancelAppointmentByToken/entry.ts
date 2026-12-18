// Public cancellation from the link in a confirmed-appointment email.
// POST /functions/cancelAppointmentByToken  { appointment_id, token, action?: 'view' | 'cancel' }
//
// A client clicking the cancel button in their email has no session, so the signed token
// (shared/appointmentToken.ts) is the credential. It authorises exactly one appointment —
// the one it was issued for — and nothing else is readable through it.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { verifyAppointmentCancelToken } from '../../shared/appointmentToken.ts';

function viewOf(appt) {
  return {
    appointment_id: appt.id,
    customer_name: appt.customer_name || '',
    service: appt.service_label || '',
    date: appt.preferred_date || '',
    time: appt.preferred_time || '',
    address: appt.service_address || '',
    status: appt.status || '',
  };
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const appointmentId = body.appointment_id;
    const token = body.token;
    if (!appointmentId || !token) {
      return Response.json({ error: 'This link is incomplete.' }, { status: 400 });
    }

    const valid = await verifyAppointmentCancelToken(appointmentId, token);
    if (!valid) return Response.json({ error: 'This link is not valid.' }, { status: 403 });

    const appt = await base44.asServiceRole.entities.Appointment
      .get(appointmentId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!appt) return Response.json({ error: 'Appointment not found.' }, { status: 404 });

    const businessId = appt.business_id || 'vds';
    const view = viewOf(appt);

    if (body.action !== 'cancel') return Response.json({ success: true, ...view });

    if (appt.status === 'cancelled') {
      return Response.json({ success: true, already_cancelled: true, ...view, status: 'cancelled' });
    }

    // An appointment that has already happened can't be cancelled from a link.
    const today = new Date().toISOString().split('T')[0];
    if (appt.preferred_date && appt.preferred_date < today) {
      return Response.json({ error: 'This appointment has already passed.', ...view }, { status: 409 });
    }

    // ── Remove the Google Calendar mirror (non-blocking) ───────────────────
    if (appt.google_calendar_event_id) {
      try {
        const { accessToken } = await base44.asServiceRole.connectors.getConnection('googlecalendar');
        await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${appt.google_calendar_event_id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(10000),
        });
      } catch (e) { console.error('GCal event deletion failed (non-blocking):', e.message); }
    }

    await base44.asServiceRole.entities.Appointment.update(appt.id, { status: 'cancelled' });

    if (appt.job_id) {
      try {
        await base44.asServiceRole.entities.Job.update(appt.job_id, { status: 'cancelled' });
      } catch (e) { console.error('Failed to cancel linked Job:', e.message); }
    }

    try {
      await base44.functions.invoke('logEvent', {
        scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
        business_id: businessId,
        event_type: 'appointment_cancelled',
        entity_type: 'appointment',
        entity_id: appt.id,
        customer_id: appt.customer_id || null,
        description: `Appointment cancelled by ${appt.customer_name || 'customer'} from the email link`,
        metadata: { appointment_id: appt.id, source: 'email_link' },
      });
    } catch (e) { console.error('logEvent failed:', e.message); }

    // Business + client cancellation notices.
    try {
      await base44.functions.invoke('sendCancellationNotification', {
        appointment_id: appt.id,
        business_id: businessId,
        scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
      });
    } catch (e) { console.error('Cancellation notification failed:', e.message); }

    return Response.json({ success: true, ...view, status: 'cancelled' });
  } catch (error) {
    console.error('cancelAppointmentByToken error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});