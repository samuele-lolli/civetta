// Who gets in: one row for each friend, with only what can be done now.
import { openGate } from '../../crypto.js';
import { el, externalLink } from '../../dom.js';
import { plain } from '../../format.js';
import { requestLink } from '../../github.js';
import { createInvite, dropInvite, linkOf, pendingInvites } from '../../invites.js';
import { canShare, notify, shareButton } from '../../layout.js';
import { session, stopWaiting } from '../../session.js';
import { dayAndMonth, details } from './parts.js';

const invitation = (name, link) =>
  `Ciao ${name}! Questo è il tuo link per Civetta, le notizie sull’AI di ogni mattina. È solo tuo e funziona su tutti i tuoi telefoni e computer: non inoltrarlo.\n${link}`;

/** "redraw" shows the list again after a change made here. */
export const friendsSection = async ({ people, owner }, { redraw, onChanged }) => {
  for (const invite of pendingInvites()) if (await openGate(session.gate, invite.code)) dropInvite(invite);
  const pending = pendingInvites();
  const pendingFor = ({ id }) => pending.find(invite => invite.person === id);
  /** Whichever is confirmed first: the page is then drawn again and waits for the others. */
  const waitForLinks = () =>
    onChanged('', async gate => {
      for (const { code, name } of pending)
        if (await openGate(gate, code)) return `Il link di ${name} è pronto: ora mandaglielo.`;
    });
  if (pending.length) waitForLinks();

  const row = (name, text, ...buttons) =>
    el('li', {}, el('div', {}, el('b', {}, name), el('small', {}, text)), el('div', { class: 'pair' }, buttons));
  const newLinkButton = ({ id, name }, label) => {
    const make = async () => {
      await createInvite({ name, person: id });
      redraw();
    };
    return el('button', { type: 'button', class: 'compact', onClick: make }, label);
  };
  const pendingRow = invite => {
    const { name, person, key, locked, sealedCode } = invite;
    const cancel = () => {
      dropInvite(invite);
      stopWaiting();
      redraw();
    };
    const request = { name, person, key, locked, sealedCode };
    return row(
      name,
      'Manca la conferma: su GitHub premi Create. Dopo un paio di minuti qui trovi il link da mandare.',
      externalLink(
        requestLink(`${person ? 'link nuovo per' : 'fai entrare'} ${name}`, 'add', request),
        { class: 'btn primary compact', onClick: waitForLinks },
        'Conferma su GitHub',
      ),
      el('button', { type: 'button', class: 'compact', onClick: cancel }, 'Annulla'),
    );
  };
  const friendRow = async friend => {
    const waiting = pendingFor(friend);
    if (waiting) return pendingRow(waiting);
    const link = await linkOf(friend);
    return row(
      friend.name,
      `può entrare dal ${dayAndMonth(friend.createdAt)}`,
      link
        ? shareButton(invitation(friend.name, link), canShare ? 'Manda il link' : 'Copia il link')
        : newLinkButton(friend, 'Link nuovo'),
      externalLink(
        requestLink(`togli ${friend.name}`, 'remove', { id: friend.id }),
        {
          class: 'btn compact',
          'aria-label': `Togli l’accesso a ${friend.name}`,
          onClick: () => onChanged(`${friend.name} non entra più.`),
        },
        'Togli',
      ),
    );
  };

  const friends = people.filter(person => person.id !== owner);
  const isOutside = friend => friend.revokedAt && !pendingFor(friend);
  const inside = friends.filter(friend => !isOutside(friend));
  const outside = friends.filter(isOutside);
  const newcomers = pending.filter(invite => !friends.some(({ id }) => id === invite.person));
  return [
    inside.length + newcomers.length > 0 &&
      el('ul', { class: 'people' }, await Promise.all(inside.map(friendRow)), newcomers.map(pendingRow)),
    inviteForm([...friends, ...newcomers], redraw),
    outside.length > 0 &&
      details(
        `Non entrano più (${outside.length})`,
        el(
          'ul',
          { class: 'people' },
          outside.map(friend =>
            row(friend.name, `tolto il ${dayAndMonth(friend.revokedAt)}`, newLinkButton(friend, 'Fai rientrare')),
          ),
        ),
      ),
    details(
      'Che cosa può fare un amico',
      el(
        'p',
        {},
        'Legge le notizie e tiene le sue salvate. Non vede questa pagina e non può cambiare niente per gli altri. Il suo link vale su tutti i suoi dispositivi e non scade: se lo perde, glielo rimandi da qui.',
      ),
      el(
        'p',
        {},
        'Con Togli il link smette di valere ovunque, anche per chi l’ha ricevuto da lui. Se lo fai rientrare ritrova le sue salvate. Quello che poteva già leggere, invece, un esperto potrebbe averlo conservato.',
      ),
      el(
        'p',
        {},
        'Se invece un link è finito a un estraneo, dopo Togli rifai anche la chiave delle salvate: è qui sotto, in Se ti serve. Senza, chi aveva aperto quel link potrebbe ancora vedere le salvate di quella persona.',
      ),
      el(
        'p',
        {},
        'Vuoi provare? Crea un link con il nome Prova e aprilo in una finestra in incognito: vedi quello che vede un amico.',
      ),
    ),
  ];
};

const inviteForm = (friends, redraw) => {
  const input = el('input', {
    type: 'text',
    name: 'friend',
    autocomplete: 'off',
    maxlength: '30',
    required: true,
    placeholder: 'Nome dell’amico',
    'aria-label': 'Nome dell’amico',
  });
  const form = el(
    'form',
    { class: 'invite' },
    input,
    el('button', { type: 'submit', class: 'primary' }, 'Crea il link'),
  );
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    const known = friends.find(person => plain(person.name) === plain(name));
    if (known) return notify(`${known.name} c’è già: usa il pulsante accanto al suo nome.`, 'shake');
    await createInvite({ name });
    redraw();
  });
  return form;
};
