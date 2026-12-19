import { validateCheckoutDetails } from './checkoutValidation';

const validDetails = {
  name: 'Aarav Sharma',
  email: 'aarav@example.com',
  phone: '+91 98765 43210',
  address: '12 Park Street, Apt 4',
  city: 'Kolkata',
  state: 'West Bengal',
  pincode: '700039',
};

describe('validateCheckoutDetails', () => {
  it('accepts valid Indian delivery details', () => {
    expect(validateCheckoutDetails(validDetails)).toEqual({});
  });

  it('returns field-specific errors for invalid delivery details', () => {
    expect(validateCheckoutDetails({
      ...validDetails,
      email: 'not-an-email',
      phone: '12345',
      address: 'Flat',
      city: '',
      pincode: '01234a',
    })).toEqual({
      email: 'Enter a valid email address.',
      phone: 'Enter a valid 10-digit Indian mobile number.',
      address: 'Enter a street address between 8 and 250 characters.',
      city: 'Enter a city between 2 and 80 characters.',
      pincode: 'Enter a valid 6-digit Indian PIN code.',
    });
  });
});
