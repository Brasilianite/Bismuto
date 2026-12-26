const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { loadConfig } = require('../server/config');

const none = path.join(__dirname, 'nenhum.json');
const dir = path.resolve('/bz');

test('a cópia de segurança fica do lado dos dados, a não ser que escolham outra ou desliguem', () => {
  const load = (env) => loadConfig({ BISMUTO_CONFIG: none, BISMUTO_DATA: path.join(dir, 'data'), ...env });
  assert.equal(load({}).backupDir, path.join(dir, 'backup'));
  assert.equal(load({ BISMUTO_BACKUP: path.join(dir, 'outra') }).backupDir, path.join(dir, 'outra'));
  assert.equal(load({ BISMUTO_BACKUP: 'off' }).backupDir, '');
});
test('a chave dos GIFs vem do ambiente ou do .env', () => {
  assert.equal(loadConfig({ BISMUTO_CONFIG: none, BISMUTO_KLIPY: ' chave-de-teste ' }).klipy, 'chave-de-teste');
  assert.equal(loadConfig({ BISMUTO_CONFIG: none }).klipy, '');
});
