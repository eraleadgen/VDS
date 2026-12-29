// Fleet context shared by the CDLC fleet portal and Valerie.
// A fleet owner texts from the number saved on his FleetAccount, so Valerie recognizes him
// as a fleet client instead of a new retail customer, and the portal counts each car's
// details the same way she reports them.

export const FLEET_BUSINESS_ID = 'vds';
export const FLEET_PARTNER_CODE = 'cdlc';
export const FLEET_PORTAL_PATH = '/cdlc';
export const FLEET_PER_CAR_PRICE = 200;

function last10(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
}

// The cars in a fleet's garage, each with the number of details actually performed on it.
// Cancelled jobs never count.
export async function loadFleetVehicles(base44, accountId) {
  const rows = await base44.asServiceRole.entities.FleetVehicle.filter(
    { fleet_account_id: accountId }, 'created_date', 100,
  );
  const active = (rows || []).filter((v) => v.status !== 'removed');
  if (!active.length) return active;

  const counts = {};
  try {
    const jobs = await base44.asServiceRole.entities.Job.filter(
      { fleet_vehicle_id: { $in: active.map((v) => v.id) } }, '-created_date', 500,
    );
    for (const job of jobs || []) {
      if (job.status === 'cancelled') continue;
      counts[job.fleet_vehicle_id] = (counts[job.fleet_vehicle_id] || 0) + 1;
    }
  } catch (e) {
    console.error('loadFleetVehicles wash count failed:', e.message);
  }
  return active.map((v) => ({ ...v, washes: counts[v.id] || 0 }));
}

// Every place the fleet keeps cars: the saved list, plus the default address if it predates it.
export function savedAddresses(account) {
  const list = Array.isArray(account.service_addresses) ? account.service_addresses : [];
  return [...new Set(
    [...list, account.service_address]
      .map((a) => String(a || '').trim())
      .filter(Boolean),
  )];
}

// Match an inbound phone to a fleet account. Returns null for everyone else.
export async function findFleetByPhone(base44, businessId, phone) {
  const want = last10(phone);
  if (!want) return null;
  const fleets = await base44.asServiceRole.entities.FleetAccount.filter({
    business_id: businessId || FLEET_BUSINESS_ID,
    partner_code: FLEET_PARTNER_CODE,
  }).catch(() => []);
  const account = (fleets || []).find((f) => last10(f.phone) === want);
  if (!account) return null;
  return { account, cars: await loadFleetVehicles(base44, account.id) };
}