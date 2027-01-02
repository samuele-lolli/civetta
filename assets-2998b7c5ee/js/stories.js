// How a story looks: card, brief, archive row. Every story leads to all of its sources, the original first.
import { el, externalLink, icon } from './dom.js';
import { count, formatDay, SOLID, SOLIDITY, STANDINGS, TOPIC_MEANINGS, TOPICS, TYPES } from './format.js';
import { notify } from './layout.js';
import { sceneCanvas } from './scenes.js';
import { isSaved, onSavedChange, save, unsave } from './saved.js';

/** A paper speaks for its authors: it is not an announcement, so it is not called official. */
const isPaper = url =>
  /^https:\/\/(www\.)?(arxiv\.org|openreview\.net|(bio|med)rxiv\.org|huggingface\.co\/papers)\//.test(url);
export const STUDY = 'Studio';
const typeName = source => (isPaper(source.url) ? STUDY : TYPES[source.type]);
export const typeTag = type => el('span', { class: `type ${type}` }, TYPES[type]);
export const sourceTag = source => el('span', { class: `type ${source.type}` }, typeName(source));
const textOf = sentences => sentences.map(sentence => sentence.text).join(' ');
const fullText = story => textOf(story.sentences);
export const hasInsights = story => story.insights?.length > 0;
export const storiesCount = value => count(value, 'notizia', 'notizie');
export const minutesCount = value => count(value, 'minuto', 'minuti');

/** The source behind the main fact, official if possible. Same rule as originalOf in src/publish.ts. */
export const originalOf = story => {
  const cited = (story.sentences[0]?.sources || []).map(index => story.sources[index]).filter(Boolean);
  const candidates = cited.length ? cited : story.sources;
  const first = type => candidates.find(source => source.type === type);
  return first('official') || first('press') || candidates[0];
};

// ---- links to the sources
const VIA = / \(via (Techmeme|Hacker News)\)$/;
/** Longer names go on their own line on a phone. */
const LONG_NAME = 11;
export const originalButton = source => {
  const name = source.name.replace(VIA, '');
  const via = VIA.exec(source.name)?.[1];
  const type = via ? `${typeName(source)}, via ${via}` : typeName(source);
  return externalLink(
    source.url,
    { class: name.length > LONG_NAME || via ? 'original stacked' : 'original' },
    el('b', {}, 'Leggi l’originale'),
    el('span', { class: `type ${source.type}` }, name, el('i', {}, type)),
  );
};
const sourceChip = source =>
  externalLink(
    source.url,
    {
      class: `source ${source.type}`,
      'aria-label': `${source.name}, ${typeName(source)}, si apre in una nuova scheda`,
    },
    source.name,
  );
/** The sources of one sentence, as chips. */
export const sourceChips = (label, sources) =>
  el('div', { class: 'others' }, label && el('span', {}, label), sources.filter(Boolean).map(sourceChip));

// ---- labels
/** A page left open may meet a label invented after it: it says so, instead of breaking. */
const standingOf = standing => STANDINGS[standing] || STANDINGS.unverified;
const labelOf = standing => standingOf(standing)[0];
/** Three blocks, filled according to the label, and its name. Of a single outlet the reader wants to know which one. */
export const solidity = (label, outlet) => {
  const [level, name] = SOLIDITY[label];
  const blocks = Array.from({ length: SOLID }, (_, index) => el('i', { class: index < level && 'full' }));
  return [el('span', { class: 'blocks', 'aria-hidden': 'true' }, blocks), outlet ? `${name}: ${outlet}` : name];
};
export const solidityClass = label => `solidity level-${SOLIDITY[label][0]}`;
const needsCaution = story => SOLIDITY[labelOf(story.standing)][0] < SOLID;
const originNote = origin =>
  origin &&
  `All’origine, secondo chi lo racconta, c’è ${origin}. Tra le fonti Civetta non ha riconosciuto una sua pagina.`;
/** Touching it, the owl explains what it means. */
const solidityTag = story =>
  el(
    'button',
    {
      class: solidityClass(labelOf(story.standing)),
      type: 'button',
      onClick: () => notify([standingOf(story.standing)[1], originNote(story.origin)].filter(Boolean).join(' '), 'nod'),
    },
    solidity(labelOf(story.standing), story.outlet),
  );

/** Ids of the stories that were not there last time today's edition was opened. */
let freshIds = new Set();
export const setFresh = ids => (freshIds = ids);
const isFresh = story => freshIds.has(story.id);
const freshTag = story => isFresh(story) && el('span', { class: 'fresh' }, 'Nuova');

export const topicsOf = story => [story.topic, ...(story.also || [])].filter(topic => topic in TOPICS);

// ---- the bookmark
/** What is being searched in the archive: it survives while the reader opens a story and comes back. */
export const archiveSearch = { text: '', topic: '' };
const showAllSaved = () => Object.assign(archiveSearch, { text: '', topic: '' });

/** A topic leads to everything Civetta ever told about it. */
const topicLink = topic =>
  el(
    'a',
    {
      class: 'topic-link',
      href: '#/archivio',
      title: TOPIC_MEANINGS[topic],
      onClick: () => Object.assign(archiveSearch, { text: '', topic }),
    },
    TOPICS[topic],
  );
export const labels = (story, ...extra) =>
  el('div', { class: 'labels' }, freshTag(story), solidityTag(story), topicsOf(story).map(topicLink), extra);

export const saveButton = (story, date) => {
  const toggle = () => {
    if (isSaved(story.id)) {
      unsave(story.id);
      notify('Tolta dalle salvate.', 'nod');
    } else {
      const { url, name, type } = originalOf(story);
      save(story.id, { title: story.title, date, text: fullText(story), url, source: name, type });
      notify('Salvata.', 'wink', el('a', { href: '#/archivio/salvate', onClick: showAllSaved }, 'Vedi le salvate'));
    }
    refresh();
  };
  const button = el('button', {
    class: 'compact save',
    type: 'button',
    'aria-label': `Salva: ${story.title}`,
    onClick: toggle,
  });
  const refresh = () => {
    const saved = isSaved(story.id);
    button.setAttribute('aria-pressed', String(saved));
    button.replaceChildren(icon('bookmark'), el('span', {}, saved ? 'Salvata' : 'Salva'));
  };
  button.refresh = refresh;
  refresh();
  return button;
};
onSavedChange(() => document.querySelectorAll('.save').forEach(button => button.refresh?.()));

// ---- pieces of a story
/** Amounts, never bare numbers nor years: "2.660 miliardi", "85,3%", "740.000 dollari", "4 volte". */
const AMOUNT =
  /\b(?!(?:19|20)\d\d\s)\d[\d.,]*(?:-\d[\d.,]*)?(?:%|\s(?:%|[$€£]|mila\b|milion[ei]\b|miliard[oi]\b|dollari\b|euro\b|yuan\b|volte\b|punti\b)(?:\s(?:di\s)?(?:miliard[oi]|dollari|euro|yuan|parametri|token)\b)*)/g;
/** The text with its amounts standing out: they are what the eye looks for. */
export const withAmounts = text => {
  const parts = [];
  let end = 0;
  for (const { 0: amount, index } of text.matchAll(AMOUNT)) {
    parts.push(text.slice(end, index), el('strong', { class: 'amount' }, amount));
    end = index + amount.length;
  }
  return [...parts, text.slice(end)];
};
const meaning = story => [
  story.origin && el('p', { class: 'note' }, originNote(story.origin)),
  story.whyItMatters && el('p', { class: 'why' }, el('b', {}, 'Perché conta'), withAmounts(story.whyItMatters.text)),
  story.unknown && el('p', { class: 'unknown' }, el('b', {}, 'Cosa non si sa ancora'), story.unknown.text),
  story.note && el('p', { class: 'note' }, story.note),
];
/** What happened first, standing out; then the details. */
const telling = ({ sentences: [main, ...others] }) => [
  el('p', { class: 'lead' }, withAmounts(main.text)),
  others.length > 0 && el('p', {}, withAmounts(textOf(others))),
];
export const prose = story => el('div', { class: 'prose' }, telling(story), meaning(story));

/** What one can do with a story. The button for the details appears only when there is more to read inside Civetta. */
const actions = (story, date, ...extra) =>
  el(
    'div',
    { class: 'actions' },
    originalButton(originalOf(story)),
    hasInsights(story) && el('a', { class: 'btn deeper', href: `#/storia/${story.id}` }, 'Approfondisci'),
    saveButton(story, date),
    extra,
  );
const titleLink = story => el('a', { href: `#/storia/${story.id}` }, story.title);
/** The id of a story begins with its day. */
const earlierLink = story => {
  if (!story.followUpTo) return null;
  const day = formatDay(story.followUpTo.slice(0, 10), { day: 'numeric', month: 'long' });
  const link = el('a', { href: `#/storia/${story.followUpTo}` }, 'rileggi com’era cominciata');
  return el('p', { class: 'note' }, `È il seguito di una notizia già uscita (${day}): `, link);
};

/**
 * A main story: its scene, then the text on the left, what it means and its sources on the right. On a phone one after
 * the other. The first one is the cover of the day.
 */
export const card = (story, date, position) =>
  el(
    'article',
    {
      class: `card cut from-${originalOf(story).type} ${position === 1 ? 'cover' : ''}`,
      'data-id': story.id,
      'data-caution': needsCaution(story),
    },
    el(
      'div',
      { class: 'stage', 'aria-hidden': 'true' },
      sceneCanvas(story.topic, story.id),
      el('span', { class: 'rank' }, String(position)),
    ),
    el('div', { class: 'telling' }, labels(story), el('h3', {}, titleLink(story)), telling(story), earlierLink(story)),
    el(
      'div',
      { class: 'aside' },
      meaning(story),
      el('div', {}, el('b', {}, story.sources.length > 1 ? 'Le fonti' : 'La fonte'), sourceChips('', story.sources)),
    ),
    actions(story, date),
  );

/** A story in one sentence. */
export const brief = (story, date) => {
  const others = story.sources.filter(source => source !== originalOf(story));
  return el(
    'article',
    { class: 'brief', 'data-id': story.id, 'data-caution': needsCaution(story) },
    el(
      'div',
      {},
      el('div', { class: 'labels' }, freshTag(story), solidityTag(story)),
      el('h4', {}, titleLink(story)),
      el('p', {}, withAmounts(fullText(story))),
      story.note && el('p', { class: 'note' }, story.note),
      earlierLink(story),
    ),
    actions(story, date, others.length > 0 && sourceChips('Anche su', others)),
  );
};

/** A line of the archive, from an index entry. */
export const row = (entry, button) =>
  el(
    'div',
    { class: 'row' },
    el('a', { href: `#/storia/${entry.id}` }, entry.title),
    button,
    el(
      'p',
      {},
      [
        formatDay(entry.date, { day: 'numeric', month: 'long', year: 'numeric' }),
        ...topicsOf(entry).map(topic => TOPICS[topic]),
      ].join(', '),
    ),
    // a saved copy whose edition is gone does not know it
    entry.standing && el('div', { class: 'labels' }, solidityTag(entry)),
    entry.original && sourceChips('Originale', [entry.original]),
  );
