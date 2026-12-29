// Fleet Portal — VDS Gold for a rental fleet (Crème de la Crème Exotics).
// POST /functions/fleetPortal
//
// The signed-in user's email must match FleetAccount.owner_email; every action then works
// only on that fleet's cars. Billing is one Stripe subscription at a flat $200/month per
// enrolled car, and its line-item quantity is kept in step as cars are added, enrolled or
// removed — so the monthly amount always equals the cars actually in VDS Gold.
//
// Bookings reuse the website's own submitBooking path (rain guard, calendar mirror, customer
// records, notifications), then zero the job's price: VDS Gold covers the detail.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import Stripe from 'npm:stripe@17.0.0';

const BUSINESS_ID = 'vds';
const PARTNER_CODE = 'cdlc';
const PER_CAR_PRICE = 200;
// $200/month per car — one Stripe price, quantity = cars enrolled in VDS Gold.
const FLEET_PRICE_ID = 'price_1UpzmD2MUlDjgwKfkr9crOqH';

const CLASS_TO_GROUP = {
  coupe: 'sedan_coupe',
  sedan: 'sedan_coupe',
  hatchback: 'sedan_coupe',
  mid_size_suv: 'truck_suv',
  truck_3_row_suv: 'truck_suv',
  other: 'sedan_coupe',
};

async function loadVehicles(base44, accountId) {
  const rows = await base44.asServiceRole.entities.FleetVehicle.filter(
    { fleet_account_id: accountId }, 'created_date', 100,
  );
  const active = (rows || []).filter((v) => v.status !== 'removed');
  if (!active.length) return active;

  // Each car's wash count comes from the jobs booked for it — cancelled ones never count.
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
    console.error('fleetPortal wash count failed:', e.message);
  }
  return active.map((v) => ({ ...v, washes: counts[v.id] || 0 }));
}

// Every place the fleet keeps cars: the saved list, plus the default address if it predates it.
function savedAddresses(account) {
  const list = Array.isArray(account.service_addresses) ? account.service_addresses : [];
  const all = [...list, account.service_address]
    .map((a) => String(a || '').trim())
    .filter(Boolean);
  return [...new Set(all)];
}

function view(account, vehicles, billing, preview, adminView) {
  const enrolled = vehicles.filter((v) => v.is_enrolled !== false);
  const perCar = account.per_car_price || PER_CAR_PRICE;
  return {
    account: {
      id: account.id,
      brand_name: account.brand_name,
      owner_name: account.owner_name || '',
      owner_email: account.owner_email || '',
      phone: account.phone || '',
      address: account.service_address || '',
      addresses: savedAddresses(account),
      per_car_price: perCar,
      subscription_status: account.subscription_status || 'none',
      has_subscription: !!account.stripe_subscription_id,
    },
    vehicles: vehicles.map((v) => ({
      id: v.id,
      year: v.year || '',
      make: v.make || '',
      model: v.model || '',
      nickname: v.nickname || '',
      classification: v.vehicle_classification || 'coupe',
      enrolled: v.is_enrolled !== false,
      washes: v.washes || 0,
    })),
    enrolled_count: enrolled.length,
    monthly_total: enrolled.length * perCar,
    billing: billing || null,
    preview: !!preview,
    admin_view: !!adminView,
  };
}

// The return from Stripe is the only place the portal learns the subscription id, so on the
// first load after checkout the account adopts the subscription that matches its email and
// our fleet price. Safe to run repeatedly — it stops once the id is stamped.
async function adoptSubscription(base44, stripe, account) {
  if (account.stripe_subscription_id || !account.owner_email) return account;
  try {
    const customers = await stripe.customers.list({ email: account.owner_email, limit: 10 });
    for (const customer of customers.data) {
      const subs = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 20 });
      const sub = subs.data.find((s) => s.items.data.some((i) => i.price?.id === FLEET_PRICE_ID));
      if (!sub) continue;
      const updated = await base44.asServiceRole.entities.FleetAccount.update(account.id, {
        stripe_customer_id: customer.id,
        stripe_subscription_id: sub.id,
        subscription_status: sub.status,
      });
      return { ...account, ...(updated || {}) };
    }
  } catch (e) {
    console.error('fleetPortal adoptSubscription failed:', e.message);
  }
  return account;
}

// Keep the subscription quantity equal to the number of cars enrolled in VDS Gold.
async function syncQuantity(base44, stripe, account, vehicles) {
  const count = vehicles.filter((v) => v.is_enrolled !== false).length;
  if (!account.stripe_subscription_id) {
    return { synced: false, needs_checkout: count > 0, count };
  }
  if (!count) return { synced: false, count, error: 'Enroll at least one car to keep billing active.' };
  try {
    const sub = await stripe.subscriptions.retrieve(account.stripe_subscription_id);
    const item = sub.items.data.find((i) => i.price?.id === FLEET_PRICE_ID) || sub.items.data[0];
    if (!item) return { synced: false, count, error: 'Subscription has no billable car line.' };
    if (item.quantity !== count) {
      await stripe.subscriptions.update(sub.id, {
        items: [{ id: item.id, quantity: count }],
        proration_behavior: 'create_prorations',
      });
    }
    await base44.asServiceRole.entities.FleetAccount.update(account.id, { subscription_status: sub.status });
    return { synced: true, count, status: sub.status, quantity: count };
  } catch (e) {
    console.error('fleetPortal syncQuantity failed:', e.message);
    return { synced: false, count, error: e.message };
  }
}

async function startCheckout(req, stripe, account, vehicles) {
  const count = vehicles.filter((v) => v.is_enrolled !== false).length;
  if (!count) return { error: 'Enroll at least one car first.' };
  const appUrl = req.headers.get('X-Base44-App-Url');
  if (!appUrl) {
    console.error('fleetPortal: X-Base44-App-Url header missing — cannot build return URLs.');
    return { error: 'Unable to start billing right now.' };
  }
  const base = appUrl.replace(/\/$/, '');
  const appId = Deno.env.get('BASE44_APP_ID');
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: account.stripe_customer_id || undefined,
    customer_email: account.stripe_customer_id ? undefined : (account.owner_email || undefined),
    line_items: [{ price: FLEET_PRICE_ID, quantity: count }],
    success_url: `${base}/cdlc?billing=success`,
    cancel_url: `${base}/cdlc`,
    metadata: {
      base44_app_id: appId,
      business_id: BUSINESS_ID,
      fleet_account_id: account.id,
      partner_code: PARTNER_CODE,
      owner_email: account.owner_email || '',
    },
    subscription_data: {
      metadata: {
        base44_app_id: appId,
        fleet_account_id: account.id,
        partner_code: PARTNER_CODE,
      },
    },
  });
  return { url: session.url };
}

async function book(base44, account, vehicles, data) {
  const car = vehicles.find((v) => v.id === data.vehicle_id);
  if (!car) return { error: 'Choose one of your cars.' };
  if (!data.date || !data.time) return { error: 'Choose a date and time.' };
  // He picks which location this detail is for, so a fleet with two lots books the right one.
  const address = String(data.address || account.service_address || '').trim();
  if (!account.phone || !address) {
    return { error: 'Add your phone and a service address before booking.' };
  }

  const info = [car.year, car.make, car.model].filter(Boolean).join(' ') || 'Fleet vehicle';
  const res = await base44.asServiceRole.functions.invoke('submitBooking', {
    scheduler_token: Deno.env.get('SCHEDULER_TOKEN'),
    business_id: BUSINESS_ID,
    name: account.owner_name || account.brand_name,
    phone: account.phone,
    email: account.owner_email || '',
    address,
    service_type: 'full_detail',
    vehicle_type: CLASS_TO_GROUP[car.vehicle_classification] || 'sedan_coupe',
    vehicle_info: info,
    vehicle_classification: car.vehicle_classification || 'coupe',
    preferred_date: data.date,
    preferred_time: data.time,
    sms_consent: true,
    notes: `VDS Gold fleet · ${account.brand_name}${car.nickname ? ` · ${car.nickname}` : ''}`,
  });
  const out = res?.data ?? res;
  if (!out || out.success === false || out.error) {
    return { error: out?.error || 'The booking could not be created.' };
  }

  // VDS Gold covers the detail — the per-car subscription pays for it, so the job carries no price.
  if (out.job_id) {
    try {
      await base44.asServiceRole.entities.Job.update(out.job_id, {
        estimated_price: 0,
        final_price: 0,
        business_id: BUSINESS_ID,
        fleet_vehicle_id: car.id,
      });
    } catch (e) {
      console.error('fleetPortal zero price failed:', e.message);
    }
  }

  // A location he typed for the first time becomes a saved choice for the next booking.
  const known = savedAddresses(account);
  if (!known.includes(address)) {
    try {
      const list = [...known, address].slice(0, 8);
      await base44.asServiceRole.entities.FleetAccount.update(account.id, {
        service_addresses: list,
        service_address: list[0],
      });
    } catch (e) {
      console.error('fleetPortal saving new address failed:', e.message);
    }
  }

  return { success: true, date: data.date, time: data.time, vehicle: info, job_id: out.job_id || null };
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'me';

    let user = null;
    try { user = await base44.auth.me(); } catch { user = null; }
    const signedIn = String(user?.email || '').trim().toLowerCase();

    // The portal stays open for review until the fleet account carries the client's email —
    // the login wall switches on the moment owner_email is set.
    const fleets = await base44.asServiceRole.entities.FleetAccount.filter({
      business_id: BUSINESS_ID,
      partner_code: PARTNER_CODE,
    });
    const fleet = (fleets || [])[0] || null;
    const ownerEmail = String(fleet?.owner_email || '').trim().toLowerCase();

    // The business owner (an app admin) can open the portal without the client's login.
    const isAdmin = String(user?.role || '') === 'admin';

    let account = null;
    let preview = false;
    let adminView = false;
    if (fleet && ownerEmail && ownerEmail === signedIn) {
      account = fleet;
    } else if (fleet && isAdmin) {
      account = fleet;
      adminView = true;
    } else if (fleet && !ownerEmail) {
      account = fleet;
      preview = true;
    }

    if (!account) {
      if (!signedIn) return Response.json({ error: 'Sign in to open your fleet portal.' }, { status: 401 });
      return Response.json({ signed_in_email: user.email, account: null, vehicles: [] });
    }

    // Anonymous review is view-only; a signed-in reviewer can try every control.
    const readOnly = preview && !signedIn;
    const MUTATING = ['save_details', 'add_vehicle', 'remove_vehicle', 'set_enrolled', 'billing', 'book'];
    if (readOnly && MUTATING.includes(action)) {
      return Response.json({ error: 'Sign in to make changes.' }, { status: 403 });
    }
    // Billing runs on the client's own card, so neither the open preview nor the admin view
    // starts it — only the fleet owner can.
    if (action === 'billing' && (preview || adminView)) {
      return Response.json({
        error: adminView ? 'Billing is managed by the fleet owner.' : "Billing starts once the client's account is linked.",
      }, { status: 400 });
    }

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY'));

    if (action === 'me') {
      account = await adoptSubscription(base44, stripe, account);
      return Response.json(view(account, await loadVehicles(base44, account.id), null, preview, adminView));
    }

    if (action === 'save_details') {
      const patch = {};
      if (typeof body.owner_name === 'string') patch.owner_name = body.owner_name.trim().slice(0, 120);
      if (typeof body.phone === 'string') patch.phone = body.phone.trim().slice(0, 40);
      if (Array.isArray(body.addresses)) {
        // The first saved location stays the default; bookings still pick one explicitly.
        const list = [...new Set(
          body.addresses.map((a) => String(a || '').trim().slice(0, 300)).filter(Boolean),
        )].slice(0, 8);
        patch.service_addresses = list;
        patch.service_address = list[0] || '';
      }
      account = await base44.asServiceRole.entities.FleetAccount.update(account.id, patch);
      return Response.json(view(account, await loadVehicles(base44, account.id)));
    }

    if (action === 'add_vehicle') {
      const make = String(body.make || '').trim();
      const model = String(body.model || '').trim();
      if (!make || !model) return Response.json({ error: 'A make and model are required.' }, { status: 400 });
      await base44.asServiceRole.entities.FleetVehicle.create({
        business_id: BUSINESS_ID,
        fleet_account_id: account.id,
        owner_email: account.owner_email || user.email,
        year: String(body.year || '').trim(),
        make,
        model,
        nickname: String(body.nickname || '').trim(),
        vehicle_classification: CLASS_TO_GROUP[body.classification] ? body.classification : 'coupe',
        is_enrolled: true,
        status: 'active',
      });
      const vehicles = await loadVehicles(base44, account.id);
      const billing = await syncQuantity(base44, stripe, account, vehicles);
      return Response.json(view(account, vehicles, billing));
    }

    if (action === 'remove_vehicle') {
      const vehicles = await loadVehicles(base44, account.id);
      const car = vehicles.find((v) => v.id === body.vehicle_id);
      if (!car) return Response.json({ error: 'Car not found.' }, { status: 404 });
      await base44.asServiceRole.entities.FleetVehicle.delete(car.id);
      const remaining = await loadVehicles(base44, account.id);
      const billing = await syncQuantity(base44, stripe, account, remaining);
      return Response.json(view(account, remaining, billing));
    }

    if (action === 'set_enrolled') {
      const ids = Array.isArray(body.vehicle_ids) ? body.vehicle_ids : [];
      const enrolled = body.enrolled !== false;
      const vehicles = await loadVehicles(base44, account.id);
      const mine = vehicles.filter((v) => ids.includes(v.id));
      if (mine.length) {
        await base44.asServiceRole.entities.FleetVehicle.bulkUpdate(
          mine.map((v) => ({ id: v.id, is_enrolled: enrolled })),
        );
      }
      const refreshed = await loadVehicles(base44, account.id);
      const billing = await syncQuantity(base44, stripe, account, refreshed);
      return Response.json(view(account, refreshed, billing));
    }

    if (action === 'billing') {
      const vehicles = await loadVehicles(base44, account.id);
      if (account.stripe_subscription_id) {
        const billing = await syncQuantity(base44, stripe, account, vehicles);
        return Response.json(view(account, vehicles, billing));
      }
      const checkout = await startCheckout(req, stripe, account, vehicles);
      if (checkout.error) return Response.json({ error: checkout.error }, { status: 400 });
      return Response.json({ url: checkout.url, ...view(account, vehicles) });
    }

    if (action === 'book') {
      const vehicles = await loadVehicles(base44, account.id);
      const result = await book(base44, account, vehicles, body);
      if (result.error) return Response.json({ error: result.error }, { status: 400 });
      return Response.json(result);
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    console.error('fleetPortal error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});