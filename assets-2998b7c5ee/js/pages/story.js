// A single story, with every source and what came before and after.
import { el, externalLink } from '../dom.js';
import { formatDay, INSIGHTS, shortDay } from '../format.js';
import { cameFromLink, currentHash, goBack, showNotFound, showPage } from '../layout.js';
import { markSeen } from '../progress.js';
import { savedCopy } from '../saved.js';
import { sceneCanvas } from '../scenes.js';
import { allStories, openFile, session } from '../session.js';
import {
  hasInsights,
  labels,
  originalButton,
  originalOf,
  prose,
  row,
  saveButton,
  sourceChips,
  sourceTag,
  withAmounts,
} from '../stories.js';
import { readingOrder } from './edition.js';

const MAX_CHAIN = 12;
const MAX_RELATED = 4;
const hostOf = url => new URL(url).hostname.replace(/^www\./, '');

/** The edition was remade without this story, but the reader had saved a copy. */
const savedCopyPage = copy =>
  showPage(
    'archive',
    copy.title,
    el(
      'article',
      { class: 'story' },
      el('a', { class: 'back', href: '#/archivio/salvate' }, '← Salvate'),
      el(
        'div',
        {},
        el('h1', {}, copy.title),
        el('div', { class: 'prose' }, el('p', {}, copy.text)),
        copy.url &&
          el('p', { class: 'actions' }, originalButton({ url: copy.url, name: copy.source, type: copy.type })),
        el('p', { class: 'note' }, 'È la copia che avevi salvato: nell’edizione online questa notizia non c’è più.'),
      ),
    ),
  );

/** Earlier and later episodes of the same story, and others about the same companies. */
const findRelated = async story => {
  const all = await allStories();
  const byId = new Map(all.map(entry => [entry.id, entry]));
  const before = [];
  const after = [];
  for (let id = story.followUpTo; byId.has(id) && before.length < MAX_CHAIN; id = byId.get(id).followUpTo)
    before.push(byId.get(id));
  const nextOf = id => all.find(entry => entry.followUpTo === id);
  for (let next = nextOf(story.id); next && after.length < MAX_CHAIN; next = nextOf(next.id)) after.push(next);
  const similar = all
    .filter(entry => entry.id !== story.id && !before.includes(entry) && !after.includes(entry))
    .filter(entry => entry.companies.some(name => story.companies.includes(name)))
    .slice(0, MAX_RELATED);
  return { before, after, similar };
};

const relatedList = (title, entries) => entries.length > 0 && [el('h2', {}, title), entries.map(entry => row(entry))];

const insightsSection = (story, sourcesOf) =>
  el(
    'section',
    { class: 'in-depth' },
    el('h2', {}, 'Per approfondire'),
    el(
      'p',
      { class: 'note' },
      'I punti principali delle fonti, scritti e controllati come il resto. Per il testo completo apri l’originale.',
    ),
    el(
      'dl',
      {},
      story.insights.map(point =>
        el(
          'div',
          { class: 'cut' },
          el('dt', {}, INSIGHTS[point.label]),
          el('dd', {}, withAmounts(point.text), sourceChips('', sourcesOf(point))),
        ),
      ),
    ),
  );

const sourcesPanel = sources =>
  el(
    'aside',
    { class: 'cut' },
    el('h2', {}, sources.length > 1 ? 'Leggi gli originali' : 'Leggi l’originale'),
    sources.map(source => {
      const date = source.date && formatDay(source.date, { day: 'numeric', month: 'long' });
      return externalLink(
        source.url,
        { class: 'origin' },
        el('b', {}, source.name),
        el('small', {}, [hostOf(source.url), date].filter(Boolean).join(', ')),
        sourceTag(source),
      );
    }),
  );

/** Every sentence next to the words it was taken from, so that anyone can check it. */
const sentenceOrigins = (story, sourcesOf) => {
  const sentences = [...story.sentences, story.whyItMatters, story.unknown, ...(story.insights || [])].filter(Boolean);
  const quoted = ({ source, text }) =>
    el('blockquote', {}, el('p', {}, `«${text}»`), sourceChips('', [story.sources[source]]));
  // the editions before January 2, 2027 only know the source
  const origin = sentence =>
    sentence.quotes ? sentence.quotes.map(quoted) : sourceChips('Viene da', sourcesOf(sentence));
  return el(
    'details',
    {},
    el('summary', {}, 'Controlla da dove viene ogni frase'),
    story.sentences[0].quotes &&
      el(
        'p',
        { class: 'note' },
        'Sotto ogni frase c’è il pezzo dell’originale da cui viene, nella lingua in cui è scritto.',
      ),
    el(
      'ul',
      { class: 'quotes' },
      sentences.map(sentence => el('li', {}, sentence.text, origin(sentence))),
    ),
  );
};

const backLink = (date, isToday) => {
  const ownEdition = isToday ? '#/' : `#/edizione/${date}`;
  const from = currentHash();
  const fromArchive = from.startsWith('#/archivio');
  // with the browser's buttons one may arrive here from anywhere: going back could leave Civetta
  const isReturn = cameFromLink() && (fromArchive || from === ownEdition || (isToday && !from));
  const onClick = event => {
    if (!isReturn) return;
    event.preventDefault();
    goBack();
  };
  const label = fromArchive ? 'Archivio' : shortDay(date);
  return el('a', { class: 'back', href: fromArchive ? from : ownEdition, onClick }, `← ${label}`);
};

const neighbourLink = (label, story, ...scene) =>
  el('a', { class: 'cut', href: `#/storia/${story.id}` }, scene, el('small', {}, label), el('b', {}, story.title));

export const storyPage = async id => {
  const date = id.slice(0, 10);
  const exists = session.summary.editions.some(entry => entry.date === date);
  const edition = exists && (await openFile(`edition-${date}`));
  const { featured, briefs, rumors } = edition ? readingOrder(edition) : { featured: [], briefs: [], rumors: [] };
  const sequence = [...featured, ...briefs, ...rumors];
  const position = sequence.findIndex(story => story.id === id);
  const story = sequence[position];
  if (!story) return savedCopy(id) ? savedCopyPage(savedCopy(id)) : showNotFound();

  markSeen(story.id);
  const { before, after, similar } = await findRelated(story);
  const isToday = session.summary.editions[0].date === date;
  const sourcesOf = sentence => sentence.sources.map(index => story.sources[index]);
  const sharedCompanies = story.companies.filter(name => similar.some(entry => entry.companies.includes(name)));
  const previous = sequence[position - 1];
  const next = sequence[position + 1];

  showPage(
    isToday ? 'today' : 'archive',
    story.title,
    el(
      'article',
      { class: 'story' },
      el('div', { class: 'stage', 'aria-hidden': 'true' }, sceneCanvas(story.topic, story.id)),
      backLink(date, isToday),
      el(
        'div',
        {},
        labels(story, saveButton(story, date)),
        el('h1', {}, story.title),
        prose(story),
        // On a wide screen the panel of the sources is already in sight.
        el('p', { class: 'actions narrow-only' }, originalButton(originalOf(story))),
        hasInsights(story)
          ? insightsSection(story, sourcesOf)
          : el('p', { class: 'note' }, 'Di questa notizia non c’è un approfondimento: il resto è nell’originale.'),
      ),
      sourcesPanel(story.sources),
      el(
        'div',
        {},
        sentenceOrigins(story, sourcesOf),
        relatedList('Com’è andata avanti', after),
        relatedList('Cos’era successo prima', before),
        relatedList(`Altre notizie su ${sharedCompanies.join(', ')}`, similar),
      ),
      (previous || next) &&
        el(
          'div',
          { class: 'neighbours' },
          previous && neighbourLink('Notizia precedente', previous),
          next && neighbourLink('Prossima notizia', next, sceneCanvas(next.topic, next.id)),
        ),
    ),
  );
};
