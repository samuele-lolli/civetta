// The door. Everybody enters with a personal link or its code. The owner, who has nobody to ask, can also make a new
// code by confirming on GitHub: when it is confirmed the door opens by itself.
import { cleanCode, newAccess, openGate } from '../crypto.js';
import { app, el, externalLink, setTitle } from '../dom.js';
import { NAME } from '../format.js';
import { requestLink } from '../github.js';
import { hideCompanion, removeToast } from '../layout.js';
import { drawOwl } from '../owl.js';
import { enter, stopWaiting, waitForGate } from '../session.js';
import { forgetAccess, loadAccess, saveAccess } from '../storage.js';

const showDoor = (title, ...content) => {
  setTitle('');
  removeToast();
  hideCompanion();
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const heading = el('h1', { class: 'glitch', 'data-text': NAME }, title);
  app.replaceChildren(el('main', { class: 'door' }, canvas, el('div', {}, heading, content)));
  return drawOwl(canvas, 'door');
};

export const offlinePage = retry =>
  showDoor(
    NAME,
    el('p', {}, 'Non riesco a scaricare le notizie. Controlla la connessione: appena torna, riprovo da sola.'),
    el('p', { class: 'actions' }, el('button', { type: 'button', onClick: retry }, 'Riprova')),
  ).mood('sad');

const CANNOT_REMEMBER =
  'Questo browser non riesce a ricordare il codice. Se sei in navigazione privata, apri una finestra normale.';

/** "message" explains why the reader is outside; "onAdmitted" opens the site. */
export const doorPage = ({ message = '', isBad = true, onAdmitted }) => {
  const place = el('div', {});
  const status = el('p', { role: 'status' }, message);
  const owl = showDoor(NAME, place, status);
  const say = (text, gesture) => {
    status.textContent = text;
    if (gesture) owl.play(gesture);
  };
  const open = async () => {
    owl.mood('happy');
    owl.play('jump');
    say('Eccoti! Entro…');
    await new Promise(resolve => setTimeout(resolve, 900));
    onAdmitted();
  };

  const codeForm = () => {
    const input = el('input', {
      type: 'password',
      name: 'password',
      autocomplete: 'current-password',
      autocapitalize: 'characters',
      spellcheck: 'false',
      required: true,
      placeholder: 'Il tuo codice',
      'aria-label': 'Il tuo codice personale',
    });
    const button = el('button', { class: 'primary', type: 'submit' }, 'Entra');
    const form = el('form', {}, input, button);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const code = cleanCode(input.value);
      if (!code) return say('Il codice ha 20 tra lettere e numeri. Copialo tutto e riprova.', 'shake');
      button.disabled = true;
      try {
        if (await enter(code)) {
          saveAccess({ code, admitted: true });
          return await open();
        }
        say('Questo codice non apre. Controlla di averlo copiato bene: se è giusto, non vale più.', 'shake');
      } catch (error) {
        say(error.name === 'QuotaExceededError' ? CANNOT_REMEMBER : 'Non riesco a controllare. Riprova.', 'shake');
      } finally {
        button.disabled = false;
      }
    });
    return form;
  };

  const showEntrance = () => {
    owl.mood('normal');
    place.replaceChildren(
      el('p', {}, 'Apri il link personale che hai ricevuto, oppure scrivi qui il tuo codice.'),
      codeForm(),
      el(
        'p',
        { class: 'note' },
        'Civetta è tua e non hai più il codice? ',
        el('button', { type: 'button', class: 'link', onClick: startOwner }, 'Rientra con GitHub'),
      ),
    );
  };

  const startOwner = async () => {
    try {
      const access = await newAccess();
      saveAccess(access);
      say('');
      showOwner(access);
    } catch {
      say(CANNOT_REMEMBER, 'shake');
    }
  };

  /** The new code is already in this browser: it starts to work when the owner confirms. */
  const showOwner = ({ code, key, locked }) => {
    owl.mood('waiting');
    const goBack = () => {
      stopWaiting();
      forgetAccess();
      say('');
      showEntrance();
    };
    place.replaceChildren(
      el(
        'p',
        {},
        'Si apre GitHub con tutto già scritto: premi ',
        el('b', {}, 'Create'),
        ' e torna qui. In un paio di minuti Civetta si apre da sola.',
      ),
      el(
        'div',
        { class: 'pair' },
        externalLink(
          requestLink('rientro come proprietario', 'add', { owner: true, key, locked }),
          { class: 'btn primary', onClick: () => say('Aspetto la conferma da GitHub…', 'wink') },
          'Apri GitHub',
        ),
        el('button', { type: 'button', onClick: goBack }, 'Indietro'),
      ),
      el('p', { class: 'note' }, 'Riesce solo a chi gestisce Civetta. Il tuo vecchio codice smette di valere.'),
    );
    waitForGate(
      async gate => !!(await openGate(gate, code)),
      () => {
        location.hash = '#/dispositivi'; // the code is new: here it can be put in a safe place
        open();
      },
    );
  };

  const access = loadAccess();
  if (access?.locked) showOwner(access);
  else showEntrance();
  if (message && isBad) {
    owl.mood('sad');
    owl.play('shake');
  } else if (!access) owl.play('wake');
};
