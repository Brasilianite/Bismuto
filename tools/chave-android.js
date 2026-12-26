/*
 * Cria a chave que assina o app Android e mostra o que colocar no GitHub. Rode uma vez só:
 *   npm run chave-android
 * O Android só aceita uma atualização assinada com a mesma chave. Se ela sumir, todo mundo precisa desinstalar o app pra
 * instalar o novo, e com isso perde as chaves das conversas guardadas no celular. Então guarde uma cópia fora deste computador.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const dir = path.join(os.homedir(), '.bismuto-android');
const key = path.join(dir, 'bismuto.jks');
const text = path.join(dir, 'github.txt');
if (fs.existsSync(key)) { console.log(`A chave já existe, em ${dir}. Não mexi nela.\nO que vai pro GitHub está em ${text}`); process.exit(0); }

const exe = process.platform === 'win32' ? 'keytool.exe' : 'keytool';
const places = [process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin', exe), 'C:/Program Files/Android/Android Studio/jbr/bin/keytool.exe', '/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool'];
const tool = places.find((p) => p && fs.existsSync(p)) || exe;
const pass = crypto.randomBytes(24).toString('base64url');
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const r = spawnSync(tool, ['-genkeypair', '-keystore', key, '-storetype', 'PKCS12', '-alias', 'bismuto', '-keyalg', 'RSA', '-keysize', '4096', '-validity', '20000', '-dname', 'CN=Bismuto, O=Brasilianite', '-storepass:env', 'SENHA'], { env: { ...process.env, SENHA: pass }, encoding: 'utf8' });
if (r.status !== 0 || !fs.existsSync(key)) { console.error('Não consegui criar a chave. Precisa do Java, que vem com o Android Studio.\n' + (r.stderr || r.stdout || r.error?.message || '')); process.exit(1); }
fs.writeFileSync(text, `ANDROID_CHAVE\n${fs.readFileSync(key).toString('base64')}\n\nANDROID_CHAVE_SENHA\n${pass}\n`, { mode: 0o600 });
console.log(`Chave criada em ${dir}

1. No GitHub, abra Settings, Secrets and variables, Actions, e clique em New repository secret.
2. Crie dois segredos, com os nomes e os valores que estão em ${text}
3. Copie a pasta ${dir} pra um lugar seguro fora deste computador. Nunca mande ela pra ninguém nem pro git.`);
