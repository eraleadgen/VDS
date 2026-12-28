// Fleet partner billing — keeps a FleetAccount in step with its Stripe subscription.
//
// A fleet (e.g. Crème de la Crème Exotics) pays one subscription whose line-item quantity is the
// number of cars enrolled in VDS Gold. The portal stamps the account when the client returns from
// checkout, but this handler is what keeps it current when the browser never comes back, and when
// a payment fails or the subscription is cancelled inside Stripe.

const FLEET_PRICE_ID = 'price_1UpzmD2MUlDjgwKfkr9crOqH';

function mapStatus(status) {
  if (status === 'active' || status === 'trialing') return 'active';
  if (status === 'past_due') return 'past_due';
  if (status === 'canceled' || status === 'unpaid' || status === 'incomplete_expired') return 'canceled';
  return 'none';
}

// A fleet subscription carries fleet_account_id in its metadata (stamped at checkout); the
// account's own stripe_subscription_id is the fallback for older subscriptions.
async function fleetFor(base44, subscription) {
  const fromMeta = subscription?.metadata?.fleet_account_id;
  if (fromMeta) {
    const account = await base44.asServiceRole.entities.FleetAccount.get(fromMeta).catch(() => null);
    if (account) return account;
  }
  if (!subscription?.id) return null;
  const rows = await base44.asServiceRole.entities.FleetAccount
    .filter({ stripe_subscription_id: subscription.id })
    .catch(() => []);
  return (rows || [])[0] || null;
}

// Returns true when the event belonged to a fleet subscription, so the caller stops there.
export async function handleFleetStripeEvent(base44, stripe, event, appId) {
  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      if (!session.metadata?.fleet_account_id) return false;
      // Base44's own self-test charge is not a customer order.
      if (session.metadata?.base44_test_checkout === 'true') return true;
      if (session.metadata?.base44_app_id !== appId) return true;

      const subId = session.subscription;
      if (!subId) {
        console.error('Fleet checkout completed without a subscription:', session.id);
        return true;
      }
      const sub = await stripe.subscriptions.retrieve(subId).catch(() => null);
      const patch = {
        stripe_subscription_id: subId,
        subscription_status: mapStatus(sub?.status || 'active'),
      };
      if (session.customer) patch.stripe_customer_id = session.customer;
      await base44.asServiceRole.entities.FleetAccount.update(session.metadata.fleet_account_id, patch);
      console.log(`Fleet ${session.metadata.fleet_account_id} linked to subscription ${subId} (${patch.subscription_status})`);
      return true;
    }

    if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object;
      const fleet = await fleetFor(base44, subscription);
      if (!fleet) return false; // a member's Gold subscription — the normal sync handles it
      const status = event.type === 'customer.subscription.deleted'
        ? 'canceled'
        : mapStatus(subscription.status);
      await base44.asServiceRole.entities.FleetAccount.update(fleet.id, {
        stripe_subscription_id: subscription.id,
        subscription_status: status,
      });
      console.log(`Fleet ${fleet.id} subscription ${subscription.id} → ${status}`);
      return true;
    }

    return false;
  } catch (e) {
    // Never fail the webhook over a fleet sync — the portal re-syncs on its next open.
    console.error('Fleet webhook handler failed:', e.message);
    return false;
  }
}

export { FLEET_PRICE_ID };