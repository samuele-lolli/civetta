// The personal code on screen: read it, copy it, hand it to the browser's password manager.
import { el } from './dom.js';
import { NAME } from './format.js';
import { notify } from './layout.js';

/** Chrome, Edge and the others of the family can be asked to keep a password. Elsewhere one copies it. */
const canStore = 'PasswordCredential' in window;
const store = async (code, name) => {
  try {
    await navigator.credentials.store(new PasswordCredential({ id: name, password: code, name: NAME }));
  } catch {
    notify('Il browser non l’ha salvato: copialo e mettilo al sicuro tu.', 'shake');
  }
};
const copy = code =>
  navigator.clipboard.writeText(code).then(
    () => notify('Codice copiato.', 'nod'),
    () => notify('Non riesco a copiare: tieni premuto sul codice.', 'shake'),
  );

/** The code is shown only after a tap, in case somebody is looking. */
export const codeCard = ({ code, name }) => {
  const text = el('p', { class: 'code', translate: 'no' });
  const show = visible => {
    text.textContent = visible ? code : code.replace(/\w/g, '•');
    text.setAttribute('aria-label', visible ? `Il tuo codice: ${code}` : 'Codice nascosto');
    toggle.textContent = visible ? 'Nascondi' : 'Mostra';
  };
  let visible = false;
  const toggle = el('button', { type: 'button', onClick: () => show((visible = !visible)) });
  show(false);
  return el(
    'div',
    { class: 'code-card' },
    text,
    el(
      'div',
      { class: 'pair' },
      canStore &&
        el('button', { type: 'button', class: 'primary', onClick: () => store(code, name) }, 'Salva come password'),
      el('button', { type: 'button', onClick: () => copy(code) }, 'Copia il codice'),
      toggle,
    ),
    !canStore &&
      el('p', { class: 'note' }, 'Dopo averlo copiato, aggiungilo alle Password del telefono o del computer.'),
  );
};
