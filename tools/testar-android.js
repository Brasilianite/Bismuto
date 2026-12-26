/*
 * Testa a ponte e o ponto de encontro do app Android contra um servidor de verdade, sem precisar de celular.
 *   npm run test:android        precisa do Java 17 ou mais novo e do Android SDK (JAVA_HOME e ANDROID_HOME)
 */
const path = require('path');
const { spawn } = require('child_process');
const { boot } = require('../test/helpers');
const { fake } = require('../test/fake-firebase');
const { createMeeting } = require('../server/ponto');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const f = await fake({ after() {} });
  process.env.FIRESTORE_EMULATOR_HOST = f.host;
  const { app, base, token, join } = await boot({ after() {} });
  await join('ana', app.firstInvite());
  const point = createMeeting({ db: app.db, firebase: { apiKey: 'k', projectId: 'demo' }, authEmulator: f.host, storeEmulator: f.host });
  const sent = async (url, n) => { point.publish(url); while (f.writes < n) await wait(30); };
  await sent('https://um.trycloudflare.com', 1);
  const selado = [...f.docs.values()][0].v.stringValue;
  await sent(base, 2);
  const env = { id: point.id, url: base, store: 'http://' + f.host, card: point.card(), token: token('ana'), selado };
  const win = process.platform === 'win32';
  const dir = path.join(__dirname, '..', 'android');
  const k = spawn(`"${path.join(dir, win ? 'gradlew.bat' : 'gradlew')}" --console=plain :app:testDebugUnitTest --rerun`, { cwd: dir, stdio: 'inherit', shell: true, env: { ...process.env, BISMUTO_TESTE: JSON.stringify(env) } });
  k.on('exit', (c) => process.exit(c ?? 1));
})().catch((e) => { console.error(e); process.exit(1); });
