const DEFAULT_PHARMACY_SETTINGS = {
  storeOpen: true,
  enforcePrescription: false,
  stockThreshold: 10,
  minOrderValue: 0,
  deliveryNote: '',
  notifNewOrder: true,
  notifLowStock: true,
  notifOutOfStock: true,
  notifEmail: false,
  logoUrl: ''
};

const cleaners = {
  stockThreshold: (value) => Math.min(1000, Math.max(1, Math.round(Number(value)) || DEFAULT_PHARMACY_SETTINGS.stockThreshold)),
  minOrderValue: (value) => Math.min(1000000, Math.max(0, Number(value) || 0)),
  deliveryNote: (value) => String(value || '').trim().slice(0, 500),
  logoUrl: (value) => (/^https?:\/\/[^\s"'<>]+\/uploads\/[\w.-]+$/.test(value) ? value : '')
};

/** The known settings found in `input`, with valid values. Everything else is dropped. */
const cleanPharmacySettings = (input) => {
  const settings = {};
  for (const key of Object.keys(DEFAULT_PHARMACY_SETTINGS)) {
    if (input?.[key] === undefined) continue;
    settings[key] = cleaners[key] ? cleaners[key](input[key]) : input[key] === true;
  }
  return settings;
};

/** A pharmacy's saved settings, with defaults for anything it never set. */
const readPharmacySettings = (saved) => ({ ...DEFAULT_PHARMACY_SETTINGS, ...(saved || {}) });

module.exports = { cleanPharmacySettings, readPharmacySettings };
