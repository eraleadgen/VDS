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

async function sendViaPlatform(base44, { to, subject, html, fromName }) {
  await base44.asServiceRole.integrations.Core.SendEmail({
    to,
    subject,
    body: html,
    from_name: fromName || undefined,
  });
}

async function sendViaEsp({ to, subject, html }) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY not set' };
  const fromAddress = Deno.env.get('RESEND_FROM_EMAIL') || 'no-reply@detailing.app';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: fromAddress, to, subject, html }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `Resend ${res.status}: ${text}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function sendCustomerEmail(base44, { to, subject, html, fromName, businessId = 'vds' }) {
  if (!to) return { channel: 'none', sent: false, error: 'no recipient' };

  // The ESP goes first. The platform's SendEmail can accept a send for an address it will
  // not actually deliver to and still return without an error, which left the business
  // inbox with no booking notification at all. The verified Resend domain answers with a
  // real status, so it is the reliable first attempt and the platform is the fallback.
  const esp = await sendViaEsp({ to, subject, html });
  if (esp.ok) return { channel: 'esp', sent: true };
  console.error('ESP send failed, falling back to platform SendEmail:', esp.error);

  try {
    await sendViaPlatform(base44, { to, subject, html, fromName });
    return { channel: 'platform', sent: true };
  } catch (e) {
    console.error('platform SendEmail failed too:', e.message);
  }

  return { channel: 'esp', sent: false, error: esp.error };
}