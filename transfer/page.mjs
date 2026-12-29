import { KEYS, MAX_LINK, BACKUP_KEY, apply, collect, fromLink, hasProgress, pack, summary, toLink, undo, unpack } from './save-transfer.mjs';

// Set OPEN to true only when the new address serves the arcade and the copy at OLD_COPY is live.
// Until then this page only saves and loads files. See docs/domain-move.md.
const OPEN = false;
const NEW_HOME = 'https://arcade.dacameragirlstudios.com/';
const OLD_COPY = 'https://dacameragirl.github.io/retroarcade-progress/';
const q = new URLSearchParams(location.search);
const testing = ['localhost', '127.0.0.1'].includes(location.hostname);
const target = (testing && q.get('to')) || (OPEN ? NEW_HOME : '');
const oldCopy = (testing && q.get('from')) || (OPEN ? OLD_COPY : '');
const atNewAddress = target ? location.origin === new URL(target).origin : location.origin === new URL(NEW_HOME).origin;

const $ = id => document.getElementById(id);
const say = (text, bad = false) => { $('message').textContent = text; $('message').className = bad ? 'bad' : ''; };
const show = (id, on = true) => { $(id).hidden = !on; };
const describe = s => {
  const parts = [];
  if (s.name) parts.push(`player ${s.name}`);
  for (const [n, one, many] of [[s.tickets, 'ticket', 'tickets'], [s.achievements, 'achievement', 'achievements'], [s.scores, 'high score', 'high scores'], [s.prizes, 'prize', 'prizes']])
    if (n) parts.push(`${n.toLocaleString('en-US')} ${n === 1 ? one : many}`);
  return parts.length ? parts.join(', ') : 'your settings and saved games';
};

function offer(saves) {
  const here = collect(localStorage), clash = hasProgress(here);
  say(`Ready to bring in: ${describe(summary(saves))}.` + (clash ? ` This browser already has progress here: ${describe(summary(here))}. Bringing yours in replaces it. A backup is kept and you can undo.` : ''));
  show('import'); show('keep', clash);
  $('import').textContent = clash ? 'Replace with the progress I am bringing' : 'Bring in my progress';
  $('import').onclick = () => {
    try { apply(localStorage, saves); } catch (e) { return say(e.message, true); }
    history.replaceState(null, '', location.pathname + location.search);
    say(`Done. Brought in ${describe(summary(saves))}.`);
    show('import', false); show('keep', false); show('play'); show('undo', !!localStorage.getItem(BACKUP_KEY)); show('save'); $('play').focus();
  };
  $('keep').onclick = () => { history.replaceState(null, '', location.pathname + location.search); show('import', false); show('keep', false); show('play'); say('Kept the progress that was already here.'); };
}
$('undo').onclick = () => { if (undo(localStorage)) say('Undone. The earlier progress is back.'); show('undo', false); };

$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 5_000_000) return say('That file is too large to be RetroArcade progress.', true);
  try { offer(unpack(await f.text())); } catch (err) { say(err.message, true); }
};
$('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([pack(collect(localStorage))], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'retroarcade-progress.json' });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

function start() {
  let mine;
  try { mine = collect(localStorage); } catch { return say('This browser blocks saved data for this site, so there is nothing to move.', true); }
  const any = Object.keys(mine).length > 0;
  show('save', any);
  const code = new URLSearchParams(location.hash.slice(1)).get('progress');
  if (code) {
    try { return offer(unpack(fromLink(code))); }
    catch (e) { return say(e instanceof DOMException || e instanceof TypeError ? 'This progress link is incomplete.' : e.message, true); }
  }
  if (atNewAddress && oldCopy) { show('find'); $('find').onclick = () => { location.href = oldCopy; }; }
  if (atNewAddress) return say(any ? 'Your progress is saved in this browser. You can keep a copy, or load one from a file.' : 'Nothing is saved here yet. Played at the old address? You can bring that progress here.');
  if (!any) return say('No saved progress was found in this browser.');
  say(`Found: ${describe(summary(mine))}. Nothing here will be deleted.`);
  if (!target) return;
  const link = toLink(pack(mine));
  if (link.length > MAX_LINK) return say('Your progress is too large for a link. Save a copy, then load it at the new address.');
  show('move');
  $('move').onclick = () => { location.href = new URL('transfer/', target).href + '#progress=' + link; };
}
start();
addEventListener('hashchange', () => location.reload());
document.documentElement.dataset.ready = String(KEYS.length);
