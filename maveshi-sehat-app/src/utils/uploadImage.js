import { API_BASE_URL } from '../config';
import { apiFetch } from './apiClient';

/** Uploads an image file from this phone and returns its address on the server. */
export const uploadImage = async (uri, type = 'image/jpeg') => {
  const formData = new FormData();
  formData.append('image', { uri, type, name: `photo.${type.split('/')[1] || 'jpg'}` });
  const response = await apiFetch(`${API_BASE_URL}/upload`, { method: 'POST', body: formData });
  const data = await response.json();
  if (!response.ok || !data.fileUrl) throw new Error(data.error || 'Upload failed');
  return data.fileUrl;
};
