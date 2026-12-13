import { webcrypto } from 'crypto';
import { TextEncoder } from 'util';
import {
  createCheckoutAttempt,
  fingerprintCheckout,
} from './cashfree';

Object.defineProperty(window, 'crypto', { configurable: true, value: webcrypto });
window.TextEncoder = TextEncoder;

test('checkout attempts use UUID idempotency keys and high-entropy tracking tokens', () => {
  const attempt = createCheckoutAttempt();

  expect(attempt.id).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  );
  expect(attempt.trackingToken).toMatch(/^[0-9a-f]{64}$/i);
});

test('checkout fingerprint is stable for the same order payload', async () => {
  const payload = {
    items: [{ slug: 'test-product', qty: 1 }],
    shipping_pincode: '700016',
  };

  await expect(fingerprintCheckout(payload)).resolves.toBe(
    await fingerprintCheckout(payload)
  );
});
