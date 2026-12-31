// Junta em um arquivo só o que a página usa de fora: node tools/vendor.js. O resultado fica no repositório,
// então quem só hospeda o Bismuto não precisa instalar nada disso.
const fs = require('fs');
const path = require('path');
const { build } = require('esbuild');

const out = path.join(__dirname, '..', 'web', 'vendor');
const make = (name, contents, globalName) => build({ stdin: { contents, resolveDir: path.join(__dirname, '..') }, bundle: true, minify: true, format: 'iife', globalName, target: ['chrome111', 'firefox115', 'safari16.4'], legalComments: 'eof', outfile: path.join(out, name) });

/** A rede neural da supressão forte. O pacote traz o wasm escrito dentro do .js: aqui ele sai pra um arquivo próprio, com as licenças. */
async function rnnoise() {
  const dir = path.join(__dirname, '..', 'node_modules', '@shiguredo', 'rnnoise-wasm');
  const b64 = /[A-Za-z0-9+/]{100000,}={0,2}/.exec(fs.readFileSync(path.join(dir, 'dist', 'rnnoise.js'), 'utf8'))[0];
  const wasm = Buffer.from(b64, 'base64');
  if (!WebAssembly.validate(wasm)) throw new Error('rnnoise: wasm inválido');
  fs.writeFileSync(path.join(out, 'rnnoise.wasm'), wasm);
}

Promise.all([
  rnnoise(),
  make('noble.js', `
    export { ed25519, x25519 } from '@noble/curves/ed25519.js';
    export { gcm } from '@noble/ciphers/aes.js';
    export { sha256, sha512 } from '@noble/hashes/sha2.js';
    export { hmac } from '@noble/hashes/hmac.js';
    export { hkdf } from '@noble/hashes/hkdf.js';
    export { pbkdf2Async } from '@noble/hashes/pbkdf2.js';`, 'Noble'),
  make('firebase.js', `
    export { initializeApp } from 'firebase/app';
    export { initializeAuth, connectAuthEmulator, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider,
      signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, signOut, deleteUser,
      reauthenticateWithPopup, reauthenticateWithCredential, EmailAuthProvider, onAuthStateChanged, updatePassword } from 'firebase/auth';`, 'Firebase'),
]).then(() => console.log('web/vendor pronto'), (e) => { console.error(e); process.exit(1); });
