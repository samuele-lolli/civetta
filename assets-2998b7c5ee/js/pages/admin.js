// The owner's page: how today went, who gets in, and, folded away, what is needed now and then.
import { el, externalLink, scrollBehavior } from '../dom.js';
import { clock, formatTime, money, today } from '../format.js';
import { alarmGuide, editionWorkflow } from '../github.js';
import { notify, pageHeading, showPage } from '../layout.js';
import { openFile, session, waitForGate } from '../session.js';
import { usageSection } from '../usage.js';
import { friendsSection } from './admin/friends.js';
import { renewSection, savedSection } from './admin/keys.js';
import { buttonLink, dayAndMonth, details, line } from './admin/parts.js';

const RUNS_SHOWN = 30;
const DAY = 86_400_000;
// ---- at a glance
const figures = (runs, health) => {
  const { paid, value } = session.summary.machine;
  const published = runs.find(run => run.date === today() && run.outcome === 'published');
  const working = health.filter(source => source.ok).length;
  const figure = (value, text, className) =>
    el('div', { class: 'cut' }, el('b', { class: className }, value), el('span', {}, text));
  return el(
    'div',
    { class: 'figures' },
    published
      ? figure(
          'Uscita',
          `l’edizione di oggi, partita ${published.trigger === 'automatic' ? 'da sola' : 'a mano'} alle ${clock(published.startedAt)}`,
          'ok',
        )
      : figure('Non ancora', 'l’edizione di oggi', 'bad'),
    figure(`${working} su ${health.length}`, 'fonti hanno risposto'),
    paid
      ? figure(money(paid), 'spesi questo mese')
      : figure(money(value), 'il lavoro di questo mese, compreso nell’abbonamento'),
  );
};
/** What deserves attention, in one place. Empty when all is well. */
const alerts = ({ repo, runs, lastAutomaticStart, savedProblem }) => {
  const alert = (...content) => el('p', { class: 'alert' }, content);
  const isAsleep = !lastAutomaticStart || Date.now() - Date.parse(lastAutomaticStart) > 2 * DAY;
  return [
    runs[0]?.outcome === 'failed' && alert(`L’ultimo giro si è fermato: ${runs[0].error}.`),
    isAsleep &&
      alert(
        lastAutomaticStart
          ? `Dal ${dayAndMonth(lastAutomaticStart)} nessuna edizione parte da sola. `
          : 'Nessuna edizione è ancora partita da sola. ',
        externalLink(alarmGuide(repo), {}, 'Controlla la sveglia'),
      ),
    savedProblem && alert(`Le salvate non si allineano: ${savedProblem}.`),
  ];
};

// ---- now and then
const remakeSection = ({ repo, runs, remake }) => {
  const { limits } = session.summary.machine;
  const byHand = runs.filter(run => run.date === today() && run.trigger === 'manual' && run.usage.length).length;
  const title = 'Rifare l’edizione di oggi';
  if (remake.refusal && remake.date === today())
    return details(
      title,
      el('p', {}, `Per oggi non si può più: ${remake.refusal}. Domattina l’edizione esce da sola.`),
    );
  return details(
    title,
    el(
      'p',
      {},
      'Cerca di nuovo le notizie e sostituisce la pagina di oggi, in circa tre minuti. Su GitHub premi Run workflow: si apre un riquadro. Lì dentro premi il pulsante verde, che si chiama allo stesso modo, e parte.',
    ),
    el('p', {}, `Edizioni rifatte oggi: ${byHand}. Il massimo è ${limits.manualPerDay} al giorno.`),
    el('p', { class: 'actions' }, buttonLink(editionWorkflow(repo), 'Apri GitHub')),
  );
};

const runsSection = runs => {
  const outcome = run =>
    `${run.outcome === 'published' ? `Uscita, ${run.trigger === 'automatic' ? 'da sola' : 'a mano'}` : `Fermata: ${run.error}`}. Lavoro dei modelli: ${money(run.dollars)}.`;
  return details(
    'Consumi e ultimi giri',
    usageSection(),
    el(
      'ul',
      { class: 'people' },
      runs
        .slice(0, RUNS_SHOWN)
        .map(run => line(formatTime(run.startedAt), outcome(run), run.outcome === 'published' ? '' : 'bad')),
    ),
  );
};

/** Of the last complete run: the sources that did not answer and the sentences the checks refused. */
const checksSection = ({ health, rejected, dropped }) => {
  const silent = health.filter(source => !source.ok);
  return [
    silent.length > 0 &&
      details(
        `Fonti che non hanno risposto (${silent.length})`,
        el(
          'ul',
          { class: 'people' },
          silent.map(source => line(source.name, source.error)),
        ),
      ),
    rejected.length + dropped.length > 0 &&
      details(
        `Errori fermati dai controlli (${rejected.length + dropped.length})`,
        el(
          'ul',
          { class: 'people' },
          rejected.map(({ text, reason, recovered }) =>
            line(text, `${recovered ? 'Frase corretta' : 'Frase tolta'}: ${reason}`),
          ),
          dropped.map(({ title, reason }) => line(title, `Notizia lasciata fuori: ${reason}`)),
        ),
      ),
  ];
};

/** "restart" opens the site again after a change confirmed on GitHub. */
export const adminPage = async restart => {
  const admin = await openFile('admin', session.adminKey);
  const lastComplete = admin.runs.find(run => run.health.length);
  const problems = alerts(admin).filter(Boolean);
  const isOut = session.summary.editions[0].date === today();
  /** Waits for a change confirmed on GitHub: by default any new publication. "test" may return the message itself. */
  const onChanged = (message, test) => {
    const { id } = session;
    waitForGate(test || (gate => gate.id !== id && message), async found => {
      await restart();
      notify(found, 'nod');
    });
  };
  const friends = el('div', {}, await friendsSection(admin, { redraw, onChanged }));
  async function redraw() {
    friends.replaceChildren(el('div', {}, await friendsSection(admin, { redraw, onChanged })));
    const next = friends.querySelector('.people .btn.primary');
    next?.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
    next?.focus({ preventScroll: true });
  }
  showPage(
    'admin',
    'Gestione',
    pageHeading('Gestione', problems.length ? 'sad' : isOut ? 'happy' : 'waiting'),
    el('p', {}, 'La vedi solo tu.'),
    problems,
    figures(admin.runs, lastComplete?.health || []),
    el('h2', {}, 'Amici'),
    el('p', {}, 'Scrivi il nome, conferma su GitHub e manda il link. Chi lo apre è dentro.'),
    friends,
    savedSection(admin, onChanged),
    el('h2', {}, 'Se ti serve'),
    remakeSection(admin),
    renewSection(admin.repo, onChanged),
    runsSection(admin.runs),
    lastComplete && checksSection(lastComplete),
  );
};
