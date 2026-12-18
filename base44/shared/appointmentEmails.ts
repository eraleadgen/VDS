// Shared appointment email templates — one place for the client and internal emails that
// every booking status change sends, so the booking acknowledgement, the confirmation and
// the team's copies all stay visually and structurally identical.
// Plain module: builders only, no handler.

const FONT = "'Space Grotesk','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "'Space Mono','Courier New',monospace";
const SERIF = "'Fraunces',Georgia,'Times New Roman',serif";

export function esc(s) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

// Spec row — the mono uppercase label on the left, the value right-aligned, separated by a
// hairline. Matches the spec lists on the site instead of a stacked label/value pair.
export function fieldRow(label, value, vapor) {
  if (!value) return '';
  return `<tr>
      <td style="padding:11px 0;border-bottom:1px solid rgba(255,255,255,0.07);font-family:${MONO};font-size:10px;letter-spacing:1.6px;text-transform:uppercase;color:#94A3B8;white-space:nowrap;vertical-align:top;">${label}</td>
      <td align="right" style="padding:11px 0 11px 16px;border-bottom:1px solid rgba(255,255,255,0.07);font-size:15px;line-height:22px;color:${vapor};font-weight:500;">${esc(value)}</td>
    </tr>`;
}

// One normalized shape for a booking, built from the Appointment mirror and/or the Job, so
// every email renders the same fields no matter which record the caller has.
export function appointmentView(appt, job) {
  return {
    customer_name: appt?.customer_name || job?.customer_name || '',
    customer_email: appt?.customer_email || job?.customer_email || '',
    customer_phone: appt?.customer_phone || job?.customer_phone || '',
    date: appt?.preferred_date || job?.appointment_date || '',
    time: appt?.preferred_time || job?.appointment_time || '',
    service: appt?.service_label || job?.service_label || '',
    address: appt?.service_address || job?.address || '',
    vehicle: appt?.vehicle_info || job?.vehicle_info || '',
    specialist: appt?.contractor_name || job?.specialist_name || '',
    notes: appt?.notes || job?.notes || '',
    price: job?.final_price ?? job?.estimated_price ?? null,
  };
}

function detailsBlock(appt, contact, { withPrice = false, withSpecialist = false } = {}) {
  const { vapor } = contact.theme;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fieldRow('Date', appt.date, vapor)}
      ${fieldRow('Time', appt.time, vapor)}
      ${fieldRow('Service', appt.service, vapor)}
      ${fieldRow('Service Address', appt.address, vapor)}
      ${fieldRow('Vehicle', appt.vehicle, vapor)}
      ${withPrice ? fieldRow('Price', appt.price != null ? '$' + appt.price : '', vapor) : ''}
      ${withSpecialist ? fieldRow('Your Specialist', appt.specialist, vapor) : ''}
    </table>`;
}

function section(contact, title, inner) {
  const { gold } = contact.theme;
  return `<tr><td style="padding:16px 28px 8px 28px;background-color:#0F1115;">
    <p style="margin:0 0 12px 0;padding-top:14px;font-family:${MONO};font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${gold};">${title}</p>
    ${inner}
  </td></tr>`;
}

function shell(contact, { badge, eyebrow, heading, subline, body }) {
  const { gold, obsidian, asphalt, vapor } = contact.theme;
  // The logo lockup is the header, exactly like the site's own top bar. The business name is
  // the alt text, so a client with images off still knows who the mail is from.
  const lockup = contact.logoUrl
    ? `<img src="${contact.logoUrl}" alt="${esc(contact.businessName)}" height="30" style="display:block;height:30px;width:auto;border:0;outline:none;text-decoration:none;">`
    : `<span style="font-size:18px;font-weight:700;letter-spacing:3px;color:#FFFFFF;">${contact.businessNameHeader}</span>`;
  return `<!DOCTYPE html>
<html lang="en" style="margin:0;padding:0;">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"></head>
<body style="margin:0;padding:0;background-color:${obsidian};color-scheme:dark;font-family:${FONT};color:${vapor};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${obsidian};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:${asphalt};border-radius:14px;overflow:hidden;border:1px solid rgba(212,175,55,0.15);box-shadow:0 8px 30px rgba(0,0,0,0.5);">
  <tr><td style="background-color:${obsidian};padding:22px 28px;border-bottom:2px solid ${gold};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:middle;">${lockup}</td>
      <td align="right" style="vertical-align:middle;font-family:${MONO};font-size:11px;letter-spacing:2px;color:${gold};font-weight:700;text-transform:uppercase;">${badge}</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:28px 28px 6px 28px;">
    <p style="margin:0 0 6px 0;font-family:${MONO};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${gold};font-weight:700;">${eyebrow}</p>
    <h1 style="margin:0;font-family:${SERIF};font-size:28px;line-height:36px;color:${vapor};font-weight:400;">${heading}</h1>
    ${subline ? `<p style="margin:4px 0 0 0;font-family:${MONO};font-size:13px;color:#94A3B8;">${subline}</p>` : ''}
  </td></tr>
  ${body}
  <tr><td style="background-color:${obsidian};padding:22px 28px;border-top:2px solid ${gold};">
    <p style="margin:0 0 6px 0;font-size:15px;color:${vapor};font-weight:600;">&mdash; The ${contact.businessName} Team</p>
    <p style="margin:0 0 4px 0;font-family:${MONO};font-size:13px;line-height:22px;color:#94A3B8;"><a href="sms:${esc(contact.phoneTel)}" style="color:${gold};text-decoration:none;">${esc(contact.phone)}</a></p>
    <p style="margin:0 0 4px 0;font-family:${MONO};font-size:13px;line-height:22px;color:#94A3B8;"><a href="${esc(contact.website)}" style="color:${gold};text-decoration:none;">${esc(contact.websiteDisplay || contact.website)}</a></p>
    <p style="margin:0;font-family:${MONO};font-size:11px;color:#64748B;letter-spacing:0.5px;">&copy; ${new Date().getUTCFullYear()} ${contact.legalName.toUpperCase()}. ALL RIGHTS RESERVED.</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

function paragraph(text) {
  return `<tr><td style="padding:14px 28px 0 28px;"><p style="margin:0 0 16px 0;font-size:15px;line-height:25px;color:#CBD5E1;">${text}</p></td></tr>`;
}

// ── Client: booking received (acknowledgement, not a confirmation) ──────────
export function buildBookingReceivedEmail(appt, contact) {
  const { gold } = contact.theme;
  const firstName = (appt.customer_name || '').split(' ')[0] || 'there';
  const notesBlock = appt.notes
    ? `<tr><td style="padding:16px 28px 8px 28px;background-color:#0F1115;">
    <p style="margin:0 0 10px 0;padding-top:14px;font-family:${MONO};font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${gold};">Vehicles / Notes</p>
    <p style="margin:0;font-size:14px;line-height:22px;color:#CBD5E1;white-space:pre-wrap;">${esc(appt.notes)}</p>
  </td></tr>`
    : '';
  return shell(contact, {
    badge: 'Received',
    eyebrow: 'Booking Received',
    heading: `Hi ${esc(firstName)},`,
    subline: '',
    body: [
      paragraph(`We've received your booking request for <strong style="color:#E2E8F0;">${esc(appt.service)}</strong> on ${esc(appt.date)} at ${esc(appt.time)}.`),
      paragraph('Our team confirms every appointment personally, so this is not confirmed yet. You\'ll get a second email the moment it is.'),
      section(contact, 'What You Sent Us', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fieldRow('Name', appt.customer_name, contact.theme.vapor)}
        ${fieldRow('Phone', appt.customer_phone, contact.theme.vapor)}
        ${fieldRow('Email', appt.customer_email, contact.theme.vapor)}
        ${fieldRow('Date', appt.date, contact.theme.vapor)}
        ${fieldRow('Time', appt.time, contact.theme.vapor)}
        ${fieldRow('Service', appt.service, contact.theme.vapor)}
        ${fieldRow('Service Address', appt.address, contact.theme.vapor)}
        ${fieldRow('Vehicle', appt.vehicle, contact.theme.vapor)}
      </table>`),
      notesBlock,
      paragraph(`Need to change something? Text us at <strong style="color:${gold};">${esc(contact.phone)}</strong>.`),
    ].join(''),
  });
}

// ── Internal: new booking ──────────────────────────────────────────────────
export function buildBookingInternalEmail(appt, contact) {
  const { gold } = contact.theme;
  const notesBlock = appt.notes
    ? `<tr><td style="padding:16px 28px 8px 28px;background-color:#0F1115;">
    <p style="margin:0 0 10px 0;padding-top:14px;font-family:${MONO};font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${gold};">Vehicles / Notes</p>
    <p style="margin:0;font-size:14px;line-height:22px;color:#CBD5E1;white-space:pre-wrap;">${esc(appt.notes)}</p>
  </td></tr>`
    : '';
  return shell(contact, {
    badge: 'New Booking',
    eyebrow: 'Booking Request',
    heading: esc(appt.customer_name),
    subline: `${esc(appt.date)} at ${esc(appt.time)}`,
    body: [
      `<tr><td style="padding:20px 28px 8px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fieldRow('Client Name', appt.customer_name, contact.theme.vapor)}
        ${fieldRow('Phone', appt.customer_phone, contact.theme.vapor)}
        ${fieldRow('Email', appt.customer_email, contact.theme.vapor)}
        ${fieldRow('Service Address', appt.address, contact.theme.vapor)}
      </table></td></tr>`,
      section(contact, 'Appointment', detailsBlock(appt, contact, { withSpecialist: true })),
      notesBlock,
    ].join(''),
  });
}

// ── Client: appointment confirmed, with the cancel button ──────────────────
export function buildConfirmedEmail(appt, contact, cancelUrl) {
  const { gold, obsidian } = contact.theme;
  const firstName = (appt.customer_name || '').split(' ')[0] || 'there';
  const cancelBlock = cancelUrl
    ? `<tr><td style="padding:8px 28px 4px 28px;" align="center">
    <a href="${esc(cancelUrl)}" style="display:inline-block;background-color:${gold};color:${obsidian};font-family:${FONT};font-size:14px;font-weight:700;letter-spacing:0.5px;text-decoration:none;padding:14px 28px;border-radius:6px;">Cancel This Appointment</a>
  </td></tr>
  <tr><td style="padding:10px 28px 0 28px;" align="center">
    <p style="margin:0;font-family:${MONO};font-size:11px;line-height:18px;color:#64748B;letter-spacing:0.5px;">PLANS CHANGED? THE BUTTON ABOVE CANCELS IT. NEED A DIFFERENT TIME? TEXT ${esc(contact.phone)}.</p>
  </td></tr>`
    : paragraph(`Need to change or cancel? Text us at <strong style="color:${gold};">${esc(contact.phone)}</strong>.`);

  return shell(contact, {
    badge: 'Confirmed',
    eyebrow: 'Appointment Confirmed',
    heading: `Hi ${esc(firstName)},`,
    subline: '',
    body: [
      paragraph(`You're confirmed. Your ${contact.businessName} detailing appointment is locked in for ${esc(appt.date)} at ${esc(appt.time)}. We'll text you when your specialist is on the way.`),
      section(contact, 'Appointment Details', detailsBlock(appt, contact, { withPrice: true, withSpecialist: true })),
      paragraph('Please make sure the vehicle is accessible and a water source is available if needed.'),
      cancelBlock,
    ].join(''),
  });
}

// ── Client: appointment cancelled ──────────────────────────────────────────
export function buildCancelledEmail(appt, contact) {
  const { gold } = contact.theme;
  const firstName = (appt.customer_name || '').split(' ')[0] || 'there';
  return shell(contact, {
    badge: 'Cancelled',
    eyebrow: 'Appointment Cancelled',
    heading: `Hi ${esc(firstName)},`,
    subline: '',
    body: [
      paragraph(`Your ${contact.businessName} detailing appointment on ${esc(appt.date)} at ${esc(appt.time)} has been cancelled. We're sorry we won't be servicing your vehicle as scheduled.`),
      section(contact, 'Cancelled Appointment Details', detailsBlock(appt, contact, { withSpecialist: true })),
      paragraph(`Ready to reschedule? Text us at <strong style="color:${gold};">${esc(contact.phone)}</strong> or book a new appointment at <strong style="color:${gold};">${esc(contact.websiteDisplay)}</strong>.`),
    ].join(''),
  });
}

// ── Internal: appointment cancelled ────────────────────────────────────────
export function buildCancelledInternalEmail(appt, contact) {
  return shell(contact, {
    badge: 'Cancelled',
    eyebrow: 'Appointment Cancelled',
    heading: esc(appt.customer_name),
    subline: `${esc(appt.date)} at ${esc(appt.time)}`,
    body: [
      section(contact, 'Cancelled Appointment Details', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fieldRow('Client Name', appt.customer_name, contact.theme.vapor)}
        ${fieldRow('Phone', appt.customer_phone, contact.theme.vapor)}
        ${fieldRow('Email', appt.customer_email, contact.theme.vapor)}
        ${fieldRow('Date', appt.date, contact.theme.vapor)}
        ${fieldRow('Time', appt.time, contact.theme.vapor)}
        ${fieldRow('Service', appt.service, contact.theme.vapor)}
        ${fieldRow('Address', appt.address, contact.theme.vapor)}
        ${fieldRow('Assigned Specialist', appt.specialist, contact.theme.vapor)}
      </table>`),
    ].join(''),
  });
}

// ── Client: job complete, vehicle ready ────────────────────────────────────
export function buildCompletionEmail(appt, contact) {
  const { gold } = contact.theme;
  const firstName = (appt.customer_name || '').split(' ')[0] || 'there';
  return shell(contact, {
    badge: 'Complete',
    eyebrow: 'Your Vehicle Is Ready',
    heading: `Hi ${esc(firstName)},`,
    subline: '',
    body: [
      paragraph(`Your ${esc(appt.service || 'detail')} is complete and your vehicle is ready. Thank you for choosing ${esc(contact.businessName)}.`),
      section(contact, 'Job Summary', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fieldRow('Service', appt.service, contact.theme.vapor)}
        ${fieldRow('Vehicle', appt.vehicle, contact.theme.vapor)}
        ${fieldRow('Date', appt.date, contact.theme.vapor)}
        ${fieldRow('Time', appt.time, contact.theme.vapor)}
      </table>`),
      paragraph(`Questions or feedback? Text us at <strong style="color:${gold};">${esc(contact.phone)}</strong>.`),
    ].join(''),
  });
}

// ── Internal: appointment confirmed ────────────────────────────────────────
export function buildConfirmedInternalEmail(appt, contact) {
  return shell(contact, {
    badge: 'Confirmed',
    eyebrow: 'Appointment Confirmed',
    heading: esc(appt.customer_name),
    subline: `${esc(appt.date)} at ${esc(appt.time)}`,
    body: [
      `<tr><td style="padding:20px 28px 8px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fieldRow('Client Name', appt.customer_name, contact.theme.vapor)}
        ${fieldRow('Phone', appt.customer_phone, contact.theme.vapor)}
        ${fieldRow('Email', appt.customer_email, contact.theme.vapor)}
        ${fieldRow('Service Address', appt.address, contact.theme.vapor)}
      </table></td></tr>`,
      section(contact, 'Appointment', detailsBlock(appt, contact, { withPrice: true, withSpecialist: true })),
    ].join(''),
  });
}