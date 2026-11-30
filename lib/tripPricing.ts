export const GST_EXEMPT_ADDITIONAL_SERVICE_IDS: ReadonlySet<string> = new Set([
  'toll',
  'parking',
  'luggage',
  'ac',
  'night',
  'local-daynight',
]);

type AdditionalServiceCharge = {
  id?: string;
  price?: number;
};

const getGstExemptAdditionalServicesTotal = (additionalServices: AdditionalServiceCharge[]) =>
  additionalServices
    .filter((service) => GST_EXEMPT_ADDITIONAL_SERVICE_IDS.has(service.id ?? ''))
    .reduce((sum, service) => sum + (Number(service.price) || 0), 0);

export const getTripDiscountableAmount = (
  subtotal: number,
  waitingCost: number,
  additionalServices: AdditionalServiceCharge[],
) => Math.max(
  0,
  subtotal - waitingCost - getGstExemptAdditionalServicesTotal(additionalServices),
);

export const getTripDiscountAmount = (
  subtotal: number,
  waitingCost: number,
  additionalServices: AdditionalServiceCharge[],
  discountPct: number,
) => Math.round(
  getTripDiscountableAmount(subtotal, waitingCost, additionalServices) * discountPct / 100,
);

export const getTripGstTaxableAmount = (
  subtotal: number,
  discount: number,
  additionalServices: AdditionalServiceCharge[],
) => Math.max(
  0,
  subtotal - discount - getGstExemptAdditionalServicesTotal(additionalServices),
);

export const getTripAmountDue = (grossTotal: number, clientPaidToDriver: number) =>
  Math.max(0, grossTotal - clientPaidToDriver);
