// Links to GitHub with everything already written. The site holds no permission: only the owner's account can confirm.
import { toBase64Url, toBytes } from './crypto.js';

// "name.github.io/civetta/" belongs to the private repository "name/civetta-code"
const repository = () => {
  const owner = location.hostname.split('.')[0];
  const project = location.pathname.split('/')[1] || 'civetta';
  return `${owner}/${project}-code`;
};

const encode = payload => toBase64Url(toBytes(JSON.stringify(payload)));

/** action: add, remove or refresh, which src/access.ts carries out. */
export const requestLink = (title, action, payload) => {
  const body = `Per confermare premi il pulsante verde "Create". Non cambiare la riga qui sotto.\n\ncivetta-${action}.${encode(payload)}`;
  return `https://github.com/${repository()}/issues/new?${new URLSearchParams({ title: `Civetta: ${title}`, body })}`;
};

/** The chapter of the README that explains the alarm clock. */
export const alarmGuide = repo => `https://github.com/${repo}#la-sveglia`;
export const editionWorkflow = repo => `https://github.com/${repo}/actions/workflows/edition.yml`;
/** The list of the secrets: one that exists already is replaced from there. */
export const secretsLink = repo => `https://github.com/${repo}/settings/secrets/actions`;
export const newSecretLink = repo => `https://github.com/${repo}/settings/secrets/actions/new`;
export const newSavedTokenLink = () =>
  `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
    name: 'Civetta salvate',
    description: 'Allinea le notizie salvate di Civetta',
    expires_in: 'none',
    contents: 'write',
  })}`;
