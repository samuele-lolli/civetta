// How Civetta works, for every reader.
import { el } from '../dom.js';
import { MODELS, SOLIDITY, TOPIC_MEANINGS, TOPICS } from '../format.js';
import { pageHeading, showPage } from '../layout.js';
import { syncLine } from '../saved.js';
import { session } from '../session.js';
import { solidity, solidityClass, STUDY, typeTag } from '../stories.js';
import { usageSection } from '../usage.js';

const steps = machine => {
  const model = step => MODELS[machine.models[step].model] || machine.models[step].model;
  return [
    `Raccoglie i nuovi articoli e annunci da ${machine.sources.length} fonti.`,
    `Mette insieme gli articoli che parlano dello stesso fatto, dice di ognuna quanto merita, di che tipo è e di che cosa parla. Lo fa ${model('selection')}.`,
    'Un programma le mette in ordine: conta quante fonti ne parlano, se c’è l’annuncio ufficiale, quanto se ne discute e quanto è recente. Le migliori, cinque al massimo, diventano le principali: ci arriva solo ciò che cambia qualcosa per molti, quindi in un giorno tranquillo possono essere una o due.',
    'Se una notizia non merita, resta fuori anche quando c’è posto: nei giorni tranquilli l’edizione è più corta.',
    'Quando può, va a leggere l’annuncio originale di chi ha fatto la cosa.',
    `Scrive i riassunti. Lo fa ${model('writing')}, che per ogni frase deve indicare il punto della fonte da cui l’ha presa.`,
    `Un programma controlla che numeri, date e nomi ci siano davvero nella fonte. Poi ${model('verification')} rilegge tutto. Quello che non torna viene corretto una volta; se non basta, viene tolto.`,
  ];
};
const LABEL_MEANINGS = {
  official: 'Lo dice chi ha fatto la cosa: l’azienda, il laboratorio, un’istituzione.',
  press: 'Lo racconta un giornale o un sito di notizie.',
  community: 'Se ne parla su forum e blog: può essere utile, ma va preso con cautela.',
};
const GROUPS = { official: 'Ufficiali', press: 'Stampa', community: 'Community' };

const sourcesStatus = sources => {
  const silent = sources.filter(source => !source.ok).map(source => source.name);
  if (!silent.length) return 'Nell’ultimo giro hanno risposto tutte.';
  const subject = silent.length === 1 ? 'Una fonte non ha risposto' : `${silent.length} fonti non hanno risposto`;
  return `${subject} nell’ultimo giro: ${silent.join(', ')}.`;
};

const installHint = () => {
  if (matchMedia('(display-mode: standalone)').matches) return null;
  const isApple = /iPhone|iPad/.test(navigator.userAgent);
  return [
    el('h2', {}, 'Come un’app sul telefono'),
    el(
      'p',
      {},
      isApple
        ? 'Su iPhone apri Civetta da Safari, tocca Condividi e poi Aggiungi alla schermata Home. L’icona è come un browser a parte: la prima volta scrivi lì il tuo codice, che trovi in I tuoi dispositivi.'
        : 'Apri Civetta da Chrome, tocca i tre puntini in alto e poi Aggiungi a schermata Home: si apre a tutto schermo, senza la barra del browser.',
    ),
  ];
};

export const guidePage = () => {
  const { machine } = session.summary;
  const ofType = type => machine.sources.filter(source => source.type === type);
  showPage(
    'guide',
    'Guida',
    pageHeading('Guida'),
    el(
      'p',
      {},
      'Ogni notte Civetta legge le novità sull’AI, sceglie le più importanti e te le riassume in italiano. Tu leggi e, se vuoi, apri l’originale.',
    ),
    el('h2', {}, 'Come nasce un’edizione'),
    el(
      'ol',
      { class: 'steps' },
      steps(machine).map(step => el('li', { class: 'cut' }, step)),
    ),
    el('h2', {}, 'Chi lo dice'),
    el('p', {}, 'Accanto al nome di ogni fonte trovi di che tipo è.'),
    el(
      'dl',
      { class: 'glossary' },
      Object.entries(LABEL_MEANINGS).map(([type, meaning]) => [el('dt', {}, typeTag(type)), el('dd', {}, meaning)]),
      el('dt', {}, el('span', { class: 'type official' }, STUDY)),
      el('dd', {}, 'Lo scrivono gli autori di uno studio, nel testo originale.'),
    ),
    el('h2', {}, 'Quanto è solida una notizia'),
    el(
      'p',
      {},
      'Sopra ogni notizia ci sono tre blocchi: più sono pieni, più puoi fidarti. Toccali e la civetta ti dice perché, e che cosa ha potuto leggere.',
    ),
    el(
      'dl',
      { class: 'glossary' },
      Object.entries(SOLIDITY).map(([label, [, , meaning]]) => [
        el('dt', {}, el('span', { class: solidityClass(label) }, solidity(label))),
        el('dd', {}, meaning),
      ]),
    ),
    el('h2', {}, 'Gli argomenti'),
    el(
      'p',
      {},
      'Ogni notizia ha un argomento principale e, se serve, altri due al massimo. Tocca un argomento, in Archivio o sopra una notizia, per vedere tutto quello che Civetta ha raccontato.',
    ),
    el(
      'dl',
      { class: 'glossary' },
      Object.entries(TOPICS).map(([topic, label]) => [el('dt', {}, label), el('dd', {}, TOPIC_MEANINGS[topic])]),
    ),
    el('h2', {}, 'Quanto ci si può fidare'),
    el(
      'p',
      {},
      'I controlli fermano molti errori, non tutti: un dato può essere giusto ma spiegato male. Apri una notizia e tocca «Controlla da dove viene ogni frase»: accanto al testo di Civetta trovi le parole originali. Se ti serve per decidere qualcosa, leggi l’originale intero.',
    ),
    el('h2', {}, 'Telefono e computer'),
    el(
      'p',
      {},
      'Il tuo link personale vale ovunque: aprilo su ogni telefono e computer che usi. L’archivio è uguale dappertutto.',
    ),
    syncLine(),
    el('p', { class: 'actions' }, el('a', { class: 'btn', href: '#/dispositivi' }, 'I tuoi dispositivi')),
    installHint(),
    el('h2', {}, 'Consumi'),
    usageSection(),
    el('h2', {}, 'Le fonti'),
    el('p', {}, sourcesStatus(machine.sources)),
    Object.entries(GROUPS).map(([type, label]) =>
      el(
        'details',
        {},
        el('summary', {}, `${label} (${ofType(type).length})`),
        el(
          'ul',
          { class: 'list' },
          ofType(type).map(source => el('li', {}, source.name)),
        ),
      ),
    ),
  );
};
