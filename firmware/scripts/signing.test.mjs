// FW-OTA-010, FW-OTA-011: throwaway keys in a temporary folder, never the real ones.
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { SIGNATURE_BYTES, ensureKeys, loadPrivateKey, signImage, trustsKey } from './signing.mjs';

const dir = mkdtempSync(join(tmpdir(), 'tubeclock-signing-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const paths = (name) => [join(dir, name, 'private.pem'), join(dir, `${name}-public.pem`)];

test('keygen makes a pair once and never replaces the private key', () => {
  const [privatePath, publicPath] = paths('a');
  assert.equal(loadPrivateKey(privatePath), null);
  assert.deepEqual(ensureKeys(privatePath, publicPath), { created: true });
  const [privatePem, publicPem] = [readFileSync(privatePath, 'utf8'), readFileSync(publicPath, 'utf8')];
  rmSync(publicPath); // a fresh clone has no public key
  assert.deepEqual(ensureKeys(privatePath, publicPath), { created: false });
  assert.equal(readFileSync(privatePath, 'utf8'), privatePem);
  assert.equal(readFileSync(publicPath, 'utf8'), publicPem);
});

test('a damaged private key is an error, not a reason to make a new one', () => {
  const [privatePath, publicPath] = paths('b');
  ensureKeys(privatePath, publicPath);
  writeFileSync(privatePath, 'damaged');
  assert.throws(() => ensureKeys(privatePath, publicPath));
  assert.equal(readFileSync(privatePath, 'utf8'), 'damaged');
});

test('a signed image is the image, its signature and the signature length', () => {
  const [privatePath, publicPath] = paths('c');
  ensureKeys(privatePath, publicPath);
  const publicKey = createPublicKey(readFileSync(publicPath));
  const image = Buffer.from('an image, any bytes');
  const signed = signImage(image, loadPrivateKey(privatePath));
  assert.equal(signed.length, image.length + SIGNATURE_BYTES);
  assert.equal(signed.readUInt32LE(signed.length - 4), 256);
  assert.deepEqual(signed.subarray(0, image.length), image);
  const signature = signed.subarray(image.length, -4);
  assert.ok(verify('sha256', image, publicKey, signature));
  const changed = Buffer.from(image);
  changed[3] ^= 1;
  assert.ok(!verify('sha256', changed, publicKey, signature));
});

test('only an image holding our public key is trusted to take the next update', () => {
  const [privatePath, publicPath] = paths('d');
  const [otherPrivate, otherPublic] = paths('e');
  ensureKeys(privatePath, publicPath);
  ensureKeys(otherPrivate, otherPublic);
  const key = loadPrivateKey(privatePath);
  // build.sh puts the key's bare modulus in the firmware.
  const modulus = (pem) => Buffer.from(createPublicKey(pem).export({ format: 'jwk' }).n, 'base64url');
  const built = (pem) => Buffer.concat([Buffer.from([0xe9, 1, 3]), modulus(pem), Buffer.alloc(8)]);
  assert.ok(trustsKey(built(readFileSync(publicPath, 'utf8')), key));
  assert.ok(!trustsKey(built(readFileSync(otherPublic, 'utf8')), key));
  assert.ok(!trustsKey(Buffer.alloc(64), key));
});
