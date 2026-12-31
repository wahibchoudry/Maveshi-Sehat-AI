import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { createSocket } from '../utils/apiClient';
import { getProfile } from '../utils/profileStore';
import { consultationRequest } from '../utils/consultations';

/** The signed-in user's consultations as a farmer or vet. Reloads when the screen opens and when something changes. */
export default function useConsultations(role) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { userId } = getProfile();
    try {
      if (!userId) return;
      const data = await consultationRequest(`/api/consultations/${role}/${userId}`);
      setItems(data.consultations || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [role]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => {
    const socket = createSocket();
    const reload = () => { void load(); };
    ['new_consultation', 'consultation_updated', 'new_notification'].forEach((event) => socket.on(event, reload));
    return () => socket.disconnect();
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    void load();
  }, [load]);

  return { items, loading, refreshing, error, refresh, reload: load };
}
