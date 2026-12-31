export const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://maveshi-sehat-api.onrender.com';

export const resolveImageUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    const clean = url.replace(/^http:(?=\/\/maveshi-sehat-api\.onrender\.com)/, 'https:');
    if (clean.includes('10.0.2.2:5000') || clean.includes('localhost:5000') || clean.includes('127.0.0.1:5000')) {
      const part = clean.split('/uploads/')[1];
      return part ? `${API_BASE_URL}/uploads/${part}` : clean;
    }
    return clean;
  }
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};

const TOKEN_KEY = 'adminToken';

export const saveToken = (token) => sessionStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => sessionStorage.removeItem(TOKEN_KEY);
export const hasToken = () => !!sessionStorage.getItem(TOKEN_KEY);

/** fetch() for the backend: adds the login token, and signals App to log out if it is rejected. */
export const apiFetch = async (url, options = {}) => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, ...(token && { Authorization: `Bearer ${token}` }) }
  });
  if (response.status === 401 && token === sessionStorage.getItem(TOKEN_KEY)) {
    window.dispatchEvent(new Event('session-expired'));
  }
  return response;
};

export default API_BASE_URL;
