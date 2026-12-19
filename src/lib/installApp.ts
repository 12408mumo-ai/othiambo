interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}
let deferredPrompt: InstallPromptEvent | null = null;
const eventName = 'rafna-install-availability';

// Register as soon as the application module loads so the browser's one-shot
// install event is not missed before the administrator opens Settings.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    window.dispatchEvent(new Event(eventName));
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.dispatchEvent(new Event(eventName));
  });
}
export function canPromptInstall() { return deferredPrompt !== null; }
export function subscribeInstallAvailability(listener: () => void) {
  window.addEventListener(eventName, listener);
  return () => window.removeEventListener(eventName, listener);
}
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt;
  if (!event) return 'unavailable';
  deferredPrompt = null;
  window.dispatchEvent(new Event(eventName));
  await event.prompt();
  return (await event.userChoice).outcome;
}
