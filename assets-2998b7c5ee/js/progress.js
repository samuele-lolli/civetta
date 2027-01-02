// How far the reader has got in an edition. It stays in this browser.
import { readLocal, writeLocal } from './storage.js';

export const SEEN = 'civetta-seen';
/** About a month of stories. */
const REMEMBERED = 500;

const seen = () => readLocal(SEEN, []);
export const isSeen = id => seen().includes(id);
/** Tells whether it is the first time. */
export const markSeen = id => {
  const ids = seen();
  if (ids.includes(id)) return false;
  writeLocal(SEEN, [...ids, id].slice(-REMEMBERED));
  return true;
};
