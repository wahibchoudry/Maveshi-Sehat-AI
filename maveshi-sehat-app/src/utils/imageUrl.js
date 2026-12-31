const BASE_URL = 'https://maveshi-sehat-api.onrender.com';

/** Turns a stored image path or URL into one the app can load. Release builds block http, so those are upgraded to https. */
export const resolveAppImageUrl = (url) => {
  const clean = url?.trim();
  if (!clean) return null;
  if (/^https?:\/\/(localhost|127\.0\.0\.1):5000\//.test(clean)) {
    return BASE_URL + clean.slice(clean.indexOf(':5000/') + 5);
  }
  if (clean.startsWith('http:')) return `https:${clean.slice(5)}`;
  if (/^(https|file|content|data):/.test(clean)) return clean;
  return `${BASE_URL}${clean.startsWith('/') ? '' : '/'}${clean}`;
};
