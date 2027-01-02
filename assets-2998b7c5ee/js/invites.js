// The links the owner makes for friends. A code is born in this browser and travels only in the link. GitHub receives
// it closed with a key that only the owner's devices have, so that any of them can send the link again.
import { decrypt, encrypt, fromBase64, importKey, newAccess, toBase64Url, toBytes, toText } from './crypto.js';
import { session } from './session.js';
import { readLocal, writeLocal } from './storage.js';

export const PENDING = 'civetta-pending-links';
/** Ties a closed code to its person: moved to somebody else it does not open. */
const sealOf = key => `invite:${key}`;

export const personalLink = code => `${location.origin + location.pathname}#/entra/${code}`;

/** Links still to be confirmed on GitHub, made in this browser: { name, person, key, locked, sealedCode, code }. */
export const pendingInvites = () => readLocal(PENDING, []);
export const dropInvite = ({ code }) =>
  writeLocal(
    PENDING,
    pendingInvites().filter(invite => invite.code !== code),
  );

/** Makes a link for a new friend, or a new one for somebody already known ("person"). It opens only after GitHub. */
export const createInvite = async ({ name, person }) => {
  const access = await newAccess();
  const key = await importKey(fromBase64(session.invitesKey), ['encrypt']);
  const sealedCode = toBase64Url(await encrypt(key, toBytes(access.code), sealOf(access.key)));
  const others = pendingInvites().filter(invite => !person || invite.person !== person);
  writeLocal(PENDING, [...others, { ...access, sealedCode, name, person }]);
};

/** The link of a friend. Null if the code was not made here, or the master key changed: then a new one is needed. */
export const linkOf = async ({ key, sealedCode }) => {
  try {
    const opener = await importKey(fromBase64(session.invitesKey));
    return personalLink(toText(await decrypt(opener, fromBase64(sealedCode), sealOf(key))));
  } catch {
    return null;
  }
};
