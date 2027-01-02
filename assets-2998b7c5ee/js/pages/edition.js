// One day's edition: the big owl with the date, then the main stories, the briefs and the rumors.
import { app, el, scrollBehavior } from '../dom.js';
import { clock, currentHour, shortDay, today, TOPICS } from '../format.js';
import { companion, owlCanvas, showFrame } from '../layout.js';
import { drawOwl } from '../owl.js';
import { isSeen, markSeen } from '../progress.js';
import { sceneCanvas } from '../scenes.js';
import { openFile, session } from '../session.js';
import { readLocal, writeLocal } from '../storage.js';
import { brief, card, minutesCount, setFresh, storiesCount } from '../stories.js';

/** With fewer stories than these, the reader is told that nothing is broken. */
const QUIET_DAY = 8;

/** The topics of these stories, in the usual order. One invented after this script was loaded comes last. */
const topicsIn = stories => [...new Set([...Object.keys(TOPICS), ...stories.map(story => story.topic)])];

/** Stories in reading order. */
export const readingOrder = edition => {
  const featured = edition.stories.filter(story => story.featured);
  const others = edition.stories.filter(story => !story.featured);
  const order = topicsIn(others);
  const briefs = order.flatMap(topic => others.filter(story => story.topic === topic));
  return { featured, briefs, rumors: edition.rumors };
};

/**
 * When today's edition has been remade, the stories that were not there last time are marked as new.
 * "firstVisit" tells whether this version had never been opened.
 */
const trackVisit = edition => {
  const ids = [...edition.stories, ...edition.rumors].map(story => story.id);
  const before = readLocal('civetta-visit', null);
  if (before?.publishedAt === edition.publishedAt) return { fresh: new Set(before.fresh), firstVisit: false };
  const sameDay = before?.date === edition.date;
  const fresh = sameDay ? ids.filter(id => !before.ids.includes(id)) : [];
  const seen = sameDay ? [...new Set([...before.ids, ...ids])] : ids;
  writeLocal('civetta-visit', { date: edition.date, publishedAt: edition.publishedAt, ids: seen, fresh });
  return { fresh: new Set(fresh), firstVisit: true };
};

/** In front of a story that calls for caution the companion half closes its eyes. */
const watchStories = list => {
  const watcher = new IntersectionObserver(
    entries => {
      for (const { isIntersecting, target } of entries)
        if (isIntersecting) companion.mood('caution' in target.dataset ? 'waiting' : 'normal');
    },
    { rootMargin: '-45% 0px -50%' },
  );
  list.querySelectorAll('article').forEach(article => watcher.observe(article));
};

/** The parts of an edition, each with its name and a line that says what it is. */
const editionParts = ({ featured, briefs, rumors }, date) => {
  const topicGroup = topic => {
    const stories = briefs.filter(story => story.topic === topic);
    return (
      stories.length > 0 &&
      el(
        'section',
        { class: 'topic' },
        el('h3', {}, TOPICS[topic] || 'Altro', sceneCanvas(topic, date + topic, 'small')),
        el(
          'div',
          {},
          stories.map(story => brief(story, date)),
        ),
      )
    );
  };
  return [
    {
      name: 'Principali',
      about: 'Le notizie più importanti del giorno, spiegate.',
      stories: featured,
      content: () => featured.map((story, index) => card(story, date, index + 1)),
    },
    {
      name: 'In breve',
      about: 'Il resto della giornata in poche righe, diviso per argomento.',
      stories: briefs,
      content: () => topicsIn(briefs).map(topicGroup),
    },
    {
      name: 'Voci',
      about: 'Post e discussioni di cui si parla molto, ma senza una conferma affidabile.',
      className: 'rumors',
      stories: rumors,
      content: () => rumors.map(story => brief(story, date)),
    },
  ].filter(part => part.stories.length);
};

/**
 * A light for each story, on when the reader has reached its end. "onChange" is told how many are still off.
 */
const readingTrack = (stories, list, onChange) => {
  const lights = new Map(stories.map(story => [story.id, el('i', { class: isSeen(story.id) && 'on' })]));
  const watcher = new IntersectionObserver(
    entries => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        const { id } = target.closest('article').dataset;
        watcher.unobserve(target);
        if (!markSeen(id)) continue;
        lights.get(id).classList.add('on');
        onChange();
      }
    },
    { rootMargin: '0px 0px -25%' },
  );
  list.querySelectorAll('article > .actions').forEach(end => watcher.observe(end));
  return el('div', { class: 'track', 'aria-hidden': 'true' }, [...lights.values()]);
};
const articleOf = id => app.querySelector(`article[data-id="${CSS.escape(id)}"]`);
const goToStory = id => {
  const article = articleOf(id);
  article.querySelector('h3 a, h4 a').focus({ preventScroll: true });
  article.scrollIntoView({ behavior: scrollBehavior() });
};

/** The sections, and the bar that leads to each of them and tells where one is. */
const editionBody = (sequence, date, onRead) => {
  const parts = editionParts(sequence, date).map(({ name, about, className = '', stories, content }) => {
    const heading = el('h2', { tabindex: '-1' }, name);
    const section = el(
      'section',
      { class: `part ${className}` },
      el('header', {}, heading, el('p', {}, about)),
      content(),
    );
    const go = () => {
      heading.focus({ preventScroll: true }); // the keyboard goes on from there
      section.scrollIntoView({ behavior: scrollBehavior() });
    };
    const button = el('button', { type: 'button', onClick: go }, name, el('small', {}, String(stories.length)));
    return { section, button };
  });
  const spy = new IntersectionObserver(
    entries => {
      for (const { isIntersecting, target } of entries)
        if (isIntersecting)
          parts.forEach(({ section, button }) => button.setAttribute('aria-current', String(section === target)));
    },
    { rootMargin: '-30% 0px -69%' },
  );
  parts.forEach(({ section }) => spy.observe(section));
  const list = el(
    'div',
    {},
    parts.map(({ section }) => section),
  );
  watchStories(list);
  const { featured, briefs, rumors } = sequence;
  const bar = el(
    'div',
    { class: 'parts', role: 'group', 'aria-label': 'Parti dell’edizione' },
    parts.length > 1 && parts.map(({ button }) => button),
    readingTrack([...featured, ...briefs, ...rumors], list, onRead),
  );
  return [bar, list];
};

const missingToday = () => {
  const late = currentHour() >= 9;
  return el(
    'p',
    { class: 'alert', role: 'status' },
    late
      ? 'L’edizione di oggi non è ancora uscita: questa è l’ultima disponibile. '
      : 'L’edizione di oggi arriva tra le 4 e le 9: intanto rileggi l’ultima. ',
    late && session.adminKey && el('a', { href: '#/gestione' }, 'Vedi perché'),
  );
};

export const editionPage = async date => {
  const edition = await openFile(`edition-${date}`);
  const position = session.summary.editions.findIndex(entry => entry.date === date);
  const older = session.summary.editions[position + 1];
  const newer = session.summary.editions[position - 1];
  const isLatest = position === 0;
  const isMissing = isLatest && date !== today();
  const visit = isLatest ? trackVisit(edition) : { fresh: new Set(), firstVisit: false };
  setFresh(visit.fresh);

  const sequence = readingOrder(edition);
  const all = [...sequence.featured, ...sequence.briefs, ...sequence.rumors];
  const total = all.length;
  const unseen = () => all.filter(story => !isSeen(story.id));
  const heroCanvas = el('canvas', { 'aria-hidden': 'true' });
  const happyOwl = owlCanvas('happy');
  const freshCount = visit.fresh.size;

  const dayLink = (entry, label) =>
    entry &&
    el('a', { href: entry === session.summary.editions[0] ? '#/' : `#/edizione/${entry.date}` }, label(entry.date));
  // who comes back halfway finds the next story at once
  const [next] = unseen();
  const resume =
    next &&
    next !== all[0] &&
    el(
      'button',
      { type: 'button', class: 'resume', onClick: () => goToStory(next.id) },
      el('small', {}, 'Riprendi da qui'),
      el('b', {}, next.title),
    );
  const opening = el(
    'div',
    { class: 'opening' },
    el('h1', {}, shortDay(date)),
    el(
      'p',
      { class: 'meta' },
      el('span', {}, `${storiesCount(total)}, ${minutesCount(edition.numbers.minutes)} di lettura`),
      isLatest && !isMissing && el('span', {}, `Aggiornata alle ${clock(edition.publishedAt)}`),
      total < QUIET_DAY && !edition.notice && el('span', {}, 'Giornata tranquilla, con poche notizie.'),
      freshCount > 0 && el('b', {}, `${freshCount} ${freshCount === 1 ? 'nuova' : 'nuove'} dall’ultima volta`),
    ),
    resume,
    (older || newer) &&
      el(
        'p',
        { class: 'days-around' },
        dayLink(older, day => `← ${shortDay(day)}`),
        dayLink(newer, day => `${shortDay(day)} →`),
      ),
  );
  const neighbours = [
    older && el('a', { class: 'btn', href: `#/edizione/${older.date}` }, shortDay(older.date)),
    newer &&
      el(
        'a',
        { class: 'btn', href: position === 1 ? '#/' : `#/edizione/${newer.date}` },
        position === 1 ? 'Torna a oggi' : shortDay(newer.date),
      ),
    el('a', { class: 'btn', href: '#/archivio' }, 'Archivio'),
  ];

  const left = el('p', {});
  const showWhatIsLeft = () => {
    const skipped = unseen();
    left.replaceChildren(
      ...(skipped.length
        ? [
            skipped.length === 1 ? 'Ne hai saltata una. ' : `Ne hai saltate ${skipped.length}. `,
            el('button', { type: 'button', class: 'link', onClick: () => goToStory(skipped[0].id) }, 'Vai alla prima'),
          ]
        : [total === 1 ? 'L’hai letta.' : `Le hai viste tutte e ${total}. Sai quello che conta.`]),
    );
  };
  showWhatIsLeft();

  showFrame(
    isLatest ? 'today' : 'archive',
    shortDay(date),
    el('section', { class: 'hero' }, heroCanvas, el('div', { class: 'wrap' }, opening)),
    el(
      'div',
      { class: 'wrap' },
      isMissing && missingToday(),
      edition.notice && el('p', { class: 'alert' }, edition.notice),
      editionBody(sequence, date, () => showWhatIsLeft()),
      el(
        'div',
        { class: 'the-end' },
        happyOwl,
        el('h2', {}, isLatest ? 'Per oggi è tutto' : 'Fine dell’edizione'),
        left,
        el('div', { class: 'links' }, neighbours),
      ),
    ),
  );

  // it wakes up for an edition never seen, dozes when today's is missing, celebrates at the end
  const hero = drawOwl(heroCanvas);
  if (isMissing) hero.mood('waiting');
  else if (visit.firstVisit) {
    hero.play('wake');
    setTimeout(() => hero.play('jump'), 1550);
  }
  const celebrate = new IntersectionObserver(
    entries => {
      if (!entries.at(-1).isIntersecting) return;
      happyOwl.owl.play('jump');
      celebrate.disconnect();
    },
    { threshold: 0.8 },
  );
  if (app.contains(happyOwl)) celebrate.observe(happyOwl);
};
