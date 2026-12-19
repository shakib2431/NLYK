export function validateCheckoutDetails({
  name = '',
  email = '',
  phone = '',
  address = '',
  city = '',
  state = '',
  pincode = '',
}) {
  const errors = {};
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const trimmedPhone = phone.trim();
  const trimmedAddress = address.trim();
  const trimmedCity = city.trim();
  const trimmedState = state.trim();
  const trimmedPincode = pincode.trim();

  if (trimmedName.length < 2 || trimmedName.length > 100) {
    errors.name = 'Enter a name between 2 and 100 characters.';
  }

  if (
    trimmedEmail.length > 254
    || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)
  ) {
    errors.email = 'Enter a valid email address.';
  }

  const phoneDigits = trimmedPhone.replace(/\D/g, '');
  const validPhoneFormat = /^[+0-9().\s-]+$/.test(trimmedPhone)
    && (trimmedPhone.match(/\+/g) || []).length <= 1
    && (!trimmedPhone.includes('+') || trimmedPhone.startsWith('+'));
  const nationalPhone = trimmedPhone.startsWith('+')
    ? phoneDigits.slice(2)
    : phoneDigits.length === 12 && phoneDigits.startsWith('91')
      ? phoneDigits.slice(2)
      : phoneDigits;
  const validPhoneLength = trimmedPhone.startsWith('+')
    ? phoneDigits.length === 12 && phoneDigits.startsWith('91')
    : phoneDigits.length === 10
      || (phoneDigits.length === 12 && phoneDigits.startsWith('91'));
  if (
    !validPhoneFormat
    || !validPhoneLength
    || !/^[6-9]\d{9}$/.test(nationalPhone)
  ) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }

  if (trimmedAddress.length < 8 || trimmedAddress.length > 250) {
    errors.address = 'Enter a street address between 8 and 250 characters.';
  }

  if (trimmedCity.length < 2 || trimmedCity.length > 80) {
    errors.city = 'Enter a city between 2 and 80 characters.';
  }

  if (trimmedState.length < 2 || trimmedState.length > 80) {
    errors.state = 'Choose or enter a state or union territory.';
  }

  if (!/^[1-9]\d{5}$/.test(trimmedPincode)) {
    errors.pincode = 'Enter a valid 6-digit Indian PIN code.';
  }

  return errors;
}
