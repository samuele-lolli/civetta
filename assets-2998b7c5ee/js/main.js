// Civetta: downloads the encrypted files, opens them in this browser and shows them. No library.
import './guard.js';
import { app } from './dom.js';
import { today } from './format.js';
import { forgetPositions, notify, showError, showNotFound } from './layout.js';
import { PENDING } from './invites.js';
import { SEEN } from './progress.js';
import { closeSaved, forgetSyncProblem, openSaved, syncSaved } from './saved.js';
import { enter, lastCheck, leave, session, stopWaiting, useLink } from './session.js';
import { forgetAccess, loadAccess, removeLocal, saveAccess } from './storage.js';
import { accessPage } from './pages/access.js';
import { adminPage } from './pages/admin.js';
import { archivePage } from './pages/archive.js';
import { doorPage, offlinePage } from './pages/door.js';
import { editionPage } from './pages/edition.js';
import { guidePage } from './pages/guide.js';
import { storyPage } from './pages/story.js';

const isInside = () => !!app.querySelector('nav');
const showDoorPage = (message, isBad) => doorPage({ message, isBad, onAdmitted: start });

const signOut = async () => {
  stopWaiting();
  const allSynced = await closeSaved();
  forgetAccess();
  removeLocal('civetta-visit', SEEN, PENDING);
  leave();
  history.replaceState(null, '', location.pathname);
  showDoorPage(
    allSynced
      ? 'Sei fuori.'
      : 'Sei fuori. Le notizie salvate restano su questo browser: le ritrovi quando rientri con il tuo codice.',
    false,
  );
};

/** Italian addresses, because readers see them. */
const routes = {
  '': () => editionPage(session.summary.editions[0].date),
  edizione: date =>
    session.summary.editions.some(edition => edition.date === date) ? editionPage(date) : showNotFound(),
  storia: storyPage,
  archivio: tab => archivePage(tab === 'salvate'),
  'come-funziona': guidePage,
  dispositivi: () => accessPage(signOut),
  gestione: () => (session.adminKey ? adminPage(start) : showNotFound()),
};

let shownDay = '';
let isOffline = false;
const showRoute = async (retried = false) => {
  const address = location.hash;
  const [, path = '', argument = ''] = address.split('/');
  shownDay = today();
  const slow = setTimeout(() => document.body.classList.add('loading'), 300);
  try {
    await (Object.hasOwn(routes, path) ? routes[path](argument) : showNotFound());
  } catch (error) {
    if (location.hash !== address) return; // another page is already on its way
    // in the meantime a new edition replaced the files
    if (error.outdated && !retried) return start(true);
    console.error(error);
    showError();
  } finally {
    clearTimeout(slow);
    document.body.classList.remove('loading');
  }
};

const linkInAddress = () => location.hash.match(/^#\/entra\/(.*)/)?.[1];

/** Checks the access, then shows the page in the address. */
async function start(retried = false) {
  isOffline = false;
  try {
    const link = linkInAddress();
    const isNewHere = !loadAccess();
    const isBadLink = link !== undefined && !(await useLink(link));
    if (isBadLink && !loadAccess())
      return showDoorPage('Questo link non vale più, o non è completo. Chiedine uno nuovo a chi ti ha invitato.');
    const access = loadAccess();
    if (!access) return showDoorPage();
    const before = session?.id;
    const latest = session?.summary.editions[0].date;
    if (!(await enter(access.code)))
      return showDoorPage(
        access.admitted
          ? 'Il tuo codice non vale più. Se hai un link nuovo aprilo, oppure scrivi qui il codice nuovo.'
          : '',
      );
    openSaved(session.person);
    // the site has changed since this page was opened: the new edition needs the new scripts
    if (before && !import.meta.url.includes(`/${session.summary.assets}/`)) return location.reload();
    if (before === session.id && isInside() && shownDay === today() && link === undefined) return;
    stopWaiting();
    if (before !== session.id) forgetSyncProblem();
    if (latest !== session.summary.editions[0].date) forgetPositions('', '#/');
    if (!access.admitted) saveAccess({ code: access.code, admitted: true });
    await showRoute(true);
    if (isBadLink) notify('Quel link non vale più. Sei rimasto con il tuo.', 'shake');
    else if (link !== undefined && isNewHere)
      notify('Sei dentro! Per entrare da un altro telefono o computer, apri lì lo stesso link.', 'jump');
    syncSaved();
  } catch (error) {
    console.error(error);
    if (error.outdated && !retried) return setTimeout(start, 3000, true);
    if (isInside()) {
      if (linkInAddress() !== undefined)
        notify('Non riesco a provare il link adesso: riaprilo quando c’è rete.', 'shake');
      return;
    }
    isOffline = true;
    offlinePage(() => start());
  }
}

addEventListener('hashchange', () => (session && linkInAddress() === undefined ? showRoute() : start()));

// A page may stay open for days, on a phone in a pocket or on a computer: now and then it looks for the new edition.
// Failed attempts do not count, so the next occasion tries again.
const FRESH_FOR = 20 * 60_000;
const lookForNews = () => {
  const isTyping = document.activeElement?.matches('input');
  if (isOffline && !document.hidden) return start();
  if (!session || document.hidden || isTyping) return;
  if (Date.now() - lastCheck > FRESH_FOR || shownDay !== today()) start();
};
document.addEventListener('visibilitychange', lookForNews);
addEventListener('focus', lookForNews);
addEventListener('online', lookForNews);
setInterval(lookForNews, 5 * 60_000);

start();
