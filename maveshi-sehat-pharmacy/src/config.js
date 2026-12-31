export const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://maveshi-sehat-api.onrender.com';
const TOKEN_KEY = 'maveshi_pharmacy_token';

export const saveToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);
export const hasToken = () => !!localStorage.getItem(TOKEN_KEY);

/** fetch() for the backend: adds the login token, and signals App to log out if it is rejected. */
export const apiFetch = async (url, options = {}) => {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, ...(token && { Authorization: `Bearer ${token}` }) }
  });
  if (response.status === 401 && token === localStorage.getItem(TOKEN_KEY)) {
    window.dispatchEvent(new Event('session-expired'));
  }
  return response;
};

export default API_BASE_URL;

