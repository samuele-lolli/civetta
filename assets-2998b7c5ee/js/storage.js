// What this browser remembers, all in localStorage: the personal access and the reader's marks.
const ACCESS = 'civetta-access';

export const readLocal = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
export const writeLocal = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage not available: the page works all the same */
  }
};
export const removeLocal = (...keys) => {
  try {
    keys.forEach(key => localStorage.removeItem(key));
  } catch {
    /* as above */
  }
};

/**
 * { code, admitted } once inside; { code, key, locked } while the owner has not confirmed a new code yet; null when this
 * browser has no code.
 */
export const loadAccess = () => readLocal(ACCESS, null);
/** Throws when the browser cannot keep it: the reader must know. */
export const saveAccess = access => {
  localStorage.setItem(ACCESS, JSON.stringify(access));
  navigator.storage?.persist?.();
};
export const forgetAccess = () => removeLocal(ACCESS);
