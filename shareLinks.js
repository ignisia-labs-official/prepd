// shareLinks.js
// Referral links and the short share lines that carry them. Pure functions only:
// no tracking, no counters, no storage.
export const SITE = 'https://go-prepd.vercel.app/';
const cleanName = name => String(name || '').trim().replace(/^@+/, '').slice(0, 40);
// Personal referral link for a signed-in user. No username -> no referral link.
export function referralLink(username) {
  const name = cleanName(username);
  return name ? `${SITE}?ref=${encodeURIComponent(name)}` : '';
}
// The link to show: personal referral link when there is one, the site link otherwise (guest).
export function shareLink(username) { return referralLink(username) || SITE; }
// The one line that goes with a shared year review (share sheet text and card caption).
export function reviewShareLine(tr, username) {
  return tr('My year in Prepd, free at {link}', { link: shareLink(username) });
}
// Prepd Families join invite: the join link, then the same referral line and "made with Prepd, free".
export function familyInviteText(tr, joinUrl, username) {
  const join = String(joinUrl || '').trim() || SITE;
  return tr('Join my family on Prepd, free at {link}', { link: join }) + '\n' + reviewShareLine(tr, username) + ' · ' + tr('made with Prepd, free');
}
