import { getMembershipDisplay, mapBackendMember } from './membership';

test('displays the lifetime Club membership without an expiry date', () => {
  const member = mapBackendMember({
    id: 'member-1',
    membership_type: 'club',
    joined_at: '2026-01-01T00:00:00Z',
  });

  expect(getMembershipDisplay(member)).toEqual({
    title: 'NALAYAK CLUB',
    sub: 'LIFETIME MEMBERSHIP',
  });
});

test('displays an expiry date when a membership has one', () => {
  const member = {
    membershipType: 'club',
    membershipStatus: 'active',
    clubExpiresAt: '2027-01-01T00:00:00Z',
  };

  expect(getMembershipDisplay(member).sub).toContain('ACTIVE UNTIL');
});

test('maps the verified founding number from the member record', () => {
  const member = mapBackendMember({
    id: 'member-7',
    membership_type: 'club',
    is_founding_member: true,
    founding_number: 7,
    joined_at: '2026-01-01T00:00:00Z',
  });

  expect(member.isFoundingMember).toBe(true);
  expect(member.foundingNumber).toBe(7);
});
