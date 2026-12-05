// "Go outside now": a countdown to the next good pass and an optional
// notification a few minutes before. Honest limitation: there is no server,
// so a notification can only fire while this page is open in a browser tab
// (on iPhone, only if the site is added to the Home Screen). We say so in the UI.

const KEY = 'overhead.alert.v1';
let timer = null;

export function alertSettings() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { enabled: false, minutesBefore: 5 }; } catch { return { enabled: false, minutesBefore: 5 }; }
}
export function saveAlertSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export async function requestPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.requestPermission();
}

/** Schedule one notification for a pass; replaces any previous schedule. */
export function schedule(pass, satName, minutesBefore, onFire) {
  cancel();
  if (!pass || !pass.visible) return null;
  const fireAt = pass.visible.start.time.getTime() - minutesBefore * 60000;
  const delay = fireAt - Date.now();
  if (delay <= 0) return null;
  timer = setTimeout(() => {
    const title = `${satName} pass in ${minutesBefore} minutes`;
    const body = `Look ${pass.visible.start.compass}, rising to ${Math.round(pass.visible.peak.elDeg)}° in the ${pass.visible.peak.compass}. Go outside now.`;
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, { body, tag: 'overhead-pass', silent: false }); } catch { /* some browsers need a service worker */ }
    }
    if (onFire) onFire(title, body);
  }, Math.min(delay, 2 ** 31 - 1));
  return new Date(fireAt);
}

export function cancel() {
  if (timer) clearTimeout(timer);
  timer = null;
}
