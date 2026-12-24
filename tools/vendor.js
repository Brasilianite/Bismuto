// Junta em um arquivo só o que a página usa de fora: node tools/vendor.js. O resultado fica no repositório,
// então quem só hospeda o Bismuto não precisa instalar nada disso.
const path = require('path');
const { build } = require('esbuild');

const out = path.join(__dirname, '..', 'web', 'vendor');
const make = (name, contents, globalName) => build({ stdin: { contents, resolveDir: path.join(__dirname, '..') }, bundle: true, minify: true, format: 'iife', globalName, target: ['chrome111', 'firefox115', 'safari16.4'], legalComments: 'eof', outfile: path.join(out, name) });

Promise.all([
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
]).then(() => console.log('web/vendor pronto'), () => process.exit(1));
