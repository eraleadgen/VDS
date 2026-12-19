// Shared quote calculation helpers (BusinessConfig-driven, server is source of truth on submit)

export function lookupTier(svc, classification, pricingGroup) {
  return (svc.tiers || []).find(t => t.tier === classification)
    || (svc.tiers || []).find(t => t.tier === pricingGroup)
    || (svc.tiers || [])[0];
}

export function classificationToPricingGroup(mapping, classification) {
  return mapping?.[classification] || 'sedan_coupe';
}

// Resolve the flat partner rate for a vehicle classification.
// A partner rate card may hold two rows for one classification (3-row SUV vs truck); an
// explicit tier key from the partner landing page picks between them, otherwise the first wins.
export function resolvePartnerRate(rates, classification, tierKey) {
  if (!classification) return null;
  // Only full-detail rows price a standard booking; the interior-only and exterior-only rows
  // on the same card belong to the partner page's other two services.
  const applicable = (rates || []).filter(
    r => r.is_active !== false
      && (r.service || 'full_detail') === 'full_detail'
      && (r.classifications || []).includes(classification)
  );
  if (!applicable.length) return null;
  return (tierKey && applicable.find(r => r.key === tierKey)) || applicable[0];
}

export function deriveClassification(vehicle) {
  if (vehicle?.vehicle_classification) return vehicle.vehicle_classification;
  if (vehicle?.vehicle_type === 'truck_suv' || vehicle?.pricing_group === 'truck_suv') return 'truck_3_row_suv';
  return 'sedan';
}

export function formatDuration(mins) {
  if (!mins || mins <= 0) return null;
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export const CLASSIFICATION_LABEL = {
  coupe: 'Coupe',
  sedan: 'Sedan',
  hatchback: 'Hatchback',
  mid_size_suv: 'Mid Size SUV',
  truck_3_row_suv: 'Truck / 3-Row SUV',
  other: 'Other',
};

export const CATEGORY_LABEL = {
  detail: 'Detailing Services',
  coating: 'Ceramic Coatings',
  correction: 'Paint Correction',
  addon: 'Add-On Services',
};

// Compute a live client-side quote (display only; server recomputes on submit)
export function computeQuote({ config, classification, condition, selected, addOns, consultations, paintProtection, partnerRate }) {
  const mapping = config?.classification_to_pricing_group || {};
  const pricingGroup = classification ? classificationToPricingGroup(mapping, classification) : null;
  const conditions = config?.pricing_rules?.condition_multipliers || [];
  const conditionEntry = conditions.find(c => c.key === condition);
  const conditionMultiplier = conditionEntry?.multiplier ?? 1;
  const conditionDurationAdd = conditionEntry?.duration_add_minutes ?? 0;
  const allServices = config?.services || [];

  let basePrice = 0;
  let baseMins = 0;
  const lineItems = [];

  // A partner rate is flat per vehicle class: it replaces the detail base price and the
  // condition multiplier is not applied, so the client pays exactly the rate they were shown.
  const partnerBase = partnerRate != null && partnerRate > 0 ? partnerRate : null;

  for (const key of selected) {
    const svc = allServices.find(s => s.key === key);
    if (!svc) continue;
    if (svc.requires_consultation) { lineItems.push({ key, label: svc.label, consultation: true }); continue; }
    const tier = lookupTier(svc, classification, pricingGroup);
    const price = (partnerBase != null && svc.category === 'detail') ? partnerBase : (tier?.price || 0);
    basePrice += price;
    baseMins += tier?.duration_minutes || 0;
    lineItems.push({ key, label: svc.label, price, duration: tier?.duration_minutes || 0 });
  }

  let addOnTotal = 0;
  let addOnMins = 0;
  for (const key of addOns) {
    const svc = allServices.find(s => s.key === key);
    if (!svc) continue;
    const tier = lookupTier(svc, classification, pricingGroup);
    addOnTotal += tier?.price || 0;
    addOnMins += tier?.duration_minutes || 0;
    lineItems.push({ key, label: svc.label, price: tier?.price || 0, duration: tier?.duration_minutes || 0, isAddOn: true });
  }

  for (const key of consultations) {
    const svc = allServices.find(s => s.key === key);
    if (!svc) continue;
    lineItems.push({ key, label: svc.label, consultation: true });
  }

  const effectiveMultiplier = partnerBase != null ? 1 : conditionMultiplier;
  const conditionedBase = Math.round(basePrice * effectiveMultiplier);
  const hasProtection = paintProtection && paintProtection !== 'none' && basePrice > 0;
  const paintProtectionDiscount = hasProtection ? Math.round(conditionedBase * 0.2) : 0;
  const total = conditionedBase + addOnTotal - paintProtectionDiscount;
  const totalMins = baseMins + addOnMins + (basePrice > 0 ? conditionDurationAdd : 0);
  const summary = lineItems.map(i => i.consultation ? `${i.label} — Consultation` : `${i.label} — $${i.price}`).join(' | ') + (hasProtection ? ` | Paint Protection (PPF or Ceramic Coating) (-20%)` : '');

  return { lineItems, basePrice, conditionedBase, addOnTotal, paintProtectionDiscount, total, totalMins, pricingGroup, conditionMultiplier: effectiveMultiplier, conditionEntry, summary };
}