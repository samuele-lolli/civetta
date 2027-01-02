// The frame around every page, the owl that keeps company, and the short messages it "says".
import { app, el, icon, scrollBehavior, setTitle } from './dom.js';
import { NAME } from './format.js';
import { drawOwl } from './owl.js';
import { session } from './session.js';

// ---- owls
export const owlCanvas = (mood, mode = 'mini') => {
  const canvas = el('canvas', { class: 'owl', 'aria-hidden': 'true' });
  canvas.owl = drawOwl(canvas, mode);
  if (mood) canvas.owl.mood(mood);
  return canvas;
};

// The companion: when the big owl leaves the screen it perches at the bottom, peeks while the reader goes down,
// rises when they go back up, and speaks the messages.
const PERCH_FROM = 380;
const companionCanvas = owlCanvas('', 'companion');
export const companion = companionCanvas.owl;
const perch = el(
  'button',
  {
    class: 'perch',
    type: 'button',
    'aria-label': 'Torna in cima',
    onClick: () => {
      companion.play('jump');
      scrollTo({ top: 0, behavior: scrollBehavior() });
    },
  },
  companionCanvas,
);
document.body.append(perch);
export const hideCompanion = () => perch.classList.remove('up', 'peek');

let lastY = 0;
addEventListener(
  'scroll',
  () => {
    const goingDown = scrollY > lastY + 4;
    const goingUp = scrollY < lastY - 4;
    if (scrollY < PERCH_FROM) hideCompanion();
    else if (goingUp || goingDown) {
      perch.classList.toggle('up', goingUp);
      perch.classList.toggle('peek', goingDown);
    }
    if (goingUp || goingDown) lastY = scrollY;
  },
  { passive: true },
);

// always in the page: screen readers only announce what changes inside an element they already know
const toast = el('div', { class: 'toast cut', role: 'status' });
document.body.append(toast);
let toastTimer = 0;
export const removeToast = () => {
  // whoever is on its link still needs it
  if (toast.contains(document.activeElement)) return void (toastTimer = setTimeout(removeToast, 2000));
  toast.replaceChildren();
  perch.classList.remove('talking');
};
/** A short message from the owl, with a gesture. */
export const notify = (text, gesture, ...extra) => {
  toast.replaceChildren(el('span', {}, text, ' ', extra));
  perch.classList.add('talking');
  setTimeout(() => companion.play(gesture), 220);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(removeToast, 4200);
};

// ---- sharing: on a phone it opens WhatsApp and the others, on a computer it copies
export const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches;
export const shareButton = (text, label) => {
  const send = async () => {
    try {
      if (canShare) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
      if (!canShare) notify('Copiato. Ora incollalo in chat.', 'wink');
    } catch (error) {
      if (error.name === 'AbortError') return;
      button.replaceWith(el('textarea', { readonly: true, rows: 5, 'aria-label': 'Messaggio da copiare' }, text));
    }
  };
  const button = el('button', { type: 'button', class: 'primary', onClick: send }, label);
  return button;
};

// ---- scroll position: going back, one finds the point where one was
const positions = new Map();
let followedLink = false;
let shownHash = '';
history.scrollRestoration = 'manual';
/** The address of the page on screen (the browser may already have moved to the next one). */
export const currentHash = () => shownHash;
/** Was the page being prepared reached from a link, rather than with the browser's own buttons? */
export const cameFromLink = () => followedLink;
/** These pages have new content: they open from the top. */
export const forgetPositions = (...hashes) => hashes.forEach(hash => positions.delete(hash));
/** The next page is a return, not a new visit. */
export const goBack = () => {
  followedLink = false;
  history.back();
};

const rememberPosition = () => {
  if (shownHash === location.hash) positions.set(shownHash, scrollY);
};
addEventListener('scroll', rememberPosition, { passive: true });
addEventListener(
  'click',
  event => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;
    if (link.getAttribute('href') === (location.hash || '#/')) {
      event.preventDefault();
      scrollTo({ top: 0, behavior: scrollBehavior() });
    } else {
      followedLink = true;
      rememberPosition();
    }
  },
  true,
);

// ---- the frame
const navigation = section => {
  const entries = [
    ['', 'Oggi', 'today'],
    ['archivio', 'Archivio', 'archive'],
    session.adminKey ? ['gestione', 'Gestione', 'admin'] : ['come-funziona', 'Guida', 'guide'],
  ];
  return el(
    'nav',
    { 'aria-label': 'Pagine' },
    entries.map(([path, label, name]) =>
      el('a', { href: `#/${path}`, 'aria-current': name === section && 'page' }, icon(name), label),
    ),
  );
};

/** section: today, archive, admin, guide or access, to light up the menu. */
export const showFrame = (section, title, ...content) => {
  setTitle(title);
  const brand = el('a', { class: 'brand', href: '#/' }, el('img', { src: 'icons/icon.svg', alt: '' }), NAME);
  const footer = el(
    'div',
    {},
    el('span', {}, 'Testi scritti da un’AI e controllati sulle fonti. Per i dettagli apri l’originale.'),
    el('a', { href: '#/dispositivi' }, 'I tuoi dispositivi'),
    el('a', { href: '#/come-funziona' }, 'Guida'),
  );
  app.replaceChildren(
    el('header', { class: 'topbar' }, el('div', {}, brand, navigation(section))),
    el('main', {}, content),
    el('footer', {}, footer),
  );

  const isNewPage = shownHash !== location.hash;
  const position = followedLink ? 0 : positions.get(location.hash) || 0;
  if (isNewPage && followedLink) {
    // screen readers start from the title of the new page
    const heading = app.querySelector('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
  followedLink = false;
  shownHash = location.hash;
  scrollTo(0, position);
  lastY = scrollY;
  companion.mood('normal');
  perch.classList.remove('up');
  perch.classList.toggle('peek', scrollY > PERCH_FROM);
};

export const showPage = (section, title, ...content) =>
  showFrame(section, title, el('div', { class: 'wrap page' }, content));

export const pageHeading = (title, mood) => el('div', { class: 'with-owl' }, el('h1', {}, title), owlCanvas(mood));

export const showNotFound = () =>
  showPage(
    '',
    'Non trovata',
    el('h1', {}, 'Questa pagina non c’è'),
    el('p', {}, el('a', { href: '#/' }, 'Torna alle notizie di oggi')),
  );
export const showError = () =>
  showPage(
    '',
    'Errore',
    el('h1', {}, 'Non riesco ad aprire la pagina'),
    el('p', {}, 'Controlla la connessione e riprova.'),
    el('p', { class: 'actions' }, el('button', { type: 'button', onClick: () => location.reload() }, 'Riprova')),
  );
