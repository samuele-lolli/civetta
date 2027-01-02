// Everybody enters with a personal code, made in the owner's browser. The code opens a private key, which the site
// carries locked; the private key opens the day's pass. The counterpart of this file is src/crypto.ts.
const { subtle } = crypto;
const CURVE = { name: 'ECDH', namedCurve: 'P-384' };
const IV_LENGTH = 12;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
export const toBytes = text => encoder.encode(text);
export const toText = bytes => decoder.decode(bytes);

export const fromBase64 = text =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), character => character.charCodeAt(0));
/** Standard base64, in blocks: long arrays would overflow the call stack. */
export const toBase64 = bytes => {
  let binary = '';
  for (let from = 0; from < bytes.length; from += 8192)
    binary += String.fromCharCode(...bytes.subarray(from, from + 8192));
  return btoa(binary);
};
export const toBase64Url = bytes => toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const importKey = (bytes, uses = ['decrypt']) => subtle.importKey('raw', bytes, 'AES-GCM', false, uses);

export const decrypt = async (key, sealed, name) => {
  const algorithm = { name: 'AES-GCM', iv: sealed.subarray(0, IV_LENGTH), additionalData: toBytes(name) };
  return new Uint8Array(await subtle.decrypt(algorithm, key, sealed.subarray(IV_LENGTH)));
};
export const encrypt = async (key, data, name) => {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const sealed = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: toBytes(name) }, key, data);
  const output = new Uint8Array(IV_LENGTH + sealed.byteLength);
  output.set(iv);
  output.set(new Uint8Array(sealed), IV_LENGTH);
  return output;
};

const through = async (bytes, transform) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());
export const pack = value => through(toBytes(JSON.stringify(value)), new CompressionStream('gzip'));
export const unpack = async bytes => JSON.parse(toText(await through(bytes, new DecompressionStream('gzip'))));

// ---- the personal code: 20 characters, 100 random bits. No letters that look like digits.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE = new RegExp(`^[${ALPHABET}]{20}$`);
const newCode = () => cleanCode(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(20)).map(toLetter)));
const toLetter = byte => ALPHABET.charCodeAt(byte % 32);

/** The code as it is shown, "K7QM-2XPA-…", from whatever was typed or pasted, even a whole link. Null if it is not one. */
export const cleanCode = text => {
  const letters = text.split('/entra/').pop().toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
  const code = letters.replace(/[^0-9A-Z]/g, '');
  return CODE.test(code) ? code.match(/.{4}/g).join('-') : null;
};
const codeKey = async code =>
  subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: toBytes('civetta'), info: toBytes('code') },
    await subtle.importKey('raw', toBytes(code), 'HKDF', false, ['deriveKey']),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );

// ---- the locked key: the private number (48 bytes) followed by the public point (97 bytes)
const NUMBER = 48;
const LOCKED = 'locked';

/**
 * A new personal access. "key" and "locked" go through GitHub and hold no secret; "code" only travels in the personal
 * link.
 */
export const newAccess = async () => {
  const code = newCode();
  const pair = await subtle.generateKey(CURVE, true, ['deriveBits']);
  const point = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const { d } = await subtle.exportKey('jwk', pair.privateKey);
  const content = new Uint8Array([...fromBase64(d), ...point]);
  return {
    code,
    key: toBase64Url(point),
    locked: toBase64Url(await encrypt(await codeKey(code), content, LOCKED)),
  };
};

const readLocked = async content => {
  const part = (from, to) => toBase64Url(content.subarray(from, to));
  const x = part(NUMBER + 1, 2 * NUMBER + 1);
  const y = part(2 * NUMBER + 1, 3 * NUMBER + 1);
  const jwk = { kty: 'EC', crv: CURVE.namedCurve, d: part(0, NUMBER), x, y };
  return { privateKey: await subtle.importKey('jwk', jwk, CURVE, false, ['deriveBits']), publicKey: part(NUMBER) };
};

/** Tries a key on every sealed box: the others belong to somebody else, or are fake. */
const openOne = async (key, boxes, name) => {
  for (const sealed of boxes)
    try {
      return await decrypt(key, fromBase64(sealed), name);
    } catch {
      /* not this one */
    }
  return null;
};

/** The key of today's pass: this reader and whoever publishes compute it separately, and get the same result. */
const sharedKey = async ({ privateKey, publicKey }, gate) => {
  const other = await subtle.importKey('raw', fromBase64(gate.throwaway), CURVE, false, []);
  const secret = await subtle.deriveBits({ name: 'ECDH', public: other }, privateKey, 256);
  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toBytes('civetta'),
      info: toBytes(`gate:${gate.id}:${gate.throwaway}:${publicKey}`),
    },
    await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']),
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
};

/** What a code opens today. Null when it was never approved, or was revoked. */
export const openGate = async (gate, code) => {
  const content = await openOne(await codeKey(code), gate.locked, LOCKED);
  if (!content) return null;
  const pass = await openOne(await sharedKey(await readLocked(content), gate), gate.passes, 'gate');
  return pass && JSON.parse(toText(pass));
};
