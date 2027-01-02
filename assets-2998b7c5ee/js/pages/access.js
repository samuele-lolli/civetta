// The reader's own access: the code, the other devices, the way out.
import { codeCard } from '../code.js';
import { el } from '../dom.js';
import { personalLink } from '../invites.js';
import { canShare, pageHeading, shareButton, showPage } from '../layout.js';
import { syncLine } from '../saved.js';
import { session } from '../session.js';
import { loadAccess } from '../storage.js';

/** "onSignOut" lives in main.js, which owns the session. */
export const accessPage = onSignOut => {
  const { code } = loadAccess();
  const { name, adminKey, saved } = session;
  const link = personalLink(code);
  const status = el('p', { class: 'hint', role: 'status' });
  const signOut = async () => {
    if (!confirm('Per rientrare serve il tuo codice. L’hai salvato?')) return;
    button.disabled = true;
    status.textContent = 'Esco…';
    await onSignOut();
  };
  const button = el('button', { type: 'button', onClick: signOut }, 'Esci da questo browser');
  showPage(
    'access',
    'I tuoi dispositivi',
    pageHeading('I tuoi dispositivi'),
    el('p', {}, 'Per entrare da un altro telefono o computer, mandati questo link e aprilo lì. Non serve altro.'),
    el('p', { class: 'actions' }, shareButton(link, canShare ? 'Manda il mio link' : 'Copia il mio link')),
    el('h2', {}, 'Oppure scrivi il codice'),
    el('p', {}, 'È la stessa cosa, da scrivere a mano nella pagina d’ingresso. Non scade: salvalo come una password.'),
    codeCard({ code, name: adminKey ? 'Proprietario' : name }),
    el(
      'p',
      { class: 'note' },
      'Chi ha il link o il codice entra come te e vede le tue salvate. Se finisce in mani sbagliate, ',
      adminKey
        ? 'esci qui sotto e scegli Rientra con GitHub: quello vecchio smette di valere.'
        : 'avvisa chi ti ha invitato: lo annulla e te ne dà uno nuovo.',
    ),
    el('h2', {}, 'Le tue notizie salvate'),
    syncLine(),
    el('h2', {}, 'Se perdi il codice'),
    el(
      'p',
      {},
      adminKey
        ? 'Nella pagina d’ingresso scegli Rientra con GitHub: ricevi un codice nuovo'
        : 'Riapri il link che hai ricevuto in chat. Se non lo trovi più, chiedine uno nuovo',
      saved ? ' e ritrovi le tue salvate.' : '.',
    ),
    el('h2', {}, 'Uscire'),
    el('p', {}, 'Dimentica il codice su questo browser. Gli altri tuoi dispositivi restano dentro.'),
    el('p', { class: 'actions' }, button),
    status,
  );
};
