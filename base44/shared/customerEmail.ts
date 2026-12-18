// Hybrid customer email delivery — closes the guest-confirmation gap.
// The platform's built-in Core.SendEmail reliably reaches REGISTERED app users and can also
// reach non-users when the app has its own verified email domain. The external ESP (Resend,
// via RESEND_API_KEY) is the fallback for guests — but a Resend account that has not verified
// a sending domain can only mail its own address, so it must never be the only attempt.
// Each email therefore tries the ESP first (it answers with a real delivery status) and the
// platform second.
//
// Returns { channel: 'platform'|'esp'|'none', sent: boolean, error?: string } so callers
// can log outcomes without parsing exceptions.

import { loadBusinessContact } from './businessContact.ts';

async function sendViaPlatform(base44, { to, subject, html, fromName }) {
  await base44.asServiceRole.integrations.Core.SendEmail({
    to,
    subject,
    body: html,
    from_name: fromName || undefined,
  });
}

// The display name is the business, never the sending provider — otherwise the inbox shows
// the ESP's name. reply_to points at the business email so a client hitting Reply reaches the
// team rather than an unattended sending address.
async function sendViaEsp({ to, subject, html, businessName, replyTo }) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY not set' };
  // A sender on resend.dev can only mail the provider's own test address, so once the
  // business domain is verified we send from it rather than silently failing.
  const configuredFrom = Deno.env.get('RESEND_FROM_EMAIL') || '';
  const fromAddress = !configuredFrom || configuredFrom.endsWith('@resend.dev')
    ? 'hello@vdsmobile.com'
    : configuredFrom;
  const from = businessName ? `${businessName} <${fromAddress}>` : fromAddress;
  const post = async (fromValue) => fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: fromValue,
      to,
      subject,
      html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  try {
    let res = await post(from);
    // A sender address that rejects a display name still delivers bare — never lose the mail
    // over the label.
    if (!res.ok && from !== fromAddress) res = await post(fromAddress);
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `Resend ${res.status}: ${text}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// Business identity for the sender line, read once per business per warm function instance.
const _brands = {};
async function brandFor(base44, businessId) {
  if (_brands[businessId]) return _brands[businessId];
  try { _brands[businessId] = await loadBusinessContact(base44, businessId); }
  catch { _brands[businessId] = { businessName: 'VDS Mobile', internalEmail: '' }; }
  return _brands[businessId];
}

export async function sendCustomerEmail(base44, { to, subject, html, fromName, businessId = 'vds' }) {
  if (!to) return { channel: 'none', sent: false, error: 'no recipient' };

  // The ESP goes first. The platform's SendEmail can accept a send for an address it will
  // not actually deliver to and still return without an error, which left the business
  // inbox with no booking notification at all. The verified Resend domain answers with a
  // real status, so it is the reliable first attempt and the platform is the fallback.
  const brand = await brandFor(base44, businessId);
  const esp = await sendViaEsp({
    to, subject, html,
    businessName: fromName || brand.businessName,
    replyTo: brand.internalEmail || undefined,
  });
  if (esp.ok) return { channel: 'esp', sent: true };
  console.error('ESP send failed, falling back to platform SendEmail:', esp.error);

  try {
    await sendViaPlatform(base44, { to, subject, html, fromName: fromName || brand.businessName });
    return { channel: 'platform', sent: true };
  } catch (e) {
    console.error('platform SendEmail failed too:', e.message);
  }

  return { channel: 'esp', sent: false, error: esp.error };
}