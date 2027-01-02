/*
 * Entrada. O Firebase cuida de Google, e-mail e senha; aqui a página troca o token dele por uma sessão do Bismuto
 * (cookie que o JavaScript não lê) e já sai do Firebase. No app de computador, o Google entra pelo navegador, com um código.
 * O site do Pages (pasta conta) usa só a parte de criar conta: ele não fala com nenhum servidor do Bismuto.
 */
const BzAuth = (() => {
  const el = $('#gate');
  let cfg = null;
  let auth = null; // Firebase Auth
  let F = null;
  let invite = null; // { code, by }
  let pend = null; // entrou no Firebase, falta criar o perfil: { name, verified, open }
  const script = (src) => new Promise((ok, no) => { const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => no(new Error('Não consegui carregar o login. Confira a internet')) }); document.head.append(s); });
  async function firebase() {
    if (auth) return auth;
    if (!window.Firebase) await script('/vendor/firebase.js');
    F = window.Firebase;
    auth = F.initializeAuth(F.initializeApp(cfg.firebase), { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence], popupRedirectResolver: F.browserPopupRedirectResolver });
    auth.languageCode = 'pt-BR';
    if (cfg.emulator) F.connectAuthEmulator(auth, 'http://' + cfg.emulator, { disableWarnings: true });
    return auth;
  }
  const WHY = {
    'auth/invalid-credential': 'E-mail ou senha errados', 'auth/wrong-password': 'E-mail ou senha errados', 'auth/user-not-found': 'E-mail ou senha errados', 'auth/invalid-email': 'Esse e-mail não parece certo',
    'auth/email-already-in-use': 'Já tem uma conta com esse e-mail. Entre com ela', 'auth/weak-password': 'A senha precisa de pelo menos 8 caracteres', 'auth/password-does-not-meet-requirements': 'Escolha uma senha mais forte, com letras e números',
    'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere e tente de novo', 'auth/network-request-failed': 'Sem conexão com o login. Confira a internet', 'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo',
    'auth/user-disabled': 'Esta conta foi desativada', 'auth/unauthorized-domain': 'Este endereço ainda não foi liberado no Firebase. Avise quem administra', 'auth/operation-not-allowed': 'Esse jeito de entrar não está ligado no Firebase. Avise quem administra',
    'auth/configuration-not-found': 'O login ainda não foi ligado no Firebase. Avise quem administra',
    'auth/account-exists-with-different-credential': 'Esse e-mail já entra de outro jeito. Use o Google ou a senha', 'auth/requires-recent-login': 'Entre de novo pra confirmar que é você',
  };
  const quiet = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];
  const explain = (e) => (e.code && String(e.code).startsWith('auth/') ? WHY[e.code] || 'O login falhou. Tente de novo' : e.message);
  const wrong = (e) => { if (!quiet.includes(e.code)) say(explain(e)); };
  function say(text, ok = false) { const o = $('.g-msg', el); if (o) { o.textContent = text; o.classList.toggle('ok', ok); } else if (text) saveChip(text, 'err', 5000); }

  // ---------- telas ----------
  function frame(html, side = true) {
    el.innerHTML = `<div class="g-side">${facets('brasilianite', 7, 9)}<div class="g-hero"><img src="/images/logo.png" data-logo alt="" width="150" height="150" /><h1>Bismuto</h1><p>Um lugar pra publicar, conversar e ver de perto quem importa.</p></div></div>
      <div class="g-main"><div class="g-box">${html}</div>${foot()}</div>`;
    el.classList.toggle('solo', !side);
    el.classList.remove('hidden');
    BzMotion.away($('#boot'));
    $('#app').classList.add('hidden');
    BzMotion.swap($('.g-box', el), { y: 12, ms: 280 });
    applyLook();
    eyes(el);
    const f = $('input:not([type=hidden])', el);
    if (f && matchMedia('(hover: hover)').matches) f.focus();
  }
  const foot = () => `<footer class="by"><a href="https://brasilianite.pages.dev/" target="_blank" rel="noreferrer">feito pela Brasilianite</a><a href="https://www.instagram.com/brasilianite.br/" target="_blank" rel="noreferrer">${I.insta}@brasilianite.br</a></footer>`;
  const guest = () => (invite ? `<div class="g-inv">${I.invite}<span>${invite.by ? `<b>${esc(invite.by.name)}</b> te chamou pro Bismuto` : 'Seu convite está valendo'}</span></div>` : '');
  const google = `<button type="button" class="ghost g-goo" data-google>${I.google}Continuar com o Google</button>`;
  const pass = (label, auto) => `<label>${label}<span class="pw"><input type="password" name="pass" autocomplete="${auto}" minlength="${auto === 'new-password' ? 8 : 1}" required /><button type="button" class="eye" data-eye></button></span></label>`;
  function login(mail = '') {
    const saved = store.get('login', null); // só no navegador: o e-mail de quem pediu pra lembrar
    frame(`${guest()}<h2>Entrar</h2>${google}<div class="or"><span>ou</span></div>
      <form data-f="login" novalidate><label>E-mail<input type="email" name="mail" autocomplete="username" value="${esc(mail || saved?.mail || '')}" required /></label>${pass('Senha', 'current-password')}
        <label class="inline sw-row"><span>Lembrar minhas credenciais<small>${bz.native ? `Ficam cifradas neste ${bz.native.mobile ? 'celular' : 'computador'}` : 'O navegador guarda a senha'}</small></span><input type="checkbox" class="sw" name="keep" ${saved ? 'checked' : ''} /></label><div class="g-msg" role="alert"></div><button>Entrar</button></form>
      <div class="g-links"><button type="button" class="link" data-to="forgot">Esqueci a senha</button><button type="button" class="link" data-to="create">Criar conta com e-mail</button></div>${bz.native || cfg.site ? '' : `<div class="g-apps"><span>Baixar o app</span>${appLinks('btn small ghost')}</div>`}`);
    if (!mail) recall($('form', el));
  }
  /** Preenche com o que a pessoa pediu pra lembrar. */
  async function recall(f) {
    let l = null;
    try {
      if (bz.native) l = await bz.native.login?.();
      else if (store.get('login', null) && window.PasswordCredential) { const c = await navigator.credentials.get({ password: true, mediation: 'optional' }); l = c && { mail: c.id, pass: c.password }; }
    } catch { /* a pessoa escreve */ }
    if (!l || !f.isConnected || f.pass.value) return;
    f.mail.value = l.mail;
    f.pass.value = l.pass;
    f.keep.checked = true;
    $('button:not([type])', f).focus();
  }
  /** Guarda ou esquece, depois que a senha funcionou. */
  async function remember(on, mail, pass) {
    if (bz.native) return bz.native.remember?.(on ? { mail, pass } : null);
    store.set('login', on ? { mail } : null);
    try {
      if (on && window.PasswordCredential) await navigator.credentials.store(new PasswordCredential({ id: mail, password: pass, name: 'Bismuto' }));
      else if (!on) await navigator.credentials?.preventSilentAccess?.();
    } catch { /* o navegador não guarda por aqui: ele mesmo pergunta */ }
  }
  function create(mail = '') {
    frame(`${guest()}<h2>Criar conta</h2>${google}<div class="or"><span>ou</span></div>
      <form data-f="create" novalidate><label>E-mail<input type="email" name="mail" autocomplete="email" value="${esc(mail)}" required /></label>${pass('Senha (8 caracteres ou mais)', 'new-password')}<div class="g-msg" role="alert"></div><button>Continuar</button></form>
      <div class="g-links">${cfg.site ? '<span class="muted">Já tem conta? É só entrar no app.</span>' : '<button type="button" class="link" data-to="login">Já tenho conta</button>'}</div>`);
  }
  // ---------- site de criar conta ----------
  function password() {
    frame(`<h2>Crie uma senha</h2><p class="muted">O app do Bismuto entra com o seu e-mail, <b>${esc(auth.currentUser.email)}</b>, e esta senha.</p><form data-f="password" novalidate>${pass('Senha (8 caracteres ou mais)', 'new-password')}<div class="g-msg" role="alert"></div><button>Criar conta</button></form><div class="g-links"><button type="button" class="link" data-other>Usar outra conta</button></div>`);
  }
  async function made() {
    const u = auth.currentUser;
    if (!u.providerData.some((p) => p.providerId === 'password')) return password();
    const mail = u.email;
    await F.signOut(auth).catch(() => {});
    frame(`<span class="g-ic">${I.check}</span><h2>Conta criada</h2><ol class="know"><li>Peça o <b>link de convite</b> pra quem te chamou. Ele muda de pessoa pra pessoa.</li><li>Abra o link no navegador, ou baixe o app e cole o link nele.</li><li>Entre com <b>${esc(mail)}</b> e a senha que você acabou de criar.</li></ol><a class="btn" href="${cfg.download}" rel="noreferrer">${I.device}Baixar o app pro Windows</a>`);
  }
  function forgot(mail = '') {
    frame(`<h2>Esqueci a senha</h2><p class="muted">Mando um link pro seu e-mail pra você criar outra.</p><form data-f="forgot" novalidate><label>E-mail<input type="email" name="mail" autocomplete="email" value="${esc(mail)}" required /></label><div class="g-msg" role="alert"></div><button>Mandar link</button></form><div class="g-links"><button type="button" class="link" data-to="login">Voltar</button></div>`);
  }
  function verify() {
    const mail = auth.currentUser?.email || '';
    frame(`<span class="g-ic">${I.send}</span><h2>Confirme seu e-mail</h2><p class="muted">Mandei um link pra <b>${esc(mail)}</b>. Abra, confirme e volte aqui. Se não achar, olhe no spam.</p><div class="g-msg" role="alert"></div><button type="button" data-checked>Já confirmei</button><div class="g-links"><button type="button" class="link" data-resend>Mandar de novo</button><button type="button" class="link" data-other>Usar outro e-mail</button></div>`);
  }
  function profile() {
    const base = (pend.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 20);
    if (!invite && !pend.open) {
      return frame(`<span class="g-ic">${I.lock}</span><h2>Só entra com convite</h2><p class="muted">${pend.empty ? 'Esta é a primeira conta, a que administra. O convite dela está na janela onde o Bismuto foi ligado.' : 'Peça um link pra quem já está no Bismuto. Se você já recebeu, cole aqui.'}</p><form data-f="invite" novalidate><label>Link ou código do convite<input name="code" autocomplete="off" required /></label><div class="g-msg" role="alert"></div><button>Usar convite</button></form><div class="g-links"><button type="button" class="link" data-other>Entrar com outra conta</button></div>`);
    }
    frame(`${guest()}<h2>Como você quer aparecer?</h2><form data-f="profile" novalidate><label>Nome<input name="name" maxlength="40" autocomplete="name" value="${esc(pend.name || '')}" required /></label>
      <label>Seu @<span class="at-in"><i>@</i><input name="handle" maxlength="20" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(base.length >= 3 ? base : '')}" required /></span><span class="hint muted" data-hh>Letras sem acento, números, ponto e _</span></label><div class="g-msg" role="alert"></div><button>Entrar no Bismuto</button></form><div class="g-links"><button type="button" class="link" data-other>Usar outra conta</button></div>`);
    BzPeople.handleCheck($('[name=handle]', el), $('[data-hh]', el));
    $('[name=handle]', el).dispatchEvent(new Event('input'));
  }
  function setup() {
    frame(`<span class="g-ic">${I.gear}</span><h2>Falta ligar o Firebase</h2><p class="muted">O login do Bismuto usa o Firebase, que é de graça. Quem hospeda precisa criar um projeto e colar os dados no arquivo <code>bismuto.config.json</code>. O passo a passo está no README.</p><button type="button" class="ghost" data-again>${I.update}Já coloquei, conferir</button>`);
  }

  // ---------- do Firebase pro Bismuto ----------
  async function session() {
    if (cfg.site) return made();
    const idToken = await auth.currentUser.getIdToken(true);
    const r = await api('POST', 'session', { idToken });
    if (r.me) return done(r.me);
    pend = { ...r, empty: cfg.empty };
    if (!invite && r.open && !r.verified) { await F.sendEmailVerification(auth.currentUser).catch(() => {}); return verify(); }
    profile();
  }
  async function done(me) {
    pend = null;
    if (auth) F.signOut(auth).catch(() => {});
    store.set('invite', null);
    invite = null;
    el.classList.add('hidden');
    el.innerHTML = '';
    await BzApp.enter(me);
  }
  async function useInvite(raw) {
    const code = String(raw).trim().split(/[/?#]/).filter(Boolean).pop() || '';
    const r = code ? await api('GET', 'invite/' + encodeURIComponent(code)).catch(() => ({ ok: false })) : { ok: false };
    invite = r.ok ? { code, by: r.by } : null;
    store.set('invite', invite && code);
    return !!invite;
  }
  el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const k = f.dataset.f;
    const b = $('button:not([type])', f);
    say('');
    if (!f.checkValidity()) { const i = $(':invalid', f); i.focus(); return say(i.type === 'email' ? 'Escreva seu e-mail' : i.name === 'pass' ? (k === 'create' ? 'A senha precisa de pelo menos 8 caracteres' : 'Escreva sua senha') : 'Falta preencher este campo'); }
    b.disabled = true;
    try {
      if (k === 'invite') { if (!(await useInvite(f.code.value))) throw new Error('Esse convite venceu ou já foi usado'); return profile(); }
      if (k === 'profile') { const r = await api('POST', 'signup', { idToken: await auth.currentUser.getIdToken(true), handle: f.handle.value, name: f.name.value || f.elements.name.value, invite: invite ? invite.code : '' }).catch((x) => { if (x.code === 'verify') { F.sendEmailVerification(auth.currentUser).catch(() => {}); verify(); } if (x.code === 'invite') { invite = null; pend.open = false; profile(); } throw x; }); return await done(r.me); }
      if (k === 'password') { await F.updatePassword(auth.currentUser, f.pass.value); await auth.currentUser.reload(); return await made(); }
      await firebase();
      const mail = f.mail.value.trim();
      if (k === 'forgot') { await F.sendPasswordResetEmail(auth, mail).catch((x) => { if (x.code !== 'auth/user-not-found') throw x; }); return say('Se esse e-mail tiver conta, o link já está chegando', true); }
      if (k === 'login') { await F.signInWithEmailAndPassword(auth, mail, f.pass.value); remember(f.keep.checked, mail, f.pass.value); }
      if (k === 'create') await F.createUserWithEmailAndPassword(auth, mail, f.pass.value);
      await session();
    } catch (x) { wrong(x); } finally { b.disabled = false; }
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const mail = $('[name=mail]', el)?.value || '';
    if (b.dataset.to === 'create' && bz.native && cfg.signup) return void window.open(cfg.signup.replace(/\/+$/, '') + '/criar-conta');
    if (b.dataset.to) clearInterval(poll);
    if (b.dataset.to) return ({ login, create, forgot })[b.dataset.to](mail);
    if (b.dataset.google !== undefined && !cfg.site && bz.native) return app(); // o Google não aceita entrar por dentro de um app
    if (b.dataset.google !== undefined) {
      say('');
      b.disabled = true;
      try { await firebase(); const g = new F.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); await F.signInWithPopup(auth, g); await session(); } catch (x) { wrong(x); } finally { b.disabled = false; }
    }
    if (b.dataset.checked !== undefined) { b.disabled = true; try { await auth.currentUser.reload(); if (auth.currentUser.emailVerified) await session(); else say('Ainda não apareceu a confirmação. Abra o link do e-mail'); } catch (x) { wrong(x); } finally { b.disabled = false; } }
    if (b.dataset.resend !== undefined) { try { await F.sendEmailVerification(auth.currentUser); say('Mandei de novo', true); } catch (x) { wrong(x); } }
    if (b.dataset.other !== undefined) { await F.signOut(auth).catch(() => {}); login(); }
    if (b.dataset.again !== undefined) location.reload();
    if (b.dataset.app !== undefined) app();
  });

  // ---------- app de computador ----------
  let poll = null;
  async function app() {
    clearInterval(poll);
    let d;
    try { d = await api('POST', 'device'); } catch (e) { frame(`<h2>Entrar</h2><p class="muted">${esc(e.message)}</p><button type="button" data-app>Tentar de novo</button>`); return; }
    const url = `${cfg.at || location.origin}/entrar-no-app?c=${d.code}`;
    frame(`<h2>Entrar pelo navegador</h2><p class="muted">Abri uma página no seu navegador. Entre por lá e confira se o código é este:</p><div class="g-code">${esc(d.code)}</div><button type="button" data-open>${I.globe}Abrir de novo</button><div class="g-links"><button type="button" class="link" data-to="login">Entrar com e-mail e senha</button></div>`);
    $('[data-open]', el).onclick = () => window.open(url);
    window.open(url);
    poll = setInterval(async () => {
      try { const r = await api('POST', 'device/take', { secret: d.secret }); if (r.me) { clearInterval(poll); done(r.me); } } catch (e) { clearInterval(poll); if (e.status === 410) app(); }
    }, 2000);
  }
  /** /entrar-no-app no navegador: libera o app que mostrou o código. */
  function approve(code) {
    const dlg = sheet(`${sheetTop('Entrar no app')}<p>O app do Bismuto pediu pra entrar como <b>@${esc(S.me.handle)}</b>. O código que aparece nele é este?</p><div class="g-code">${esc(code)}</div><p class="muted">Se você não abriu o app agora, não libere.</p><div class="foot"><button value="no" class="ghost">Não fui eu</button><button type="button" data-ok>É esse, liberar</button></div>`);
    $('[data-ok]', dlg).onclick = (e) => busy(e.target, async () => { await api('POST', 'device/approve', { code }); dlg.close(); swal({ icon: 'success', title: 'Pronto', html: 'Pode voltar pro app.', confirm: 'Ok', cancel: '' }); });
  }

  /** Confirma que é a pessoa de verdade antes de excluir a conta. Devolve um token novo do Firebase. */
  async function again() {
    await firebase();
    return new Promise((ok) => {
      let token = null;
      const dlg = sheet(`${sheetTop('Confirme que é você')}${bz.native ? '' : `<button type="button" class="ghost g-goo" data-g>${I.google}Confirmar com o Google</button><div class="or"><span>ou</span></div>`}<label>E-mail<input type="email" name="mail" autocomplete="email" value="${esc(S.me.email || '')}" /></label>${pass('Senha', 'current-password')}<div class="g-msg err" role="alert"></div><div class="foot"><button value="no" class="ghost">Cancelar</button><button type="button" data-ok>Confirmar</button></div>`, { onclose: () => ok(token) });
      eyes(dlg);
      const f = $('form', dlg);
      const go2 = (btn, fn) => async () => { btn.disabled = true; $('.g-msg', dlg).textContent = ''; try { await fn(); token = await auth.currentUser.getIdToken(true); dlg.close(); } catch (e) { if (!quiet.includes(e.code)) $('.g-msg', dlg).textContent = explain(e); } finally { btn.disabled = false; } };
      if ($('[data-g]', dlg)) $('[data-g]', dlg).onclick = go2($('[data-g]', dlg), () => F.signInWithPopup(auth, new F.GoogleAuthProvider()));
      $('[data-ok]', dlg).onclick = go2($('[data-ok]', dlg), () => F.signInWithEmailAndPassword(auth, f.mail.value.trim(), f.pass.value));
    });
  }
  /** Tira a conta também do Firebase, logo depois de `again`. */
  const erase = async () => { if (auth && auth.currentUser) await F.deleteUser(auth.currentUser).catch(() => {}); };
  const reset = async () => { await firebase(); return F.sendPasswordResetEmail(auth, S.me.email).catch((e) => { throw new Error(explain(e)); }); };

  async function show(config, msg = '') {
    cfg = config || cfg;
    if (cfg.site) return create();
    const m = /^\/convite\/([\w-]+)/.exec(location.pathname);
    const code = m ? m[1] : store.get('invite');
    if (!cfg.ready) return setup();
    if (code && !(await useInvite(code)) && m) msg ||= 'Esse convite venceu ou já foi usado. Peça outro pra quem te chamou';
    if (invite && !bz.native) create(); else login();
    if (msg) say(msg);
  }
  return { show, approve, again, erase, reset, foot };
})();
