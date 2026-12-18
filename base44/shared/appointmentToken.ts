// Signed tokens for appointment links sent to clients by email (the cancel button).
// A client clicking a link in their inbox has no session, so the link itself has to be the
// credential. The token is an HMAC-SHA256 of the appointment id keyed by SCHEDULER_TOKEN:
// it cannot be produced by guessing or enumerating appointment ids, and it only ever
// authorises the single appointment it was issued for.

async function hmac(payload) {
  const key = Deno.env.get('SCHEDULER_TOKEN') || '';
  if (!key) return '';
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(payload));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function appointmentCancelToken(appointmentId) {
  if (!appointmentId) return '';
  const full = await hmac('cancel:' + appointmentId);
  return full.slice(0, 40);
}

export async function verifyAppointmentCancelToken(appointmentId, token) {
  if (!appointmentId || !token) return false;
  const expected = await appointmentCancelToken(appointmentId);
  if (!expected || expected.length !== String(token).length) return false;
  // Constant-time comparison — a timing side channel would leak the token character by character.
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ String(token).charCodeAt(i);
  }
  return diff === 0;
}