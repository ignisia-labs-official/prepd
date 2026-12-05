const O='[Ameek Singh]',E='[goprepd.official@gmail.com]',J='[Alberta, Canada]';
const L=k=>`<a href="#" data-lg="${k}" style="color:var(--acc)">${k==='cookies'?'Cookie Policy':k==='terms'?'Terms':'Privacy Policy'}</a>`;
export const LEGAL={date:'December 5, 2026',
privacy:{t:'Privacy Policy',h:`<h4>Who we are</h4><p>Prepd is a meal planning, pantry and grocery app run by ${O}. Contact: ${E}.</p>
<h4>What stays on your device</h4><p>Your meals, plans, pantry, grocery lists and settings are stored in your browser on your device. If you never create an account, none of it is sent to us. Receipt photos are read on your device and are not uploaded.</p>
<h4>What we collect if you create an account</h4><ul><li>Your username and password. Passwords are handled by our sign-in provider and we can’t read them. We don’t ask for an email address.</li><li>A backup of your app data (meals, pantry, grocery lists, habits and settings) so it syncs between your devices.</li><li>Passkey public keys and device names, if you add passkeys.</li><li>Your notification address and time zone, if you turn on reminders.</li><li>The last time you opened the app, used to space out reminders.</li></ul>
<h4>What happens when you use online features</h4><ul><li>Recipe search sends the meal name to our server, which reads public recipe sites. Some searches may pass through a public relay (allorigins.win).</li><li>Surprise me and ideas for expiring items contact TheMealDB.</li><li>Unit lookups send an ingredient name to the USDA FoodData Central through our server.</li><li>Code libraries load from the jsDelivr network, which sees your IP address.</li><li>We use Vercel Web Analytics for anonymous page-view counts. It sets no cookies.</li></ul>
<h4>Shared recipes and community data</h4><p>If “Share recipes without your name” is on, recipes you add (name, ingredients, steps, source link) are saved to a shared library other users can find. Your username isn’t shown to them. They are linked to your account internally so they can be removed if you delete it. Anonymous ingredient fixes and unit weights also help other users. You can turn sharing off in Settings.</p>
<h4>Who handles your data</h4><p>Supabase (accounts and database), Vercel (hosting, analytics, server functions), and your browser maker’s push service for reminders. We don’t sell your data, show ads, or use your data to train AI.</p>
<h4>Keeping and deleting data</h4><p>Account data is kept until you delete your account in Settings, which removes the account, its cloud backup and related account records. You can also delete your shared recipes at that step. Data on your device stays until you clear your browser data.</p>
<h4>Your rights</h4><p>Depending on where you live (including Canada, the EU and UK, and California) you may have the right to access, correct or delete your data, and to withdraw consent. Email ${E} and we’ll respond.</p>
<h4>Security</h4><p>Data is sent over HTTPS. No system is perfectly secure, so keep your password and passkeys safe.</p>
<h4>Children</h4><p>Prepd isn’t meant for children under 13.</p>
<h4>Cookies and storage</h4><p>See the ${L('cookies')}.</p>
<h4>Changes</h4><p>If we change this policy, we’ll update the date above and tell you in the app if the change is significant.</p>`},
terms:{t:'Terms',h:`<h4>Using Prepd</h4><p>By using Prepd or creating an account you agree to these terms and the ${L('privacy')}. You must be at least 13.</p>
<h4>Your account</h4><p>Keep your password and passkeys safe. Prepd doesn’t collect an email address, so a lost password can only be reset with a passkey you set up earlier.</p>
<h4>Your content</h4><p>Your meals, lists and notes belong to you. You give us permission to store, back up and display them to you. If sharing is on, you also let us show your recipes to other users. Don’t add content you have no right to share.</p>
<h4>Acceptable use</h4><p>Don’t misuse the service: no attacks, scraping, spam, or attempts to access other people’s data.</p>
<h4>Estimates, not advice</h4><p>Calories, nutrition, expiry dates, pack sizes and unit conversions are estimates. Check food for spoilage and allergens yourself. Prepd is not medical or dietary advice.</p>
<h4>Other websites</h4><p>Recipes come from third-party sites and link back to them. We don’t own or control that content.</p>
<h4>Availability</h4><p>Prepd is provided as is and may change or stop at any time. We try to keep your data safe, but keep your own copy of anything important.</p>
<h4>Liability</h4><p>To the extent the law allows, ${O} isn’t liable for indirect or consequential losses, or for losses from relying on estimates in the app.</p>
<h4>Ending</h4><p>You can delete your account at any time in Settings. We may suspend accounts that break these terms.</p>
<h4>Changes and law</h4><p>We may update these terms and will change the date above. These terms are governed by the laws of ${J}. Questions: ${E}.</p>`},
cookies:{t:'Cookie Policy',h:`<h4>Short version</h4><p>Prepd sets no advertising or tracking cookies. It only uses storage it needs to work, so there is no cookie banner.</p>
<h4>What we store in your browser</h4><ul><li><b>IndexedDB:</b> your meals, pantry, lists and settings.</li><li><b>Local storage:</b> your sign-in session, view choice, sync flags and onboarding status.</li><li><b>Cache:</b> app files, so Prepd opens fast and works offline.</li></ul>
<h4>Analytics</h4><p>Vercel Web Analytics counts page views without cookies or a personal profile.</p>
<h4>Control</h4><p>Clearing your site data in your browser removes all of this from your device. Data in your account backup stays until you delete the account. See the ${L('privacy')}.</p>`}};
