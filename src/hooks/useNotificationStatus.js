import { useCallback, useEffect, useState } from 'react';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '../services/notificationService';

export function useNotificationStatus() {
  const [permission, setPermission] = useState(getNotificationPermission);

  useEffect(() => {
    const syncPermission = () => {
      setPermission(getNotificationPermission());
    };
    window.addEventListener('focus', syncPermission);
    return () => window.removeEventListener('focus', syncPermission);
  }, []);

  const requestPermission = useCallback(async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    return result;
  }, []);

  return {
    permission,
    requestPermission,
    isGranted: permission === 'granted',
    isDenied: permission === 'denied',
    isUnsupported: permission === 'unsupported',
  };
}
