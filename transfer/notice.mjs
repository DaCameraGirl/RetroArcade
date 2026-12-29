// On the entrance page at the new address only: offer to bring saves over when this browser has none here.
import { collect, hasProgress } from './save-transfer.mjs';
const testing = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('moved');
if (testing || location.origin === 'https://arcade.dacameragirlstudios.com') {
  let empty = true;
  try { empty = !hasProgress(collect(localStorage)); } catch {}
  document.getElementById('progress-notice').hidden = !empty;
}
