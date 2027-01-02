// Words, dates and numbers as Italian readers expect them.
export const NAME = 'Civetta';
const TIME_ZONE = 'Europe/Rome';

export const TYPES = { official: 'Ufficiale', press: 'Stampa', community: 'Community' };
export const TOPICS = {
  models: 'Modelli',
  agents: 'Agenti',
  reinforcement: 'Reinforcement learning',
  research: 'Ricerca',
  tools: 'Strumenti',
  security: 'Sicurezza',
  companies: 'Aziende e mercato',
  regulation: 'Leggi e politica',
};
/** What each topic contains, in the words shown to the readers. Same rules as TOPIC_GUIDE in src/prompts.ts. */
export const TOPIC_MEANINGS = {
  models:
    'Modelli che escono, si aggiornano, cambiano prezzo o posto in classifica. Anche per immagini, voce, video e robot.',
  agents:
    'Programmi che agiscono da soli: usano strumenti, il computer o altri agenti. Anche gli studi che li mettono alla prova.',
  reinforcement: 'Modelli che imparano per tentativi e ricompense: metodi, ambienti di addestramento, risultati.',
  research: 'Studi e scoperte su come funzionano i modelli e su che cosa sanno fare.',
  tools: 'Programmi, app, librerie e progetti da usare.',
  security:
    'Dati finiti dove non dovevano, intrusioni, difetti pericolosi, truffe e attacchi fatti con l’AI o contro l’AI.',
  companies: 'Soldi, accordi, persone, chip, centri dati e strategie.',
  regulation: 'Nuove leggi, decisioni di governi e autorità, cause e sentenze sull’AI.',
};
export const INSIGHTS = {
  practice: 'In pratica',
  howItWorks: 'Come funziona',
  numbers: 'I numeri',
  availability: 'Disponibilità e prezzi',
  limits: 'Limiti e dubbi',
  context: 'Il contesto',
};
export const MODELS = {
  'claude-haiku-5-5': 'Haiku 5.5',
  'claude-sonnet-5-6': 'Sonnet 5.6',
  'claude-opus-5-6': 'Opus 5.6',
};

const capitalize = text => text[0].toUpperCase() + text.slice(1);

/** A calendar day such as 2026-12-31. */
export const formatDay = (day, style = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) =>
  capitalize(new Intl.DateTimeFormat('it-IT', { ...style, timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`)));
export const shortDay = day => formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' });

/** An instant, in Italian time. */
export const formatTime = (instant, style = { dateStyle: 'short', timeStyle: 'short' }) =>
  new Intl.DateTimeFormat('it-IT', { ...style, timeZone: TIME_ZONE }).format(new Date(instant));
export const clock = instant => formatTime(instant, { timeStyle: 'short' });
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(new Date());
export const currentHour = () => Number(formatTime(Date.now(), { hour: 'numeric' }).slice(0, 2));

export const number = value => new Intl.NumberFormat('it-IT').format(value || 0);
const twoDecimals = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = value => `${twoDecimals.format(value || 0)} $`;
export const count = (value, one, many) => `${number(value)} ${value === 1 ? one : many}`;

/** For searching: no accents, no capitals, and the apostrophe of the keyboards. */
export const plain = text =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'")
    .toLowerCase();

/** How solid a story is, out of three: five labels, few enough to be learnt. */
export const SOLID = 3;
export const SOLIDITY = {
  official: [SOLID, 'Ufficiale', 'Lo dice chi ha fatto la cosa: l’azienda, il laboratorio, un’istituzione.'],
  several: [SOLID, 'Più testate', 'Lo raccontano almeno due giornali di editori diversi.'],
  single: [2, 'Una testata', 'Lo racconta un solo giornale, e accanto trovi quale.'],
  study: [2, 'Studio', 'Sono i risultati di uno studio o di un test: valgono come parola di chi lo ha fatto.'],
  unconfirmed: [
    1,
    'Da confermare',
    'Lo dice una voce sola che non è un giornale, o un giornale che lo riprende da altri.',
  ],
};
/** The label of each case the engine tells apart, and what the owl says about it. */
export const STANDINGS = {
  official: ['official', SOLIDITY.official[2]],
  severalOutlets: [
    'several',
    'Lo raccontano almeno due giornali di editori diversi, e il testo si basa su tutti e due.',
  ],
  study: [
    'study',
    'Sono i risultati di uno studio o di un test. Vale come parola di chi lo ha fatto: Civetta non sa se altri li hanno controllati.',
  ],
  singleOutlet: [
    'single',
    'Lo racconta un solo giornale, o più giornali dello stesso editore. Civetta non ha trovato la fonte ufficiale.',
  ],
  headline: [
    'single',
    'Lo scrive un giornale, ma Civetta ne ha potuto leggere solo il titolo: per i dettagli apri l’articolo.',
  ],
  company: [
    'unconfirmed',
    'Lo scrive sui social un dirigente o l’account dell’azienda. Civetta non ha trovato una pagina ufficiale.',
  ],
  experts: [
    'unconfirmed',
    'Lo raccontano analisti conosciuti. Civetta non ha trovato un annuncio o un articolo di giornale.',
  ],
  project: ['unconfirmed', 'Lo scrive chi ha creato il progetto, e non è un laboratorio noto.'],
  unknownSite: ['unconfirmed', 'Lo racconta un sito che Civetta non conosce, e nessun altro lo riporta.'],
  relayed: ['unconfirmed', 'Chi lo racconta lo riprende da altri: nell’articolo di solito trovi da chi.'],
  unverified: ['unconfirmed', 'È un post o una discussione, senza riscontri. Sta nella parte Voci.'],
};
