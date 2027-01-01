// FW-OTA-010, FW-OTA-011: the update key pair, and the signature the ESP8266 core checks.
// The private key stays outside the checkout, so neither git nor a cleanup of the folder can reach it.
// The public key goes into the firmware, and everyone who builds it makes their own pair.
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// FW_OTA_KEY_DIR names another folder for the private key, for tests and for more than one clock.
export const PRIVATE_KEY_PATH = resolve(process.env.FW_OTA_KEY_DIR || resolve(homedir(), '.clocteck-tube-clock'), 'ota-private-key.pem');
export const PUBLIC_KEY_PATH = process.env.FW_OTA_PUBLIC_KEY || resolve(here, '..', 'tubeclock', 'ota-public-key.pem');

const RSA_BITS = 2048;
/** RSA-2048 signature plus its length as a uint32. */
export const SIGNATURE_BYTES = RSA_BITS / 8 + 4;

const publicPem = (privateKey) => createPublicKey(privateKey).export({ type: 'spki', format: 'pem' });

/** The private key, or null when there is none yet. */
export function loadPrivateKey(path = PRIVATE_KEY_PATH) {
  let pem;
  try {
    pem = readFileSync(path, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength !== RSA_BITS) {
    throw new Error(`${path} is not an RSA-${RSA_BITS} key`);
  }
  return key;
}

/**
 * Makes the private key unless there is one, and writes the public key that belongs to it. An existing
 * private key is never replaced: a clock that trusts it would take no more updates.
 */
export function ensureKeys(privatePath = PRIVATE_KEY_PATH, publicPath = PUBLIC_KEY_PATH) {
  let key = loadPrivateKey(privatePath);
  const created = !key;
  if (!key) {
    key = generateKeyPairSync('rsa', { modulusLength: RSA_BITS }).privateKey;
    mkdirSync(dirname(privatePath), { recursive: true, mode: 0o700 });
    writeFileSync(privatePath, key.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx', mode: 0o600 });
  }
  writeFileSync(publicPath, publicPem(key));
  return { created };
}

/** Whether this firmware image will take the next update signed with `privateKey`. */
export function trustsKey(image, privateKey) {
  return image.includes(Buffer.from(createPublicKey(privateKey).export({ format: 'jwk' }).n, 'base64url'));
}

/** The image as the core wants it: image, RSA PKCS#1 v1.5 signature over SHA-256, signature length. */
export function signImage(image, privateKey) {
  const signature = sign('sha256', image, privateKey);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(signature.length);
  return Buffer.concat([image, signature, length]);
}
