import { useState } from 'react';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { API_BASE_URL } from '../config';
import { apiFetch } from '../utils/apiClient';

const NO_DETAILS = {
  pvmcNumber: '', cnic: '', specialization: '', experienceYears: '', licenseDocumentUrl: '', cnicDocumentUrl: ''
};
const PHOTO_OPTIONS = { mediaType: 'photo', maxWidth: 2000, maxHeight: 2000, quality: 0.8 };

/** What is missing or wrong in a vet's details, or null. */
const findProblem = ({ pvmcNumber, cnic, specialization, experienceYears, licenseDocumentUrl, cnicDocumentUrl }) => {
  if (!pvmcNumber.trim()) return 'Please enter your PVMC License Number';
  if (!/^pvmc-\d{4,}$/i.test(pvmcNumber.trim())) {
    return 'License number must start with PVMC- followed by at least 4 digits (e.g. PVMC-1234)';
  }
  if (!cnic.trim()) return 'Please enter your 13-digit National CNIC Number';
  if (cnic.replace(/\D/g, '').length !== 13) return 'CNIC must be exactly 13 digits (e.g. 35201-1234567-1)';
  if (specialization.trim().length < 2) return 'Please enter your Specialization (minimum 2 characters)';
  if (!/^\d{1,2}$/.test(experienceYears.trim()) || Number(experienceYears) > 65) {
    return 'Please enter a valid number of years of experience (0 - 65)';
  }
  if (!licenseDocumentUrl) return 'Please upload your official PVMC License Document';
  if (!cnicDocumentUrl) return 'Please upload your National CNIC Document';
  return null;
};

/** The details and documents a vet has to give, for registration and for a farmer's application. */
export default function useVetDetails(onError) {
  const [details, setDetails] = useState(NO_DETAILS);
  const [uploading, setUploading] = useState(null); // The document on its way to the server

  const change = (values) => setDetails((current) => ({ ...current, ...values }));

  const upload = async (document, asset) => {
    setUploading(document);
    try {
      const form = new FormData();
      form.append(document, { uri: asset.uri, name: asset.fileName || `${document}.jpg`, type: asset.type || 'image/jpeg' });
      const res = await apiFetch(`${API_BASE_URL}/upload`, {
        method: 'POST', body: form, headers: { 'Content-Type': 'multipart/form-data' }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      change({ [`${document}DocumentUrl`]: data.fileUrl });
    } catch (err) {
      onError(err.message);
    } finally {
      setUploading(null);
    }
  };

  /** `document` is "license" or "cnic", `source` "camera" or "gallery". */
  const addPhoto = async (document, source) => {
    onError('');
    const response = await (source === 'camera' ? launchCamera : launchImageLibrary)(PHOTO_OPTIONS);
    if (response.didCancel) return;
    if (response.errorCode || !response.assets?.[0]) {
      onError('Could not open the photo. Please try again.');
      return;
    }
    await upload(document, response.assets[0]);
  };

  return { details, change, uploading, addPhoto, findProblem: () => findProblem(details) };
}
