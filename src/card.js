// The server never sees a card's words, names or location: they travel after the # in its link.
// All it knows is the occasion and a fingerprint (for the payment). Link previews just say "For you", with the star:
// the name stays in the private part of the link. `item` is what the buyer's Stripe receipt says.

export const OCCASIONS = {
  christmas: { greeting: 'For you', preview: 'For you ✨', item: 'Christmas keepsake' },
  anniversary: { greeting: 'For you', preview: 'For you ✨', item: 'Anniversary keepsake' },
  birthday: { greeting: 'For you', preview: 'For you ✨', item: 'Birthday keepsake' },
  diwali: { greeting: 'For you', preview: 'For you ✨', item: 'Diwali keepsake' },
  eid: { greeting: 'For you', preview: 'For you ✨', item: 'Eid keepsake' },
  gift: { greeting: 'For you', preview: 'For you ✨', item: 'Gift keepsake' },
  hanukkah: { greeting: 'For you', preview: 'For you ✨', item: 'Hanukkah keepsake' },
  miss: { greeting: 'For you', preview: 'For you ✨', item: 'I miss you keepsake' },
  baby: { greeting: 'For you', preview: 'For you ✨', item: 'New baby keepsake' },
  wedding: { greeting: 'For you', preview: 'For you ✨', item: 'Wedding keepsake' },
  morning: { greeting: 'For you', preview: 'For you ✨', item: 'Good morning keepsake' },
  night: { greeting: 'For you', preview: 'For you ✨', item: 'Good night keepsake' },
  mothers: { greeting: 'For you', preview: 'For you ✨', item: 'Mother\'s Day keepsake' },
  fathers: { greeting: 'For you', preview: 'For you ✨', item: 'Father\'s Day keepsake' },
  congrats: { greeting: 'For you', preview: 'For you ✨', item: 'Congratulations keepsake' },
  sorry: { greeting: 'For you', preview: 'For you ✨', item: 'Sorry keepsake' },
  thanks: { greeting: 'For you', preview: 'For you ✨', item: 'Thank you keepsake' },
  other: { greeting: 'For you', preview: 'For you ✨', item: 'Keepsake' },
  invite: { greeting: 'You are invited', preview: 'You are invited ✨', item: 'Invitation' }
};

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

export const isOccasion = occ => typeof occ === 'string' && Object.prototype.hasOwnProperty.call(OCCASIONS, occ);
export const isFingerprint = fp => typeof fp === 'string' && /^[0-9a-f]{64}$/.test(fp);
