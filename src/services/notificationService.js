/**
 * Browser Notifications API wrapper with graceful fallback (SRS Sec. 2.5 & FR-15).
 */
export function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission; // 'default' | 'granted' | 'denied'
}

export async function requestNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted') {
    return 'granted';
  }
  if (window.Notification.permission === 'denied') {
    return 'denied';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission || 'denied';
  }
}

export function sendTimerCompleteNotification(taskTitle, durationMinutes) {
  const permission = getNotificationPermission();
  if (permission !== 'granted') {
    return { sent: false, permission };
  }

  try {
    const title = 'Time Block Complete';
    const body = durationMinutes
      ? `"${taskTitle}" (${durationMinutes}m) has finished.`
      : `"${taskTitle}" focus session is complete.`;

    const notification = new window.Notification(title, {
      body,
      tag: 'cadence-focus-complete',
      requireInteraction: false,
    });

    notification.onclick = () => {
      try {
        window.focus();
        notification.close();
      } catch {
        // Ignore focus errors in restricted contexts
      }
    };

    return { sent: true, permission };
  } catch {
    return { sent: false, permission };
  }
}
