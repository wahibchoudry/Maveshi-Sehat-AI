import { API_BASE_URL, apiFetch } from '../config';

/** The minimum stock level chosen in the store settings, as form text. Empty if it cannot be read. */
export const fetchDefaultMinStock = async () => {
  try {
    const res = await apiFetch(`${API_BASE_URL}/api/pharmacy/settings`);
    if (!res.ok) return '';
    const { settings } = await res.json();
    return String(settings.stockThreshold);
  } catch (err) {
    console.error('Failed to load the default minimum stock:', err);
    return '';
  }
};
