// FW-OTA-011: makes your own key pair for signing updates.
//   npm run fw:keygen
// Safe to run again: it never replaces a private key, and only writes the public key afresh.
import { PRIVATE_KEY_PATH, PUBLIC_KEY_PATH, ensureKeys } from './signing.mjs';

const { created } = ensureKeys();
console.log(`${created ? 'made a new' : 'kept your existing'} private key: ${PRIVATE_KEY_PATH}`);
console.log(`public key for the build: ${PUBLIC_KEY_PATH}`);
if (created) console.log('Back up the private key and share it with nobody. Without it, the next update needs the serial cable.');
