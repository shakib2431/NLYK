let cashfreeSdkPromise;

export async function fingerprintCheckout(payload) {
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
}

export function createCheckoutAttempt() {
  const uuidBytes = new Uint8Array(16);
  const tokenBytes = new Uint8Array(32);
  window.crypto.getRandomValues(uuidBytes);
  window.crypto.getRandomValues(tokenBytes);
  uuidBytes[6] = (uuidBytes[6] & 0x0f) | 0x40;
  uuidBytes[8] = (uuidBytes[8] & 0x3f) | 0x80;

  const hex = (bytes) =>
    Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const uuid = hex(uuidBytes);

  return {
    id: `${uuid.slice(0, 8)}-${uuid.slice(8, 12)}-${uuid.slice(12, 16)}-${uuid.slice(16, 20)}-${uuid.slice(20)}`,
    trackingToken: hex(tokenBytes),
  };
}

export function loadCashfreeSdk() {
  if (window.Cashfree) return Promise.resolve();
  if (cashfreeSdkPromise) return cashfreeSdkPromise;

  cashfreeSdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.dataset.cashfreeSdk = 'true';
    script.onload = () => {
      if (window.Cashfree) {
        resolve();
      } else {
        cashfreeSdkPromise = null;
        script.remove();
        reject(new Error('Cashfree SDK loaded without its checkout API.'));
      }
    };
    script.onerror = () => {
      cashfreeSdkPromise = null;
      script.remove();
      reject(new Error('Cashfree SDK failed to load.'));
    };
    document.head.appendChild(script);
  });

  return cashfreeSdkPromise;
}
