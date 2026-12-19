// Appointment Reminders — scheduled function (runs every 10 min via automation).
// Sends a 24-hour email reminder and a 1-hour SMS reminder for upcoming Jobs.
// Phase 8: now reads from the Job entity (operational source of truth) instead of
// the deprecated Appointment mirror. Idempotent: tracks sent state via
// reminder_24h_email_sent / reminder_1h_sent flags on the Job entity.
// No user auth context (scheduled) — authenticates via SCHEDULER_TOKEN (passed in the
// automation's function_args) and uses asServiceRole throughout.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { jobStartMs } from '../../shared/timezone.ts';
import { requireAdminOrSchedulerToken } from '../../shared/authGate.ts';
import { loadBusinessContact } from '../../shared/businessContact.ts';
import { emailAutomationAllowed, smsAutomationAllowed } from '../../shared/automationSettings.ts';
import { gcal } from '../../shared/gcal.ts';
import { sendCustomerEmail } from '../../shared/customerEmail.ts';

const FONT = "'Space Grotesk','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "'Space Mono','Courier New',monospace";
const WINDOW_24H = 24 * 3600000;
const WINDOW_1H = 1 * 3600000;

// Job lifecycle statuses that represent a confirmed upcoming appointment.
const UPCOMING_STATUSES = new Set(['appointment_scheduled', 'specialist_assigned', 'appointment_confirmed', 'rescheduled']);

// Send an outbound SMS — routed through sendMessage → Communication Rules Engine.
// Returns true when the engine has processed the message (sent or suppressed) so the
// idempotency flag is set and we don't retry every cycle while SMS is disabled.
async function sendTwilioSms(base44, to, body, customerName, messageType, businessId) {
  if (!to) return false;
  try {
    await base44.asServiceRole.functions.invoke('sendMessage', {
      customer_phone: to, message_type: messageType || 'reminder_1h', content: body,
      customer_name: customerName || '', business_id: businessId, scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    });
    return true;
  } catch (e) { console.error('sendMessage error:', e.message); return false; }
}

// Robust HTML entity escaping — neutralizes &, <, >, ", ', and / to prevent HTML/CSS/script
// injection in email templates (OWASP XSS prevention; CWE-79).
function esc(s) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

function fieldRow(label, value) {
  return value ? `<tr><td style="padding:4px 0;"><span style="font-family:${MONO};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#94A3B8;">${label}</span><br><span style="font-size:15px;color:${vapor};font-weight:500;">${esc(value)}</span></td></tr>` : '';
}

// "Saturday, December 27" for the client-facing text — the stored date is plain yyyy-mm-dd.
function dayLabel(dateStr, tz) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return dateStr || '';
  const dt = new Date(Date.UTC(y, m - 1, d, 15, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: tz || 'America/New_York',
  }).format(dt);
}

function buildReminderEmail(firstName, job, contact) {
  const { gold, obsidian, asphalt, vapor } = contact.theme;
  return `<!DOCTYPE html>
<html lang="en" style="margin:0;padding:0;">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:${obsidian};font-family:${FONT};color:${vapor};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${obsidian};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:${asphalt};border-radius:14px;overflow:hidden;border:1px solid rgba(212,175,55,0.15);box-shadow:0 8px 30px rgba(0,0,0,0.5);">
  <tr><td style="background-color:${obsidian};padding:22px 28px;border-bottom:2px solid ${gold};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-size:18px;font-weight:700;letter-spacing:3px;color:#FFFFFF;">${contact.businessNameHeader}</td>
      <td align="right" style="font-family:${MONO};font-size:11px;letter-spacing:2px;color:${gold};font-weight:700;text-transform:uppercase;">Reminder</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:28px 28px 6px 28px;">
    <p style="margin:0 0 6px 0;font-family:${MONO};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${gold};font-weight:700;">Appointment Reminder</p>
    <h1 style="margin:0;font-size:24px;line-height:32px;color:${vapor};font-weight:700;">Hi ${esc(firstName)},</h1>
  </td></tr>
  <tr><td style="padding:14px 28px 0 28px;">
    <p style="margin:0 0 16px 0;font-size:15px;line-height:25px;color:#CBD5E1;">This is a reminder for your upcoming ${contact.businessName} detailing appointment.</p>
  </td></tr>
  <tr><td style="padding:16px 28px 8px 28px;background-color:#0F1115;">
    <p style="margin:0 0 12px 0;padding-top:14px;font-family:${MONO};font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${gold};">Appointment Details</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fieldRow('Date', job.appointment_date)}
      ${fieldRow('Time', job.appointment_time)}
      ${fieldRow('Service', job.service_label)}
      ${fieldRow('Service Address', job.address)}
    </table>
  </td></tr>
  <tr><td style="padding:20px 28px 8px 28px;">
    <p style="margin:0 0 8px 0;font-size:15px;line-height:25px;color:#CBD5E1;">Please ensure your vehicle is accessible and a water source is available if needed.</p>
    <p style="margin:0;font-size:15px;line-height:25px;color:#CBD5E1;">Need to make changes? Text us at <strong style="color:${gold};">${contact.phone}</strong>.</p>
  </td></tr>
  <tr><td style="background-color:${obsidian};padding:22px 28px;border-top:2px solid ${gold};">
    <p style="margin:0 0 6px 0;font-size:15px;color:${vapor};font-weight:600;">&mdash; The ${contact.businessName} Team</p>
    <p style="margin:0 0 4px 0;font-family:${MONO};font-size:13px;line-height:22px;color:#94A3B8;"><a href="mailto:${contact.email}" style="color:${gold};text-decoration:none;">${contact.email}</a></p>
    <p style="margin:0 0 4px 0;font-family:${MONO};font-size:13px;line-height:22px;color:#94A3B8;">Text: <a href="sms:${contact.phoneTel}" style="color:${gold};text-decoration:none;">${contact.phone}</a></p>
    <p style="margin:0 0 12px 0;font-family:${MONO};font-size:13px;line-height:22px;color:#94A3B8;"><a href="${contact.website}" style="color:${gold};text-decoration:none;">${contact.website}</a></p>
    <p style="margin:0;font-family:${MONO};font-size:11px;color:#64748B;letter-spacing:0.5px;">&copy; ${new Date().getUTCFullYear()} ${contact.legalName.toUpperCase()}. ALL RIGHTS RESERVED.</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

// Team notice: a request nobody confirmed gave its slot back.
function buildReleasedEmail(appt, contact) {
  const { gold, obsidian, asphalt, vapor } = contact.theme;
  return `<!DOCTYPE html>
<html lang="en" style="margin:0;padding:0;">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:${obsidian};font-family:${FONT};color:${vapor};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${obsidian};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:${asphalt};border-radius:14px;overflow:hidden;border:1px solid rgba(212,175,55,0.15);">
  <tr><td style="background-color:${obsidian};padding:22px 28px;border-bottom:2px solid ${gold};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-size:18px;font-weight:700;letter-spacing:3px;color:#FFFFFF;">${contact.businessNameHeader}</td>
      <td align="right" style="font-family:${MONO};font-size:11px;letter-spacing:2px;color:${gold};font-weight:700;text-transform:uppercase;">Released</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:28px 28px 6px 28px;">
    <p style="margin:0 0 6px 0;font-family:${MONO};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${gold};font-weight:700;">Request Expired</p>
    <h1 style="margin:0;font-size:24px;line-height:32px;color:${vapor};font-weight:700;">${esc(appt.customer_name || 'A client')}</h1>
    <p style="margin:4px 0 0 0;font-family:${MONO};font-size:13px;color:#94A3B8;">${esc(appt.preferred_date)} at ${esc(appt.preferred_time)}</p>
  </td></tr>
  <tr><td style="padding:16px 28px 8px 28px;background-color:#0F1115;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fieldRow('Client Name', appt.customer_name)}
      ${fieldRow('Phone', appt.customer_phone)}
      ${fieldRow('Email', appt.customer_email)}
      ${fieldRow('Service', appt.service_label)}
      ${fieldRow('Vehicle', appt.vehicle_info)}
    </table>
  </td></tr>
  <tr><td style="padding:18px 28px 26px 28px;">
    <p style="margin:0;font-size:15px;line-height:25px;color:#CBD5E1;">Nobody confirmed this request within 24 hours, so the slot has been released and is open again. The client was not messaged.</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    // Authorization: scheduled task — runs unattended under the platform's admin context,
    // so base44.auth.me() resolves to an admin. External/anonymous callers are rejected
    // (CWE-306). Internal function-to-function calls may present the shared SCHEDULER_TOKEN.
    const gate = await requireAdminOrSchedulerToken(base44, req);
    if (gate) return gate;

    // Load business config for timezone + live contact info (phone/email/website).
    const contact = await loadBusinessContact(base44);
    const businessId = (contact.cfg && contact.cfg.business_id) || 'vds';
    const cfg = contact.cfg;
    const tz = (cfg && cfg.timezone) || 'America/New_York';

    // Phase 8: read from the Job entity (source of truth). Fetch all recent jobs and
    // filter for upcoming confirmed statuses client-side (filter() takes exact matches).
    const allJobs = await base44.asServiceRole.entities.Job.filter({ business_id: businessId }, '-updated_date', 500);
    const jobs = (allJobs || []).filter(j => UPCOMING_STATUSES.has(j.status));
    const now = Date.now();
    let emailSent = 0, smsSent = 0, skipped = 0;

    for (const job of jobs) {
      const startMs = jobStartMs(job, tz);
      if (startMs == null) { skipped++; continue; }
      const msUntilStart = startMs - now;

      // Skip past appointments
      if (msUntilStart <= 0) { skipped++; continue; }

      // 24h reminder: send if between 1h and 24h away and not yet sent.
      // Text first, email as the fallback — a client who booked by phone only has no email
      // on file, so an email-only reminder would silently never reach them.
      if (msUntilStart > WINDOW_1H && msUntilStart <= WINDOW_24H && !job.reminder_24h_email_sent) {
        const firstName = (job.customer_name || '').split(' ')[0] || 'there';
        let sent24h = false;
        if (smsAutomationAllowed(cfg, 'reminder_sms') && job.sms_consent !== false && job.customer_phone) {
          const msg = `Hi ${firstName}, a reminder that your ${contact.businessName} detailing appointment is ${dayLabel(job.appointment_date, tz)} at ${job.appointment_time}.${job.address ? ' Service address: ' + job.address : ''} Need to change it? Text ${contact.phone}. — ${contact.businessName}`;
          sent24h = await sendTwilioSms(base44, job.customer_phone, msg, job.customer_name, 'reminder_24h', businessId);
          if (sent24h) {
            await base44.asServiceRole.entities.Job.update(job.id, { reminder_24h_email_sent: true });
            smsSent++;
          }
        }
        if (!sent24h && emailAutomationAllowed(cfg, 'reminder_email') && job.customer_email) {
          try {
            const html = buildReminderEmail(firstName, job, contact);
            await base44.asServiceRole.integrations.Core.SendEmail({
              to: job.customer_email,
              subject: `Reminder: Your ${contact.businessName} Appointment — ${job.appointment_date} at ${job.appointment_time}`,
              body: html,
              from_name: contact.businessName,
            });
            await base44.asServiceRole.entities.Job.update(job.id, { reminder_24h_email_sent: true });
            emailSent++;
          } catch (e) { console.error('24h reminder email failed (may not be registered):', e.message); }
        }
      }

      // 1h reminder: send if within 1h and not yet sent.
      // SMS first (Growth+ with reminder_sms toggle + consent); falls back to email
      // (Basic+ with reminder_email toggle) whenever SMS can't fire — so turning
      // reminder_sms off routes the reminder to email, never into the void.
      if (msUntilStart > 0 && msUntilStart <= WINDOW_1H && !job.reminder_1h_sent) {
        const firstName = (job.customer_name || '').split(' ')[0] || 'there';
        let sent1h = false;
        if (smsAutomationAllowed(cfg, 'reminder_sms') && job.sms_consent !== false && job.customer_phone) {
          const msg = `Hi ${firstName}, your ${contact.businessName} detailing appointment starts in about 1 hour at ${job.appointment_time}.${job.address ? ' Service address: ' + job.address : ''} Please ensure your vehicle is accessible. Questions? Text ${contact.phone}. — ${contact.businessName}`;
          const sent = await sendTwilioSms(base44, job.customer_phone, msg, job.customer_name, 'reminder_1h', businessId);
          if (sent) {
            await base44.asServiceRole.entities.Job.update(job.id, { reminder_1h_sent: true });
            smsSent++;
            sent1h = true;
          }
        }
        if (!sent1h && emailAutomationAllowed(cfg, 'reminder_email') && job.customer_email) {
          try {
            const html = buildReminderEmail(firstName, job, contact);
            await base44.asServiceRole.integrations.Core.SendEmail({
              to: job.customer_email,
              subject: `Reminder: Your ${contact.businessName} appointment starts soon — ${job.appointment_date} at ${job.appointment_time}`,
              body: html,
              from_name: contact.businessName,
            });
            await base44.asServiceRole.entities.Job.update(job.id, { reminder_1h_sent: true });
            emailSent++;
          } catch (e) { console.error('1h reminder email failed (may not be registered):', e.message); }
        }
      }
    }

    // ── Expired requests: a slot is held for 24 hours, then released ───────────
    // A booking is a request until the team confirms it through Valerie. One that nobody
    // confirms gives its slot back so the day is not lost: the calendar event is removed and
    // the appointment cancelled (availability ignores cancelled appointments), and the team
    // is emailed so the client is never left hanging silently.
    let released = 0;
    const todayStr = new Date().toISOString().split('T')[0];
    const pending = await base44.asServiceRole.entities.Appointment
      .filter({ business_id: businessId, status: 'pending' }, 'created_date', 200)
      .catch(() => []);

    for (const appt of pending || []) {
      if (!appt.created_date || (appt.preferred_date || '') < todayStr) continue;
      if (now - new Date(appt.created_date).getTime() < WINDOW_24H) continue;

      try {
        if (appt.google_calendar_event_id) {
          try {
            const { accessToken } = await base44.asServiceRole.connectors.getConnection('googlecalendar');
            await gcal(accessToken, 'DELETE', `/calendars/primary/events/${appt.google_calendar_event_id}`, null);
          } catch (e) { console.error('Release: calendar delete failed:', e.message); }
        }

        await base44.asServiceRole.entities.Appointment.update(appt.id, { status: 'cancelled' });
        if (appt.job_id) {
          await base44.asServiceRole.entities.Job.update(appt.job_id, { status: 'cancelled' }).catch(() => {});
        }
        released++;

        await sendCustomerEmail(base44, {
          to: contact.internalEmail,
          subject: `Request expired — ${appt.customer_name} — ${appt.preferred_date} ${appt.preferred_time}`,
          html: buildReleasedEmail(appt, contact),
          fromName: contact.businessName,
          businessId,
        });

        await base44.asServiceRole.functions.invoke('logEvent', {
          event_type: 'appointment_cancelled', entity_type: 'appointment', entity_id: appt.id,
          business_id: businessId,
          description: `Unconfirmed request released after 24h — ${appt.customer_name} — ${appt.preferred_date} ${appt.preferred_time}`,
          metadata: { appointment_id: appt.id, reason: 'request_expired' },
          scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
        }).catch(() => {});
      } catch (e) { console.error('Release of unconfirmed request failed:', e.message); }
    }

    return Response.json({ success: true, processed: jobs.length, email_sent: emailSent, sms_sent: smsSent, skipped, released });
  } catch (error) {
    console.error('appointmentReminders error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});