// Small pieces shared by the sections of the owner's page.
import { el, externalLink } from '../../dom.js';
import { formatTime } from '../../format.js';
import { notify } from '../../layout.js';

export const dayAndMonth = instant => formatTime(instant, { day: 'numeric', month: 'long' }).replace(/^1 /, '1° ');
export const steps = items =>
  el(
    'ol',
    { class: 'steps' },
    items.map(item => el('li', { class: 'cut' }, item)),
  );
export const buttonLink = (href, label, onClick) => externalLink(href, { class: 'btn primary', onClick }, label);
export const details = (title, ...content) => el('details', {}, el('summary', {}, title), content);
export const line = (title, text, className) =>
  el('li', {}, el('div', {}, el('b', {}, title), el('small', { class: className }, text)));

/** A name to type into GitHub's form for secrets. */
export const copyNameButton = name => {
  const copy = () =>
    navigator.clipboard.writeText(name).then(
      () => notify('Nome copiato.', 'nod'),
      () => notify('Non riesco a copiare: scrivilo a mano.', 'shake'),
    );
  return el('button', { type: 'button', onClick: copy }, 'Copia il nome');
};
