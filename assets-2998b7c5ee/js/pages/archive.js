// The archive: past editions and saved stories, with a single search.
import { el } from '../dom.js';
import { count, formatDay, plain, shortDay, today, TOPIC_MEANINGS, TOPICS } from '../format.js';
import { notify, owlCanvas, showPage } from '../layout.js';
import { importSaved, isSaved, onSavedChange, savedStories, syncLine, unsave } from '../saved.js';
import { allStories, session } from '../session.js';
import { archiveSearch as search, minutesCount, row, storiesCount, topicsOf } from '../stories.js';

const MAX_RESULTS = 100;
/** With fewer saved stories than this the topics are only in the way. */
const ENOUGH_TO_FILTER = 8;
let refresh = null;
onSavedChange(() => location.hash.startsWith('#/archivio') && refresh?.());

const emptyState = (title, ...text) => el('div', { class: 'empty' }, el('h2', {}, title), el('p', {}, text));

/** An index entry for a saved story whose edition no longer contains it. */
const entryFromCopy = (id, copy) => ({
  id,
  title: copy.title,
  date: copy.date,
  topic: '',
  companies: [],
  sourceNames: copy.source ? [copy.source] : [],
  text: copy.text || '',
  original: copy.url && { url: copy.url, name: copy.source, type: copy.type },
});
const searchable = entry => ({
  entry,
  words: plain(
    [
      entry.title,
      entry.text,
      ...topicsOf(entry).map(topic => TOPICS[topic]),
      ...entry.companies,
      ...entry.sourceNames,
    ].join(' '),
  ),
});

const dayCard = (edition, all) => {
  const stories = all.filter(entry => entry.date === edition.date);
  const featured = stories.filter(entry => entry.featured);
  const shown = (featured.length ? featured : stories).slice(0, 3);
  return el(
    'a',
    { class: 'day cut', href: `#/edizione/${edition.date}` },
    el('b', {}, shortDay(edition.date)),
    el(
      'ul',
      {},
      shown.map(entry => el('li', {}, entry.title)),
    ),
    el('small', {}, `${storiesCount(edition.count)}, ${minutesCount(edition.minutes)}`),
  );
};

const pastEditions = (past, all) => {
  if (!past.length)
    return [
      emptyState(
        'Per ora c’è solo l’edizione di oggi',
        'La trovi in ',
        el('a', { href: '#/' }, 'Oggi'),
        '. Da domani ogni edizione passata resta qui, e puoi ritrovarne le notizie cercando una parola.',
      ),
    ];
  const months = [...new Set(past.map(edition => edition.date.slice(0, 7)))];
  return months.flatMap(month => [
    el('h2', {}, formatDay(`${month}-01`, { month: 'long', year: 'numeric' })),
    el(
      'div',
      { class: 'days' },
      past.filter(edition => edition.date.startsWith(month)).map(edition => dayCard(edition, all)),
    ),
  ]);
};

// ---- spare copy: the site already keeps everything, this is for those who want a file of their own
const BACKUP = 'civetta-backup';

const downloadBackup = async () => {
  const saved = Object.fromEntries(savedStories());
  const archive = (await allStories()).map(({ id, date, title, text, original }) => ({
    id,
    date,
    title,
    text,
    original,
  }));
  const content = JSON.stringify(
    { type: BACKUP, version: 1, createdAt: new Date().toISOString(), saved, archive },
    null,
    1,
  );
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `civetta-${today()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  notify('Copia scaricata.', 'nod');
};
const restoreBackup = async file => {
  try {
    const backup = JSON.parse(await file.text());
    if (backup.type !== BACKUP) throw new Error('not a backup');
    const added = importSaved(backup.saved);
    refresh?.();
    notify(added ? `${count(added, 'notizia ripresa', 'notizie riprese')}.` : 'C’erano già tutte.', 'jump');
  } catch {
    notify('Questo file non è una copia di Civetta.', 'shake');
  }
};
const backupSection = () => {
  const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  input.addEventListener('change', () => {
    if (input.files[0]) restoreBackup(input.files[0]);
    input.value = '';
  });
  return el(
    'details',
    { class: 'backup' },
    el('summary', {}, 'Copia di riserva'),
    el(
      'p',
      {},
      'Di solito non serve: l’archivio è sempre sul sito. Se vuoi una copia tua, il file contiene le salvate e tutto l’archivio. Le salvate puoi riprenderle da qui.',
    ),
    el(
      'p',
      { class: 'actions' },
      el('button', { type: 'button', onClick: downloadBackup }, 'Scarica una copia'),
      el('button', { type: 'button', onClick: () => input.click() }, 'Riprendi da una copia'),
      input,
    ),
  );
};

/** "showSaved" opens the second tab. */
export const archivePage = async showSaved => {
  const all = await allStories();
  const byId = new Map(all.map(entry => [entry.id, entry]));
  const everything = all.map(searchable);
  const past = session.summary.editions.slice(1);

  const owl = owlCanvas();
  const results = el('section', {});
  /** How many were found: outside the list, which would be read aloud whole at every letter. */
  const summary = el('p', { class: 'hint', role: 'status' });
  const tabs = el('div', { class: 'modes', role: 'group', 'aria-label': 'Che cosa vedere' });
  const topics = el('div', { class: 'choices', role: 'group', 'aria-label': 'Filtra per argomento' });
  const meaning = el('p', { class: 'hint' });
  const input = el('input', { type: 'search', 'aria-label': 'Cerca nell’archivio', value: search.text });
  input.placeholder = showSaved ? 'Cerca tra le salvate' : 'Cerca in tutte le edizioni';

  const tab = (label, amount, path, active) =>
    el('a', { href: path, 'aria-current': active && 'page' }, label, el('small', {}, String(amount)));
  const topicButton = ([topic, label], index) => {
    const onClick = () => {
      search.topic = search.topic === topic ? '' : topic;
      render();
      topics.children[index].focus({ preventScroll: true });
    };
    const pressed = String(search.topic === topic);
    const amount = matching(topic).length;
    const attributes = { type: 'button', class: 'compact', 'aria-pressed': pressed, onClick };
    return el(
      'button',
      { ...attributes, disabled: !amount && search.topic !== topic },
      label,
      el('small', {}, String(amount)),
    );
  };
  const removeButton = entry => {
    const onClick = () => {
      const place = [...results.querySelectorAll('.row button')].indexOf(button);
      unsave(entry.id);
      render();
      const left = results.querySelectorAll('.row button');
      (left[Math.min(place, left.length - 1)] || input).focus({ preventScroll: true });
      notify('Tolta dalle salvate.', 'nod');
    };
    const button = el(
      'button',
      { type: 'button', class: 'compact', 'aria-label': `Togli dalle salvate: ${entry.title}`, onClick },
      'Togli',
    );
    return button;
  };

  /** What matches the words typed, under one topic or under any. */
  const matching = topic => {
    const words = plain(search.text).split(/\s+/).filter(Boolean);
    const candidates = showSaved
      ? savedStories()
          .map(([id, copy]) => searchable(byId.get(id) || entryFromCopy(id, copy)))
          .sort((a, b) => b.entry.date.localeCompare(a.entry.date))
      : everything;
    return candidates
      .filter(
        ({ entry, words: text }) =>
          (!topic || topicsOf(entry).includes(topic)) && words.every(word => text.includes(word)),
      )
      .map(({ entry }) => entry);
  };
  const resultRows = () => {
    const entries = matching(search.topic);
    if (!entries.length) owl.owl.play('shake');
    summary.textContent = !entries.length
      ? 'Nessuna notizia trovata. Prova con meno parole o togli l’argomento.'
      : storiesCount(entries.length) + (entries.length > MAX_RESULTS ? `: ecco le ${MAX_RESULTS} più recenti` : '');
    return entries
      .slice(0, MAX_RESULTS)
      .map(entry => row(entry, showSaved && isSaved(entry.id) && removeButton(entry)));
  };
  const render = () => {
    const saved = savedStories().length;
    tabs.replaceChildren(
      tab('Edizioni passate', past.length, '#/archivio', !showSaved),
      tab('Salvate', saved, '#/archivio/salvate', showSaved),
    );
    const canFilter = !showSaved || saved >= ENOUGH_TO_FILTER || search.topic;
    topics.replaceChildren(...(canFilter ? Object.entries(TOPICS).map(topicButton) : []));
    meaning.textContent = !canFilter
      ? ''
      : search.topic
        ? TOPIC_MEANINGS[search.topic]
        : 'Tocca un argomento per vedere solo le sue notizie. Una notizia può stare in più argomenti.';

    summary.textContent = '';
    const searching = search.text.trim() || search.topic;
    if (showSaved && !saved)
      results.replaceChildren(
        emptyState('Non hai ancora salvato niente', 'Tocca il segnalibro accanto a una notizia: la ritrovi qui.'),
        syncLine(),
      );
    else if (showSaved) results.replaceChildren(...resultRows(), syncLine());
    else results.replaceChildren(...(searching ? resultRows() : pastEditions(past, all)));
  };
  input.addEventListener('input', () => {
    search.text = input.value;
    owl.owl.play('search');
    render();
  });
  refresh = render;
  render();

  const intro = el('p', {}, 'Le edizioni dei giorni scorsi e le notizie che hai salvato.');
  showPage(
    'archive',
    showSaved ? 'Salvate' : 'Archivio',
    el('div', { class: 'with-owl' }, el('div', {}, el('h1', {}, 'Archivio'), intro), owl),
    el('div', { class: 'search' }, tabs, input, topics, meaning, summary),
    results,
    backupSection(),
  );
};
