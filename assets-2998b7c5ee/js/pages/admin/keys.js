// The key of the saved stories, which the owner keeps on GitHub.
import { el } from '../../dom.js';
import { newSavedTokenLink, newSecretLink, requestLink, secretsLink } from '../../github.js';
import { syncState } from '../../saved.js';
import { session } from '../../session.js';
import { buttonLink, copyNameButton, details, steps } from './parts.js';

/** "exists" when a key is already on GitHub and must be replaced. */
const savedSteps = (repo, onChanged, exists) => {
  const refreshLink = requestLink('allinea le salvate', 'refresh', { at: Date.now() });
  return steps([
    [
      el(
        'p',
        {},
        'Crea la chiave. In "Repository access" scegli "Only select repositories" e poi civetta-saved. In fondo premi Generate token e copiala.',
      ),
      buttonLink(newSavedTokenLink(), 'Crea la chiave'),
    ],
    exists
      ? [
          el(
            'p',
            {},
            'Sostituisci quella vecchia: accanto a SAVED_STORIES_TOKEN premi la matita, incolla la chiave nuova e conferma.',
          ),
          buttonLink(secretsLink(repo), 'Incolla la chiave'),
        ]
      : [
          el(
            'p',
            {},
            'Mettila su GitHub: in Secret incolla la chiave, in Name scrivi SAVED_STORIES_TOKEN. Poi premi Add secret.',
          ),
          el(
            'div',
            { class: 'pair' },
            buttonLink(newSecretLink(repo), 'Incolla la chiave'),
            copyNameButton('SAVED_STORIES_TOKEN'),
          ),
        ],
    [
      el('p', {}, 'Accendi: su GitHub premi Create e aspetta un paio di minuti.'),
      buttonLink(refreshLink, 'Accendi', () => onChanged('Sito aggiornato.')),
    ],
  ]);
};
const isSavedOff = () => !session.saved || syncState === 'token';
/** Shown only until it is done, or when the key has stopped working. */
export const savedSection = ({ repo, savedProblem }, onChanged) =>
  isSavedOff() && [
    el('h2', {}, 'Da fare una volta sola'),
    details(
      'Ritrovare le salvate su tutti i dispositivi',
      el(
        'p',
        {},
        'Finché non lo accendi, le notizie salvate restano sul dispositivo in cui le salvi. Lo fai tu una volta, e vale anche per gli amici. Serve una chiave di GitHub: non incollarla mai qui o in chat.',
      ),
      savedSteps(repo, onChanged, savedProblem || session.saved),
    ),
  ];

/** A new key shuts out whoever had got hold of the old one. */
export const renewSection = (repo, onChanged) =>
  !isSavedOff() &&
  details(
    'Rifare la chiave delle salvate',
    el(
      'p',
      {},
      'Serve solo se il link di qualcuno è finito a un estraneo. Nessuno perde le salvate e nessuno deve fare niente.',
    ),
    el(
      'p',
      { class: 'actions' },
      buttonLink('https://github.com/settings/personal-access-tokens', 'Prima cancella la chiave vecchia'),
    ),
    savedSteps(repo, onChanged, true),
  );
