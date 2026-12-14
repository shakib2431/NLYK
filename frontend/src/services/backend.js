const configuredBackendUrl = process.env.REACT_APP_BACKEND_URL || '';

export function backendBaseUrl() {
  if (typeof window === 'undefined') return configuredBackendUrl;

  const hostname = window.location.hostname.toLowerCase();
  if (
    hostname === 'nalayak.store' ||
    hostname.endsWith('.nalayak.store') ||
    hostname.endsWith('.vercel.app')
  ) {
    return '';
  }

  return configuredBackendUrl;
}
