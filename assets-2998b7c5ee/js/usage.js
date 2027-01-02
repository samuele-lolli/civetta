// What Civetta uses, in the same words for everybody.
import { el } from './dom.js';
import { money } from './format.js';
import { session } from './session.js';

export const usageSection = () => {
  const { paid, value, limits } = session.summary.machine;
  return [
    el(
      'p',
      {},
      `Questo mese il lavoro dei modelli vale ${money(value)}. `,
      paid ? `Di questi, ${money(paid)} si pagano.` : 'Non si paga: è compreso nell’abbonamento.',
    ),
    el(
      'p',
      { class: 'note' },
      `Se qualcosa si ripete per errore, Civetta si ferma a ${money(limits.edition)} per edizione e ${money(limits.day)} al giorno.`,
    ),
  ];
};
