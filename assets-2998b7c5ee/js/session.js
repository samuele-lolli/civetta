// Who is reading and what can be opened. Files are downloaded encrypted and opened in this browser.
import { cleanCode, decrypt, fromBase64, importKey, openGate, unpack } from './crypto.js';
import { loadAccess, saveAccess } from './storage.js';

/**
 * The open session, or null: { id, gate, person, name, saved, dayKey, adminKey, invitesKey, summary }.
 * "adminKey" and "invitesKey" are present only for the owner.
 */
export let session = null;
const cache = new Map();
/** When the reader last had, for sure, the newest publication. */
export let lastCheck = 0;

/** A connection that hangs must become an error: the reader can then try again. */
const patience = () => AbortSignal.timeout(30_000);

const fetchGate = async () => {
  const response = await fetch(`data/gate.json?${Date.now()}`, { cache: 'no-store', signal: patience() });
  if (!response.ok) throw new Error(`gate: answer ${response.status}`);
  return response.json();
};

/** Opens a file of this publication. An error with "outdated" means that a newer one has replaced it. */
export const openFile = async (name, key = session.dayKey, id = session.id) => {
  const path = `${id}/${name}`;
  if (cache.has(path)) return cache.get(path);
  const address = location.hash;
  const response = await fetch(`data/${path}.bin`, { signal: patience() });
  if (!response.ok)
    throw Object.assign(new Error(`${name}: answer ${response.status}`), { outdated: response.status === 404 });
  const content = await unpack(await decrypt(key, new Uint8Array(await response.arrayBuffer()), path));
  cache.set(path, content);
  // the reader has already moved to another page: this one must not appear over it
  if (id === session?.id && location.hash !== address) throw new Error('superseded');
  return content;
};

/** What a personal code would open today, or null. The session stays as it is. */
const passFor = async code => openGate(await fetchGate(), code);

/** Tries to enter with a personal code. Returns whether it is good today; "session" changes only if everything opens. */
export const enter = async code => {
  const gate = await fetchGate();
  const pass = await openGate(gate, code);
  if (!pass) {
    leave();
    return false;
  }
  if (session?.id === gate.id && session.person === pass.person) {
    lastCheck = Date.now();
    return true;
  }
  const dayKey = await importKey(fromBase64(pass.dayKey));
  const adminKey = pass.adminKey && (await importKey(fromBase64(pass.adminKey)));
  const summary = await openFile('summary', dayKey, gate.id);
  const { person, name, saved, invitesKey } = pass;
  session = { id: gate.id, gate, person, name, saved, dayKey, adminKey, invitesKey, summary };
  lastCheck = Date.now();
  return true;
};
export const leave = () => {
  session = null;
  cache.clear();
};

/** Every story of the archive, newest first. */
export const allStories = async () =>
  (await Promise.all(session.summary.months.map(month => openFile(`month-${month}`)))).flat();

// ---- waiting for a confirmation given on GitHub
const POLL_EVERY = 8000;
const MAX_POLLS = 120;
let polling = 0;
let pollsLeft = 0;
export const stopWaiting = () => clearInterval(polling);

/** Looks at the site now and then until "test" finds something in the gate, and hands it over. It rests after a quarter of an hour on screen. */
export const waitForGate = (test, onReady) => {
  stopWaiting();
  pollsLeft = MAX_POLLS;
  let busy = false;
  polling = setInterval(async () => {
    if (busy || document.hidden || pollsLeft <= 0) return;
    pollsLeft--;
    busy = true;
    try {
      const found = await test(await fetchGate());
      if (found) {
        stopWaiting();
        onReady(found);
      }
    } catch {
      /* next time */
    }
    busy = false;
  }, POLL_EVERY);
};
// coming back to the page starts the wait again
document.addEventListener('visibilitychange', () => (pollsLeft = MAX_POLLS));

/**
 * A personal link: "#/entra/" and the code. The code leaves the address as soon as it was tried, so that it does not
 * stay in sight or in the history. A good code of this browser is never lost for a bad link, nor without asking.
 * Returns whether the link works.
 */
export const useLink = async link => {
  const code = cleanCode(link);
  const own = loadAccess();
  const isAnotherCode = own?.admitted && own.code !== code;
  const isGood = !!code && !!(await passFor(code));
  const current = isGood && isAnotherCode && (await passFor(own.code));
  const keepsOwn =
    !!current &&
    !confirm(
      `Qui sei già dentro come ${current.adminKey ? 'proprietario' : current.name}. Se entri con questo link, il browser dimentica il codice di adesso: prima salvalo. Vuoi entrare con il link?`,
    );
  if (isGood && !keepsOwn) saveAccess({ code, admitted: true });
  history.replaceState(null, '', '#/');
  return isGood;
};
