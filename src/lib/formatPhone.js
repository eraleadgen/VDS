// Display format for phone numbers: (470) 555-0134.
// Accepts the common shapes people type into config ("+1 470-555-0134", "4705550134",
// "470.555.0134") and leaves anything unexpected exactly as it was.
export function formatPhone(value) {
  const raw = String(value || '').trim();
  const digits = raw.replace(/\D/g, '');
  const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (local.length !== 10) return raw;
  return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
}

// The business number is text-only — Valerie answers texts and email, never voice calls —
// so links open the messaging app rather than the dialer.
export function phoneSms(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits ? `sms:${digits}` : '';
}