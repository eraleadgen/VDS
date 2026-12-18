import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { rainOutlook, RAIN_THRESHOLD_PCT } from '../../shared/weatherGuard.ts';

// Daily rain risk check (called by the "Rain Risk Check" workflow).
// Flags booked jobs whose date the forecast says will rain and emails the team once per
// newly flagged job. Clears the flag when the forecast improves, so a later warning can
// flag the same job again.

const SCHEDULED_STATUSES = ['appointment_scheduled', 'specialist_assigned', 'appointment_confirmed', 'rescheduled'];

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    // Workflow-only function — its URL is public, so it authenticates as an admin.
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const businessId = user.business_id || 'vds';
    const cfgs = await base44.asServiceRole.entities.BusinessConfig.filter({ business_id: businessId, is_active: true });
    const cfg = cfgs && cfgs[0];
    const tz = cfg?.timezone || 'America/New_York';
    const forecast = await rainOutlook(tz);

    const today = new Date().toISOString().slice(0, 10);
    const jobs = await base44.asServiceRole.entities.Job.filter({
      business_id: businessId,
      appointment_date: { $gte: today },
    });

    const updates = [];
    const atRisk = [];
    for (const job of jobs || []) {
      if (!SCHEDULED_STATUSES.includes(job.status)) continue;
      const date = (job.appointment_date || '').slice(0, 10);
      const chance = forecast[date];
      if (typeof chance !== 'number') continue; // outside the forecast window — never flagged
      const rainy = chance >= RAIN_THRESHOLD_PCT;
      if (rainy && !job.weather_risk) {
        updates.push({ id: job.id, weather_risk: true });
        atRisk.push({ ...job, chance });
      } else if (!rainy && job.weather_risk) {
        updates.push({ id: job.id, weather_risk: false });
      }
    }
    if (updates.length) await base44.asServiceRole.entities.Job.bulkUpdate(updates);

    if (atRisk.length) {
      const lines = atRisk
        .sort((a, b) => (a.appointment_date || '').localeCompare(b.appointment_date || ''))
        .map(j => `${j.appointment_date} at ${j.appointment_time || 'time TBD'} — ${j.customer_name || 'Customer'} — ${j.service_label || j.service_package} — ${j.address || 'address TBD'} (${j.chance}% rain)`);
      const to = cfg?.business_email || Deno.env.get('ERA_NOTIFICATION_EMAIL');
      if (to) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to,
            from_name: cfg?.business_name || 'VDS Mobile',
            subject: `Rain risk on ${atRisk.length} appointment${atRisk.length === 1 ? '' : 's'}`,
            body: `The forecast shows a ${RAIN_THRESHOLD_PCT}% or higher chance of rain on these booked appointments:\n\n${lines.join('\n')}\n\nReschedule them or confirm with the customer.`,
          });
        } catch (e) { console.error('rain alert email failed:', e.message); }
      } else {
        console.error('rain alert: no business_email or ERA_NOTIFICATION_EMAIL set');
      }
    }

    return Response.json({ success: true, checked: (jobs || []).length, flagged: atRisk.length });
  } catch (error) {
    console.error('checkWeatherRisk error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}