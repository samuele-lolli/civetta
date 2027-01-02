// Saved stories. Everybody has an encrypted file of their own in a separate repository, the same wherever they enter
// with their code, even after the code changed. For each story the most recent gesture wins, be it saving or removing.
import {
  decrypt,
  encrypt,
  fromBase64,
  importKey,
  pack,
  toBase64,
  toBase64Url,
  toBytes,
  toText,
  unpack,
} from './crypto.js';
import { el } from './dom.js';
import { session } from './session.js';
import { readLocal, removeLocal, writeLocal } from './storage.js';

/** Where this browser keeps the marks of whoever is inside. */
let storageKey = '';
/** Removals are remembered this long, so that a device left in a drawer does not bring stories back. */
const REMEMBER_REMOVALS = 180 * 864e5;

/** id → [time of the last gesture, saved copy or null when removed] */
let marks = {};

export const savedCopy = id => marks[id]?.[1] || null;
export const isSaved = id => !!savedCopy(id);
/** [id, copy] of every saved story, the last saved first: the same order on every device. */
export const savedStories = () =>
  Object.entries(marks)
    .filter(([, [, copy]]) => copy)
    .sort(([idA, [timeA]], [idB, [timeB]]) => timeB - timeA || idA.localeCompare(idB))
    .map(([id, [, copy]]) => [id, copy]);

let timer = 0;
const mark = (id, copy) => {
  marks = merge(marks, readLocal(storageKey, {})); // another tab may have saved something
  // always after the previous gesture, even if that came from a device whose clock runs ahead
  marks[id] = [Math.max(Date.now(), (marks[id]?.[0] || 0) + 1), copy];
  writeLocal(storageKey, marks);
  // a little later, so that three taps in a row make a single trip
  clearTimeout(timer);
  timer = setTimeout(syncSaved, 1200);
};
export const save = (id, copy) => mark(id, copy);
export const unsave = id => mark(id, null);

const isAddress = value => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};
const isDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** Takes back the stories of a spare copy. Returns how many were missing. */
export const importSaved = copies => {
  const isText = value => typeof value === 'string';
  const missing = Object.entries(copies || {}).filter(
    ([id, copy]) =>
      /^\d{4}-\d{2}-\d{2}-[\w-]{1,20}$/.test(id) &&
      isText(copy?.title) &&
      isDay(copy.date) &&
      isAddress(copy.url) &&
      isText(copy.text) &&
      !isSaved(id),
  );
  for (const [id, { title, date, text, url, source, type }] of missing)
    mark(id, { title, date, text, url, source, type });
  return missing.length;
};

// ---- sync
const merge = (here, there) => {
  const merged = { ...here };
  for (const [id, other] of Object.entries(there)) {
    const own = merged[id];
    const newer = !own || other[0] > own[0] || (other[0] === own[0] && other[1] && !own[1]);
    if (newer) merged[id] = other;
  }
  const oldest = Date.now() - REMEMBER_REMOVALS;
  return Object.fromEntries(Object.entries(merged).filter(([, [time, copy]]) => copy || time >= oldest));
};
/** Two people may enter from the same browser: each finds only their own stories. */
export const openSaved = person => {
  const key = `civetta-saved:${person}`;
  if (key === storageKey) return;
  storageKey = key;
  marks = readLocal(key, {});
};

const fingerprint = all =>
  Object.entries(all)
    .map(([id, [time, copy]]) => `${id}:${time}:${!!copy}`)
    .sort()
    .join();

const callGitHub = (method, body, path = `contents/${session.saved.file}.bin`) =>
  fetch(`https://api.github.com/repos/${session.saved.repo}/${path}`, {
    method,
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20_000),
    headers: { authorization: `Bearer ${session.saved.token}`, accept: 'application/vnd.github+json' },
    body: body && JSON.stringify(body),
  });

/**
 * The encrypted bytes are kept as plain letters and digits: GitHub at times takes raw bytes for text in another alphabet,
 * and hands them out converted, that is ruined.
 */
const toFile = sealed => toBase64(toBytes(toBase64Url(sealed)));
const fromFile = content => fromBase64(toText(fromBase64(content.replace(/\s/g, ''))));

/** Of files larger than a megabyte GitHub sends no content: it must be asked apart. That is thousands of stories. */
const contentOf = async ({ sha, size, content }) => {
  if (content || !size) return content;
  const answer = await callGitHub('GET', undefined, `git/blobs/${sha}`);
  if (!answer.ok) throw new Error(`content: answer ${answer.status}`);
  return (await answer.json()).content;
};
/** A damaged file counts as empty: each device then puts its own stories back. The old versions stay in the history. */
const readFile = async (found, key, name) => {
  const content = await contentOf(found);
  try {
    return await unpack(await decrypt(key, fromFile(content), name));
  } catch {
    console.warn('saved stories: the online file was damaged, writing it again');
    return {};
  }
};

const MAX_ROUNDS = 5;
const exchange = async onChange => {
  const { file } = session.saved;
  const name = `saved:${file}`;
  const key = await importKey(fromBase64(session.saved.key), ['encrypt', 'decrypt']);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const answer = await callGitHub('GET');
    if (!answer.ok && answer.status !== 404) throw answer;
    let there = {};
    let sha;
    if (answer.ok) {
      const found = await answer.json();
      sha = found.sha;
      there = await readFile(found, key, name);
    }
    if (session?.saved?.file !== file) return; // signed out in the meantime
    const merged = merge(merge(marks, readLocal(storageKey, {})), there); // another tab may have written meanwhile
    if (fingerprint(marks) !== fingerprint(merged)) {
      marks = merged;
      writeLocal(storageKey, marks);
      onChange();
    }
    if (fingerprint(there) === fingerprint(merged)) return;

    const content = toFile(await encrypt(key, await pack(merged), name));
    const written = await callGitHub('PUT', { message: 'Update', content, ...(sha && { sha }) });
    if (written.ok) return;
    if (written.status !== 409 && written.status !== 422) throw written;
    // another device wrote just now: read again and merge again
    await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 900));
  }
  throw new Error('busy');
};

/** '' while syncing, then 'ok', 'token' (the key must be renewed) or 'network'. */
export let syncState = '';
let running = null;
let again = false;
const listeners = new Set();
/** Called whenever changes arrive from another device or another tab. */
export const onSavedChange = listener => listeners.add(listener);

addEventListener('storage', event => {
  if (event.key !== storageKey || !event.newValue) return;
  marks = merge(marks, readLocal(storageKey, {}));
  listeners.forEach(listener => listener());
});

/** With a new publication the key may have been renewed: the old verdict no longer counts. */
export const forgetSyncProblem = () => (syncState = '');

export const syncSaved = () => {
  if (!session?.saved) return undefined;
  if (running) {
    again = true;
    return running;
  }
  running = exchange(() => listeners.forEach(listener => listener()))
    .then(() => (syncState = 'ok'))
    .catch(error => {
      const refused = [401, 403, 404].includes(error?.status) && error.headers.get('x-ratelimit-remaining') !== '0';
      syncState = refused ? 'token' : 'network';
      console.warn('saved stories not synced', error?.status || error?.message);
    })
    .finally(() => {
      running = null;
      document.querySelectorAll('.sync').forEach(line => line.replaceWith(syncLine()));
      if (again) {
        again = false;
        syncSaved();
      }
    });
  return running;
};
/**
 * Before signing out: sends the last changes, then clears this browser. Whatever could not be sent stays here, for the
 * next time the same person enters. Returns whether everything was sent.
 */
export const closeSaved = async () => {
  clearTimeout(timer);
  while (running) await running;
  await syncSaved();
  // a removal that did not leave counts as much as a story: it would come back from the other devices
  const pending = Object.keys(marks).length;
  const allSynced = !pending || (!!session?.saved && syncState === 'ok');
  if (allSynced) removeLocal(storageKey);
  storageKey = '';
  marks = {};
  return allSynced;
};
addEventListener('online', syncSaved);
document.addEventListener('visibilitychange', () => {
  clearTimeout(timer);
  syncSaved();
});

const SYNC_TEXT = {
  '': 'Allineo i tuoi dispositivi…',
  ok: 'Le ritrovi uguali su tutti i tuoi dispositivi.',
  network: 'Non riesco ad allineare i dispositivi adesso. Riprovo da sola: qui non hai perso niente.',
};
const renewKey = () =>
  `Non riesco ad allineare i dispositivi: ${session.adminKey ? 'la chiave delle salvate va rifatta da Gestione' : 'avvisa chi ti ha invitato'}. Qui non hai perso niente.`;
/** One line that says whether the saved stories are the same everywhere. */
export const syncLine = () => {
  if (session.saved) return el('p', { class: 'note sync' }, SYNC_TEXT[syncState] || renewKey());
  const turnOn = session.adminKey && el('a', { href: '#/gestione' }, 'Accendi l’allineamento');
  return el('p', { class: 'note sync' }, 'Per ora le salvate restano su questo dispositivo. ', turnOn);
};
