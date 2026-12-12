const consentStorageKey = 'nalayak_analytics_consent';
const analyticsId = process.env.REACT_APP_GA4_ID;

function hasConsent() {
  try {
    return window.localStorage.getItem(consentStorageKey) === 'granted';
  } catch {
    return false;
  }
}

function loadAnalytics() {
  if (!analyticsId || !hasConsent() || window.gtag) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', analyticsId, { send_page_view: false, anonymize_ip: true });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsId)}`;
  document.head.appendChild(script);
}

export function trackEvent(name, parameters = {}) {
  if (!hasConsent() || !analyticsId) return;
  loadAnalytics();
  window.gtag('event', name, parameters);
}

export function trackPageView(pathname = window.location.pathname) {
  const pagePath = pathname.startsWith('/track/') ? '/track/:orderId' : pathname;
  trackEvent('page_view', {
    page_location: `${window.location.origin}${pagePath}`,
    page_title: document.title,
  });
}

export function saveAnalyticsConsent(granted) {
  try {
    window.localStorage.setItem(consentStorageKey, granted ? 'granted' : 'denied');
  } catch (error) {
    console.error('Unable to save analytics consent:', error);
    return false;
  }
  if (granted) {
    loadAnalytics();
    trackPageView();
  }
  return true;
}

export function getAnalyticsConsent() {
  try {
    return window.localStorage.getItem(consentStorageKey);
  } catch {
    return null;
  }
}
