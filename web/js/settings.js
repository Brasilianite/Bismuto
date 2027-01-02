/* Ajustes da pessoa, em forma de documento com índice e busca, e a administração do Bismuto. */
const BzSettings = (() => {
  // Cada item é um título do documento: [nome, palavras que também acham ele na busca, quando aparece]
  const web = () => ('Notification' in window ? Notification.permission : 'none');
  const TABS = [
    ['conta', 'Conta', {
      perfil: ['Perfil', 'nome foto capa arroba bio editar link'],
      recado: ['Recado', 'status frase humor'],
      senha: ['Senha', 'trocar entrar email login'],
      aparelhos: ['Aparelhos conectados', 'sessão celular computador encerrar navegador'],
      convidar: ['Convidar', 'convite link amigos chamar'],
      app: ['Aplicativo', 'windows android celular computador apk trocar endereço baixar instalar atualizar atualização versão'],
      copia: ['Cópia de segurança neste computador', 'backup servidor dados restaurar pasta', () => S.me.backup],
      dados: ['Baixar meus dados', 'exportar cópia json'],
      sair: ['Sair', 'desconectar logout'],
      excluir: ['Excluir conta', 'apagar deletar'],
    }],
    ['aparencia', 'Aparência', {
      tema: ['Tema', 'cor cores claro escuro pedra liga ' + BzThemes.LIST.map((t) => t.name).join(' ')],
      datas: ['Logo nas datas', 'natal carnaval ano novo comemorativas época'],
      neve: ['Neve no Natal', 'pá inverno'],
      mouse: ['Mouse da Brasilianite', 'cursor setinha ponteiro cor mudar'],
      videos: ['Vídeos tocam sozinhos', 'autoplay reproduzir automático'],
      rxauto: ['Trocar pelas que eu mais uso', 'reação reações emoji frequente automático'],
      rxposts: ['Nas publicações e nos momentos', 'reação reações emoji personalizar brilho risada'],
      rxchats: ['Nas conversas', 'reação reações emoji mensagem personalizar'],
    }],
    ['avisos', 'Avisos e sons', {
      avisar: ['Me avisar', 'notificação notificações ligar desligar tudo'],
      publicacoes: ['Publicações novas', 'notificação posts publicou todos seguindo ninguém'],
      papo: ['Conversas', 'notificação mensagens grupo todos seguindo ninguém'],
      ligacoes: ['Ligações', 'notificação chamada toque todos seguindo ninguém'],
      reacoes: ['Reações e comentários', 'notificação marcações seguidores todos seguindo ninguém'],
      fechado: ['Com o Bismuto fechado', 'notificação permissão bloqueado navegador iphone segundo plano push'],
      sons: ['Sons', 'volume toque ligação barulho silenciar'],
    }],
    ['chamadas', 'Chamadas', {
      audio: ['Microfone, som e câmera', 'entrada saída fone alto-falante webcam sensibilidade ruído vídeo aparelho volume'],
      mudo: ['Entrar sem som', 'microfone mudo desligado ligação'],
      tela: ['Som do computador na transmissão', 'compartilhar tela áudio jogo vídeo música'],
      eco: ['Som do Bismuto na transmissão', 'compartilhar tela eco me escutando ouvir voz'],
      mesa: ['Sons das reações', 'risada trompete buzina mesa de som efeito meme barulho'],
      fxvol: ['Volume dos sons da mesa', 'risada alto baixo efeito buzina regular'],
      volumes: ['Volume de cada pessoa', 'transmissão alto baixo'],
    }],
    ['conversas', 'Conversas', {
      cofre: ['Senha das conversas', 'cifra criptografia histórico chave segurança'],
      cor: ['Cor das minhas mensagens', 'balão personalizar chat tema'],
      enter: ['Enter envia', 'tecla teclado pular linha'],
      links: ['Vídeos dentro da conversa', 'youtube vimeo tiktok'],
      animar: ['Animar as mensagens', 'animação movimento'],
    }],
    ['privacidade', 'Privacidade', {
      quem: ['Quem pode começar uma conversa', 'mensagem desconhecidos seguir'],
      bloqueados: ['Bloqueados', 'desbloquear pessoas'],
      saber: ['Bom saber', 'fotos local câmera amigos fechado'],
    }],
    ['sobre', 'Sobre', {
      bismuto: ['O Bismuto', 'rede social código aberto github'],
      brasilianite: ['A Brasilianite', 'site instagram marca quem fez'],
      paleta: ['Paleta do tema', 'cor cores hex código copiar ' + BzThemes.LIST.map((t) => t.name).join(' ')],
      versao: ['Versão', 'atualização servidor app'],
      novidades: ['Novidades', 'patch notes notas mudanças versões o que mudou'],
    }],
    ['dev', 'Desenvolvedor', {
      epoca: ['Data comemorativa', 'tema natal carnaval ano novo halloween junina logo época'],
      servidor: ['Servidor', 'host hospedar túnel endereço reiniciar cópia backup registro log', () => !!(host && host.host)],
      programa: ['App que hospeda', 'pasta registro log ligar', () => !!mine],
      teste: ['Testar um aviso', 'notificação som'],
      diagnostico: ['Diagnóstico', 'versão navegador tela copiar'],
      padrao: ['Voltar os ajustes ao padrão', 'resetar limpar'],
      desligar: ['Desligar o modo de desenvolvedor', 'esconder'],
    }, () => S.cfg.dev.on],
  ];
  /** As partes que aparecem, em ordem alfabética do título. */
  const tabs = () => TABS.filter(([, , , when]) => !when || when()).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const itemsOf = (t) => Object.entries(t[2]).filter(([, [, , when]]) => !when || when());
  const nameOf = Object.fromEntries(TABS.map((t) => [t[0], t[2]]));
  const btn = (what, label, cls = 'ghost') => `<button type="button" class="small ${cls}" data-x="${what}">${label}</button>`;
  const row = (icon, label, hint, ctl) => `<div class="srow">${icon}<span class="b"><b>${label}</b><small>${hint}</small></span>${ctl}</div>`;
  /** Um cartão com título. Ele junta vários itens, ou é um item só (o id vem de `solo`). */
  const card = (name, body, { id = '', hint = '', ctl = '' } = {}) => (body || hint || ctl ? `<section class="cfg-c" ${id ? `id="md-${id}"` : ''}><div class="md-h"><h2>${name}</h2>${ctl}</div>${hint ? `<p class="md-q">${hint}</p>` : ''}${body}</section>` : '');
  const solo = (id, hint, ctl = '', more = '') => card(nameOf[tab][id][0], more, { id, hint, ctl });
  /** Um item dentro do cartão: nome e explicação de um lado, o controle do outro e, se tiver, o resto embaixo. */
  const item = (id, hint, ctl = '', more = '') => `<div class="md-s" id="md-${id}"><div class="md-i"><span class="b"><b>${nameOf[tab][id][0]}</b>${hint ? `<small>${hint}</small>` : ''}</span>${ctl}</div>${more}</div>`;
  /** Uma chave: ela vem antes do nome, e a linha toda liga e desliga. */
  const sw = (id, key, hint, on, more = '') => `<div class="md-s" id="md-${id}"><label class="md-i md-sw"><input type="checkbox" class="sw" data-c="${key}" ${on ? 'checked' : ''} /><span class="b"><b>${nameOf[tab][id][0]}</b><small>${hint}</small></span></label>${more}</div>`;
  /** De quem vem o aviso. A escolha é da conta, então vale em todos os aparelhos. */
  const from = (id, key, hint) => item(id, hint, `<select data-pref="${key}" aria-label="${nameOf[tab][id][0]}">${[['all', 'De todo mundo'], ['follow', 'Só de quem eu sigo'], ['none', 'De ninguém']].map(([v, n]) => `<option value="${v}" ${(S.me.prefs[key] || 'all') === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
  /** Como este aparelho avisa com o Bismuto fechado: [explicação, botão]. */
  function closed(p) {
    const n = bz.native;
    if (n && n.guard) return [n.guard() ? 'Ligado. O app deixa um aviso fixo e discreto na barra, que é o que o Android pede pra ele poder continuar ali' : 'Desligado. Mensagens e ligações só chegam com o app aberto', btn('guard', n.guard() ? 'Desligar' : 'Ligar', n.guard() ? 'ghost' : '')];
    if (n) return ['O app continua perto do relógio quando você fecha a janela, e avisa por lá. Só para se você escolher Sair'];
    if (bz.push.install) return ['No iPhone precisa instalar primeiro: no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Depois abra por lá e volte aqui'];
    if (p === 'denied') return ['Os avisos estão bloqueados. Libere nas configurações do navegador, no cadeado do lado do endereço'];
    if (!bz.push.can) return ['Este navegador não avisa com o Bismuto fechado'];
    if (S.cfg.notify === false) return ['Ligue o Me avisar primeiro'];
    return p === 'granted' && bz.push.on ? ['Ligado. O aviso diz quem mandou e onde, mas não mostra a mensagem'] : ['Mensagens, ligações e publicações chegam mesmo sem o Bismuto aberto', btn('allow', 'Ligar', '')];
  }
  /** Amostra de um tema: as cores vêm dele mesmo, pelo data-theme. */
  const sample = (id) => `<i data-theme="${id}"><b></b><b></b><b></b></i>`;
  // as cores de cada tema em css/base.css, com o nome do que elas fazem
  const COLORS = [['lima', 'Principal'], ['oliva', 'Secundária'], ['luz', 'Clara'], ['areia', 'Suave'], ['floresta', 'Escura'], ['floresta-2', 'Detalhe'], ['bg', 'Fundo'], ['panel', 'Cartão'], ['line', 'Linha'], ['text', 'Texto'], ['muted', 'Texto apagado'], ['brand-text', 'Texto em destaque']];
  /** As reações à mão, cada uma com um botão pra trocar. */
  const slots = (where) => `<div class="rxs" data-rxs="${where}">${BzReact.bar(where).map((k, i) => `<button type="button" data-rx="${i}" title="Trocar" aria-label="Trocar ${esc(REACT[k] ? REACT[k].name : k)}">${BzReact.get(k).icon}</button>`).join('')}</div>`;
  const drawSlots = () => { for (const el of $$('[data-rxs]')) el.outerHTML = slots(el.dataset.rxs); };
  /** A paleta do tema que está na tela: [nome, código de cada cor]. */
  const colorsNow = () => { const css = getComputedStyle(document.documentElement); return COLORS.map(([k, n]) => [n, css.getPropertyValue('--' + k).trim().toUpperCase()]); };
  const palette = () => card(nameOf.sobre.paleta[0], `<div class="pal">${colorsNow().map(([n, c]) => `<button type="button" data-hex="${c}" title="Copiar ${c}"><i style="background:${c}"></i><b>${n}</b><code>${c}</code></button>`).join('')}</div>`, { id: 'paleta', hint: `As cores do ${esc(BzThemes.get(S.look).name)}, o tema que você está usando. Toque em uma pra copiar o código dela`, ctl: btn('pal', I.copy + 'Copiar todas') });
  const BUBBLES = [['#f99bd1', 'Rosa'], ['#89e7e6', 'Turquesa'], ['#a9d943', 'Lima'], ['#f2c14e', 'Dourado'], ['#f28a5b', 'Coral'], ['#d8504f', 'Vermelho'], ['#8e6bd8', 'Roxo'], ['#3072c1', 'Azul'], ['#1f7a43', 'Verde'], ['#3a4156', 'Grafite']];
  let tab = store.get('cfgTab', 'conta'); // a última parte aberta: sair e voltar cai nela
  // o que vem do servidor fica guardado: a tela abre com o que já se sabe e só troca se mudou
  let seen = null; // aparelhos conectados
  let blocked = null;
  let news = null;
  let version = '';
  let host = null; // o servidor deste computador, quando é daqui que ele sai
  let mine = null; // o app que hospeda
  const put = (sel, html) => { const el = $(sel); if (el && el.innerHTML !== html) el.innerHTML = html; };
  const wait = (h) => `<div class="skel" style="height:${h}px"></div>`;

  const DRAW = {
    conta: () => card('Quem é você', item('perfil', `${esc(S.me.name)}, <code>@${S.me.handle}</code>`, btn('edit', I.edit + 'Editar'))
      + item('recado', S.me.mood ? esc(S.me.mood) : 'Uma frase do lado do seu nome', btn('mood', S.me.mood ? 'Mudar' : 'Escrever'))
      + item('senha', `Mando um link pra ${esc(S.me.email)}`, btn('pass', 'Trocar')))
      + solo('aparelhos', '', '', `<div id="sess">${seen ? sessRows(seen) : wait(60)}</div>`)
      + card('O seu Bismuto', item('convidar', 'Traga quem você gosta', '<button type="button" class="small ghost" data-invite>Convidar</button>')
      + (bz.native ? item('app', `Versão <code>${esc(bz.native.version)}</code>. Atualiza pelo GitHub, só quando você quiser`, btn('appup', 'Procurar atualização') + (bz.native.change ? btn('appchg', 'Trocar de Bismuto') : '')) : item('app', 'Baixe a versão mais recente. No iPhone, abra pelo Safari e use Adicionar à Tela de Início', appLinks('btn small ghost')))
      + item('dados', 'Perfil, publicações, quem você segue. As conversas são cifradas e não entram', btn('export', 'Baixar')))
      + (S.me.backup ? solo('copia', bz.native && bz.native.copy ? 'Esta é a conta de backup. Com o app aberto, os dados do servidor vêm pra cá sozinhos, a cada 6 horas' : 'Esta é a conta de backup. Entre com ela no app do Windows, no computador que vai guardar os dados: lá a cópia é feita sozinha', '', '<div id="copia"></div>') : '')
      + card('Ir embora', item('sair', 'Só deste aparelho. As conversas ficam guardadas aqui', btn('out', 'Sair'))
      + item('excluir', 'Apaga tudo e não tem volta', btn('erase', 'Excluir', 'danger'))),
    aparencia: () => {
      const c = S.cfg;
      const now = BzThemes.season();
      const on = (id) => `class="th ${c.look.theme === id ? 'on' : ''}" data-theme-set="${id}" aria-pressed="${c.look.theme === id}"`;
      const all = [...BzThemes.LIST].sort((a, b) => !!a.light - !!b.light); // os escuros primeiro
      return solo('tema', '', '', `<div class="themes"><button type="button" ${on('auto')}><span class="duo">${sample('claro')}${sample('bismuto')}</span><span><b>Automático</b><small>igual ao aparelho</small></span></button>${all.map((t) => `<button type="button" ${on(t.id)}>${sample(t.id)}<span><b>${t.name}</b><small>${t.kind}</small></span></button>`).join('')}</div>`)
        + card('Detalhes', sw('datas', 'look.seasons', now ? `Agora é ${now.name}, até ${BzThemes.rangeText(now).split(' a ').pop()}` : 'Natal, Carnaval, Festa Junina e outras', c.look.seasons !== false)
        + sw('neve', 'look.snow', 'Ela se junta no fundo da tela. Toque pra tirar com a pá', c.look.snow !== false)
        + sw('mouse', 'look.mouse', 'Troca a setinha pela da marca, nas cores do tema, no computador', c.look.mouse !== false,
          `<div class="minha ${c.look.mouse === false || !matchMedia('(pointer: fine)').matches ? 'hidden' : ''}" id="mouCor"><div class="picks" role="group" aria-label="Cor do mouse">
          <button type="button" class="minha-t" data-mou="" aria-pressed="false">Do tema</button>${BUBBLES.map(([hex, n]) => `<button type="button" data-mou="${hex}" style="--c:${hex}" title="${n}" aria-label="${n}" aria-pressed="false"></button>`).join('')}
          <label class="minha-any" title="Outra cor">${I.edit}<input type="color" data-mou-any value="${c.look.mouseColor || BzThemes.get(S.look).cur[0].toLowerCase()}" aria-label="Escolher outra cor pro mouse" /></label></div></div>`)
        + sw('videos', 'feed.autoplay', 'Sem som, enquanto estão na tela', c.feed.autoplay !== false))
        + card('Suas reações', item('rxposts', 'Toque em uma pra trocar. A primeira é a do toque simples', '', slots('posts'))
        + item('rxchats', 'As que aparecem quando você segura uma mensagem', '', slots('chats'))
        + sw('rxauto', 'react.auto', 'Quando você usa um emoji mais que um destes, ele entra no lugar. Desligado, ficam só os que você escolheu', c.react.auto !== false), { ctl: btn('rx-reset', 'Voltar ao padrão') });
    },
    avisos: () => {
      const p = web();
      return card('Avisos', sw('avisar', 'notify', 'Desligado, este aparelho só mostra o cartão das ligações, sem som', S.cfg.notify !== false)
        + item('fechado', ...closed(p)))
        + card('De quem você quer aviso', from('publicacoes', 'posts', 'Quando alguém publica')
        + from('papo', 'chats', 'Mensagens. Pra calar uma conversa só, use o sino dela')
        + from('ligacoes', 'calls', 'O toque e o cartão de quem está chamando')
        + from('reacoes', 'social', 'E também quem te marca ou começa a te seguir. Tudo continua na tela Avisos'), { hint: 'Vale em todos os seus aparelhos.' });
    },
    conversas: () => {
      const c = S.cfg;
      return solo('cofre', BzChat.vault ? 'Ligada. Com ela você abre suas conversas em outro aparelho' : 'Sem ela, se perder este aparelho você perde o histórico', `<button type="button" class="small ${BzChat.vault ? 'ghost' : ''}" data-x="vault" ${BzChat.ready ? '' : 'disabled'}>${BzChat.vault ? 'Trocar' : 'Criar'}</button>`,
        '<p>Suas conversas são cifradas de ponta a ponta. Nem quem hospeda o Bismuto consegue ler, e por isso ninguém consegue recuperar essa senha pra você.</p>')
        + solo('cor', 'Só na sua tela, neste aparelho. O resto do Bismuto continua na cor do tema, e as outras pessoas veem na cor delas', '', `<div class="minha"><div class="picks">
          <button type="button" class="minha-t" data-bub="" aria-pressed="false">Do tema</button>${BUBBLES.map(([hex, n]) => `<button type="button" data-bub="${hex}" style="--c:${hex}" title="${n}" aria-label="${n}" aria-pressed="false"></button>`).join('')}
          <label class="minha-any" title="Outra cor">${I.edit}<input type="color" data-bub-any value="${c.chat.bubble || '#f99bd1'}" aria-label="Escolher outra cor" /></label></div>
          <div class="minha-p" aria-hidden="true"><div class="cm"><div class="bw"><div class="bb"><div class="tx">E aí, qual cor ficou?</div></div></div></div><div class="cm mine"><div class="bw"><div class="bb"><div class="tx">Essa aqui. Olha um <a>link</a> e um <code>código</code></div><div class="mt"><i>14:32</i></div></div></div></div></div></div>`)
        + card('Do seu jeito', sw('enter', 'chat.enterSends', 'Desligado, Enter pula linha e Ctrl com Enter envia', c.chat.enterSends !== false)
        + sw('links', 'chat.links', 'YouTube, Vimeo e TikTok tocam sem sair daqui', c.chat.links !== false)
        + sw('animar', 'chat.animations', 'Elas chegam e saem em movimento', c.chat.animations !== false));
    },
    chamadas: () => {
      const c = S.cfg.call;
      return card('Durante a chamada', sw('mudo', 'call.joinMuted', 'Seu microfone começa desligado em toda chamada', !!c.joinMuted)
        + sw('tela', 'call.shareSound', 'Quem assiste à sua tela ouve o que toca no computador. No navegador, ele pergunta na hora', c.shareSound !== false)
        + sw('eco', 'call.ownSound', 'Desligado, a chamada fica fora da transmissão e ninguém se escuta de volta', !!c.ownSound))
        + card('Mesa de sons', sw('mesa', 'call.fx', 'Risada, trompete triste e os outros que tocam na chamada. Desligado, você ainda vê quem tocou', c.fx !== false)
        + item('fxvol', 'Risadas, buzina e os outros, separados da voz das pessoas', '', `<label class="snd-vol"><span>Volume</span><input type="range" min="0" max="100" value="${BzFx.volume()}" data-fx-vol /><b>${BzFx.volume()}%</b></label>`))
        + solo('volumes', 'Vale só pra você. Durante a chamada, clique com o botão direito na pessoa. No celular, segure o dedo nela', '', `<div id="vols">${volRows()}</div>`);
    },
    privacidade: () => solo('quem', '', '', `<div class="opts"><label class="inline"><input type="radio" name="dm" value="all" ${S.me.prefs.dm === 'all' ? 'checked' : ''} /> Todo mundo do Bismuto</label><label class="inline"><input type="radio" name="dm" value="follow" ${S.me.prefs.dm === 'follow' ? 'checked' : ''} /> Só quem eu sigo</label></div>`)
      + solo('bloqueados', '', '', `<div id="blks">${blocked ? blockRows(blocked) : wait(40)}</div>`)
      + solo('saber', '', '', '<ul><li>O Bismuto é fechado: só vê as publicações quem tem conta.</li><li>As fotos são refeitas no seu aparelho antes de subir, então o local e os dados da câmera não vão junto.</li><li>Dá pra deixar cada publicação ou momento só pra amigos, que são as pessoas que você segue e te seguem de volta.</li></ul>'),
    sobre: () => solo('bismuto', '', '', `<div class="ab"><img src="/images/${BzThemes.logo(S.season)}" alt="" data-logo width="84" height="84" /><p>Uma rede social fácil e "secreta", que permite comunicação rápida e compartilhamento de tela e de arquivos sem envolver grandes empresas. Alguém liga o Bismuto no próprio computador, chama as pessoas por convite, e as publicações, fotos e conversas ficam com elas.</p></div>
        <p>O código é todo aberto: dá pra ler, mudar e hospedar o seu.</p><p class="inline"><a class="btn small ghost" href="https://github.com/Brasilianite/Bismuto" target="_blank" rel="noreferrer">${I.link}Código no GitHub</a></p>`)
      + solo('brasilianite', '', '', `<p>É quem faz o Bismuto. O nome vem da brasilianita, a pedra verde e amarela que nasceu em Minas, a mesma da logo.</p><p class="inline"><a class="btn small ghost" href="https://brasilianite.pages.dev/" target="_blank" rel="noreferrer">${I.link}Site</a><a class="btn small ghost" href="https://www.instagram.com/brasilianite.br/" target="_blank" rel="noreferrer">${I.insta}@brasilianite.br</a></p>`)
      + palette()
      + solo('versao', '', bz.native ? btn('appup', 'Procurar atualização') : '', `<div id="vers">${versRows()}</div>`)
      + solo('novidades', '', '', `<div id="news">${news ? news : wait(160)}</div>`),
    dev: () => {
      const f = S.cfg.dev.season;
      const day = (id, name, art) => `<button type="button" class="${f === id ? 'on' : ''}" data-day="${id}" aria-pressed="${f === id}"><img src="/images/${BzThemes.logo(art)}" alt="" loading="lazy" /><span>${name}</span></button>`;
      const today = BzThemes.season(new Date(), '');
      return solo('epoca', 'Veste o Bismuto pra qualquer data, só neste aparelho. Toque na logo do menu pra ver a animação dela', '', `<div class="days">${day('', 'Pelo calendário', today ? today.art : '')}${day('nenhuma', 'Dia comum', '')}${BzThemes.SEASONS.map((s) => day(s.id, s.name, s.art)).join('')}</div>`)
        + (host && host.host ? solo('servidor', 'Só aparece pra quem administra, aberto no computador que hospeda', '', `<dl class="kv">${hostRows()}</dl><p class="inline">${/^https:/.test(host.url) ? btn('h-copy', I.copy + 'Copiar o endereço') : ''}${host.backup && host.backup.dir ? btn('h-backup', I.down + 'Fazer cópia agora') : ''}${host.restart ? btn('h-restart', I.update + 'Reiniciar') : ''}</p>`) : '')
        + (mine ? solo('programa', { desligado: 'O Bismuto daqui foi ligado por fora do app', ligando: 'Ligando', ligado: 'O Bismuto está ligado por este app', desligando: 'Desligando' }[mine.state], '', `<dl class="kv"><dt>Pasta</dt><dd><code>${esc(mine.dir)}</code></dd></dl><label class="inline sw-row"><span>Ligar junto com o app</span><input type="checkbox" class="sw" data-app-auto ${mine.auto ? 'checked' : ''} /></label><p class="inline">${btn('a-dir', 'Abrir a pasta')}${btn('a-log', 'Ver o registro')}</p>`) : '')
        + card('Ferramentas', item('teste', 'Mostra um aviso com o som, do jeito que chega de verdade', btn('d-test', 'Testar'))
        + item('diagnostico', 'Pra mandar quando algo der errado. Não tem nome, e-mail nem endereço', btn('d-copy', I.copy + 'Copiar'), `<pre id="diag">${esc(diag())}</pre>`)
        + item('padrao', 'Tema, avisos, sons e o resto dos ajustes deste aparelho. Conta e conversas não mudam', btn('d-reset', 'Voltar'))
        + item('desligar', 'Esta parte some, e a data volta pra do calendário', btn('d-off', 'Desligar')));
    },
  };
  const volRows = () => {
    const l = window.BzCall ? BzCall.volumes.list() : [];
    return l.length ? l.map((v) => `<label class="snd-vol"><span>${{ scr: 'Tela de ', fx: 'Sons de ' }[v.kind] || ''}${esc(v.name)}</span><input type="range" min="0" max="100" value="${Math.round(v.vol * 100)}" data-vol-of="${esc(v.key)}" /><b>${Math.round(v.vol * 100)}%</b></label>`).join('') + '<button type="button" class="link" data-x="vols">Voltar todos pro normal</button>' : '<p class="muted">Todo mundo no volume normal.</p>';
  };
  const LOAD = { conta: () => { sessions(); copyBox(); }, privacidade: blocks, sobre: about, dev };

  function show(t) {
    const was = tab;
    tab = [t, tab].find((x) => tabs().some(([k]) => k === x)) || 'conta';
    store.set('cfgTab', tab);
    if (was !== tab) BzMotion.swap($('.cfg-doc'));
    $('#cfgTitle').textContent = TABS.find(([k]) => k === tab)[1];
    $('#cfgSub').textContent = SUB[tab];
    $('#cfgSound').classList.toggle('hidden', tab !== 'avisos');
    $('#cfgCall').classList.toggle('hidden', tab !== 'chamadas');
    $('#cfgBody').innerHTML = DRAW[tab]();
    if (!$('#cfgFoot').childElementCount) $('#cfgFoot').innerHTML = $('#cfgFoot2').innerHTML = BzAuth.foot();
    if (tab === 'avisos') BzSounds.render();
    if (tab === 'chamadas') BzDevices.render?.();
    if (tab === 'conversas') bubble();
    if (tab === 'aparencia') mouseCor();
    index();
    LOAD[tab]?.();
    // o que as outras partes vão precisar já vem agora
    if (!seen) sessions();
    if (!blocked) blocks();
    if (!news) about();
  }

  // ---------- índice e busca ----------
  const find = $('#cfgFind');
  /** O nome com o pedaço procurado marcado. */
  function lit(name, words) {
    const f = BzEmojis.fold(name);
    if (f.length !== name.length) return esc(name);
    const on = [...name].map(() => false);
    for (const w of words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) on.fill(true, i, i + w.length);
    return [...name].map((c, i) => `${on[i] && !on[i - 1] ? '<mark>' : ''}${esc(c)}${on[i] && !on[i + 1] ? '</mark>' : ''}`).join('');
  }
  const TAB_IC = { conta: I.user, aparencia: I.look, avisos: I.bell, chamadas: I.phone, conversas: I.chat, privacidade: I.shield, sobre: I.crystal, dev: I.gear };
  const SUB = { conta: 'Quem é você no Bismuto e por onde você entra', aparencia: 'Como o Bismuto se parece neste aparelho', avisos: 'O que chama sua atenção e com que som', chamadas: 'Voz, vídeo e tela com o pessoal', conversas: 'Como suas mensagens aparecem e ficam guardadas', privacidade: 'Quem fala com você e o que os outros veem', sobre: 'O que é isso aqui e quem faz', dev: 'Pra testar e descobrir o que deu errado' };
  function index() {
    const words = BzEmojis.fold(find.value).split(/\s+/).filter(Boolean);
    const link = (t) => {
      const [k, name] = t;
      const hits = itemsOf(t).filter(([, [n, more]]) => { const all = BzEmojis.fold(`${name} ${n} ${more}`); return words.every((w) => all.includes(w)); });
      if (words.length ? !hits.length : false) return '';
      return `<div class="ix ${k === tab ? 'on' : ''}"><a class="ix-1" href="/ajustes/${k}" ${k === tab ? 'aria-current="page"' : ''}>${TAB_IC[k]}<span>${lit(name, words)}</span></a>${words.length ? hits.map(([id, [n]]) => `<a class="ix-2" href="/ajustes/${k}#${id}"><span>${lit(n, words)}</span></a>`).join('') : ''}</div>`;
    };
    const out = tabs().map(link).join('');
    $('#page-config').classList.toggle('finding', !!words.length);
    $('#cfgTabs').innerHTML = out || '<p class="muted">Nenhum título com isso.</p>';
  }
  find.addEventListener('input', index);
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && find.value) { e.preventDefault(); find.value = ''; index(); }
    if (e.key === 'Enter') { e.preventDefault(); if (find.value.trim()) $('#cfgTabs .ix-2')?.click(); }
  });
  /** Vai até um título e dá um destaque nele. */
  function jump(id) {
    if (find.value) { find.value = ''; index(); }
    const el = /^[a-z]+$/.test(id) && $('#md-' + id);
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    el.classList.remove('lit');
    void el.offsetWidth;
    el.classList.add('lit');
  }

  // ---------- o que vem do servidor ----------
  const sessName = (a) => { const os = /Windows/.test(a) ? 'Windows' : /Android/.test(a) ? 'Android' : /iPhone|iPad/.test(a) ? 'iPhone ou iPad' : /Mac OS/.test(a) ? 'Mac' : /Linux/.test(a) ? 'Linux' : 'Aparelho'; const b = /^Bismuto\//.test(a) || /Electron/.test(a) ? 'App do Bismuto' : /Edg\//.test(a) ? 'Edge' : /OPR\//.test(a) ? 'Opera' : /Firefox/.test(a) ? 'Firefox' : /Chrome/.test(a) ? 'Chrome' : /Safari/.test(a) ? 'Safari' : 'Navegador'; return `${b} no ${os}`; };
  const sessRows = (list) => list.map((s) => row(I.device, sessName(s.agent || ''), s.here ? 'Este aparelho' : `Usado ${ago(s.seen) === 'agora' ? 'agora' : 'há ' + ago(s.seen)}`, s.here ? '' : `<button type="button" class="small ghost" data-end="${esc(s.id)}">Encerrar</button>`)).join('') + (list.length > 1 ? '<button type="button" class="link" data-end="">Encerrar todos os outros</button>' : '');
  const blockRows = (l) => (l.length ? l.map((p) => row(BzProfile.avatar(p, 's'), esc(p.name), '@' + p.handle, `<button type="button" class="small ghost" data-un="${p.handle}">Desbloquear</button>`)).join('') : '<p class="muted">Você não bloqueou ninguém.</p>');
  const versRows = () => `<dl class="kv">${bz.native ? `<dt>App</dt><dd><code>${esc(bz.native.version)}</code></dd>` : ''}<dt>Servidor</dt><dd><code>${esc(version || '...')}</code></dd></dl>`;
  /** Erro só aparece se a pessoa está olhando pra parte que faltou. */
  const miss = (sel, e) => { if ($(sel + ' .skel')) put(sel, `<p class="muted">${esc(e.message)}</p>`); };
  async function sessions(list) {
    try { seen = Array.isArray(list) ? list : await api('GET', 'sessions'); } catch (e) { return miss('#sess', e); }
    put('#sess', sessRows(seen));
  }
  async function blocks() {
    try { blocked = await api('GET', 'blocks'); } catch (e) { return miss('#blks', e); }
    put('#blks', blockRows(blocked));
  }
  async function about() {
    try {
      const [text, c] = await Promise.all([fetch('/novidades.md').then((r) => { if (!r.ok) throw new Error('Não consegui abrir as novidades agora'); return r.text(); }), api('GET', 'config')]);
      version = c.version || '';
      news = BzNotes.versions(text).map((v, i) => `<details class="ver" ${i ? '' : 'open'}><summary><h3>${esc(v.name)}</h3><span class="muted">${esc(v.date)}</span>${I.next}</summary>${BzNotes.html(v.body)}</details>`).join('');
    } catch (e) { return miss('#news', e); }
    put('#vers', versRows());
    if ($('#news .skel')) put('#news', news); // já aberta, fica como a pessoa deixou
  }

  // ---------- cor do mouse ----------
  function mouseCor() {
    const now = S.cfg.look.mouseColor || '';
    for (const b of $$('[data-mou]')) { const on = b.dataset.mou === now; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    const any = $('#mouCor .minha-any');
    const own = !!now && !BUBBLES.some(([hex]) => hex === now);
    any.classList.toggle('on', own);
    if (own) any.style.setProperty('--c', now); else any.style.removeProperty('--c');
    if (!now) $('input', any).value = BzThemes.get(S.look).cur[0].toLowerCase(); // o seletor parte da cor do tema
  }
  function setMouse(c, keep = true) {
    if (keep) bz.saveConfig({ look: { mouseColor: c } }); else S.cfg.look.mouseColor = c;
    applyLook();
    mouseCor();
  }
  // ---------- cor das minhas mensagens ----------
  function bubble() {
    const now = S.cfg.chat.bubble || '';
    const known = !now || BUBBLES.some(([h]) => h === now);
    for (const b of $$('[data-bub]')) { const on = b.dataset.bub === now; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    const any = $('.minha-any');
    if (any) { any.classList.toggle('on', !known); any.style.setProperty('--c', known ? 'transparent' : now); }
  }
  function setBubble(c, keep = true) {
    if (keep) bz.saveConfig({ chat: { bubble: c } }); else S.cfg.chat.bubble = c;
    applyLook();
    bubble();
  }

  // ---------- desenvolvedor ----------
  const hostRows = () => {
    const h = host;
    const up = h.up < 3600 ? plural(Math.max(1, Math.round(h.up / 60)), 'minuto', 'minutos') : h.up < 172800 ? plural(Math.round(h.up / 3600), 'hora', 'horas') : plural(Math.round(h.up / 86400), 'dia', 'dias');
    const at = h.backup && h.backup.at ? ago(Date.parse(h.backup.at)) : '';
    return [
      ['Endereço', h.url ? `<code>${esc(h.url)}</code>` : 'Só neste computador'], ['Porta', `<code>${h.port}</code>`], ['Ligado há', up], ['Pessoas conectadas', h.online], ['Memória', `${Math.round(h.mem / 1048576)} MB`],
      ['Node', `<code>${esc(h.node)}</code>`], ['Dados', `<code>${esc(h.data)}</code>`], ['Cópia', h.backup && h.backup.dir ? (h.backup.error ? esc(h.backup.error) : at ? (at === 'agora' ? 'Feita agora' : `Feita há ${at}`) : 'Fazendo a primeira') : 'Desligada'],
      ['Ponto de encontro', { ligado: 'Ligado: o app dos outros acha o endereço novo sozinho', esperando: 'Esperando o endereço do túnel', erro: 'Não consegui guardar o endereço. O README mostra como ligar no Firebase', desligado: 'Desligado' }[h.meeting] || 'Desligado'],
      ['TURN', h.turn ? 'Ligado' : 'Desligado: em algumas redes a chamada não conecta'], ['Busca de GIFs', h.gifs ? 'Ligada' : 'Falta a chave no <code>.env</code>'],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  };
  const diag = () => [
    `servidor: ${version || '?'}`, `app: ${bz.native ? bz.native.version : 'não'}`, `navegador: ${navigator.userAgent}`,
    `janela: ${innerWidth}x${innerHeight}, escala ${devicePixelRatio}`, `tema: ${S.look}, data: ${S.season || 'nenhuma'}`, `conversas: ${BzChat.ready ? 'abertas' : 'fechadas'}`,
    `movimento reduzido: ${matchMedia('(prefers-reduced-motion: reduce)').matches ? 'sim' : 'não'}`, `avisos: ${web()}`,
  ].join('\n');
  async function dev() {
    const was = JSON.stringify([host, mine]);
    const [h, m] = await Promise.all([S.me.admin ? api('GET', 'admin/host').catch(() => null) : null, bz.native && bz.native.host ? bz.native.host().catch(() => null) : null]);
    host = h;
    mine = m;
    if (tab !== 'dev' || JSON.stringify([host, mine]) === was) return;
    const y = scrollY;
    $('#cfgBody').innerHTML = DRAW.dev();
    index();
    window.scrollTo(0, y);
  }
  /** A situação da cópia feita pelo app. Enquanto copia, a tela vai acompanhando. */
  let copying = null;
  async function copyBox() {
    clearTimeout(copying);
    if (!S.me.backup || !bz.native || !bz.native.copy) return;
    const c = await bz.native.copy().catch(() => null);
    if (!c || !$('#copia')) return;
    const pct = c.total ? Math.floor((c.done / c.total) * 100) : 0;
    put('#copia', `<p>${c.busy ? `Copiando${c.total ? `, ${pct}% de ${bytes(c.total)}` : ''}` : c.error ? `<b>Não consegui copiar:</b> ${esc(c.error)}. Tento de novo daqui a pouco` : c.at ? `Última cópia ${ago(c.at) === 'agora' ? 'agora' : 'há ' + ago(c.at)}` : 'Nenhuma cópia ainda'}. Pasta <code>${esc(c.dir)}</code></p>
      <div class="inline">${btn('cp-now', I.copy + 'Copiar agora')}${btn('cp-open', 'Abrir a pasta')}${c.busy ? '' : btn('cp-dir', 'Trocar a pasta')}</div>`);
    copying = setTimeout(copyBox, c.busy ? 1500 : 30000);
  }
  let taps = 0;
  let last = 0;
  /** Seis cliques seguidos em Sobre. Devolve true quando liberou agora. */
  function tap() {
    taps = Date.now() - last < 2500 ? taps + 1 : 1;
    last = Date.now();
    if (S.cfg.dev.on) { if (taps === 6) saveChip('O modo de desenvolvedor já está ligado'); return false; }
    if (taps < 3) return false;
    if (taps < 6) { saveChip(taps === 5 ? 'Falta 1 clique' : `Faltam ${6 - taps} cliques`, '', 1500); return false; }
    taps = 0;
    bz.saveConfig({ dev: { on: true } });
    saveChip('Modo de desenvolvedor ligado');
    go('/ajustes/dev');
    return true;
  }
  /** Espera o servidor voltar e recarrega. */
  async function comeBack() {
    for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, i ? 2000 : 1500)); try { const c = await (await fetch('/api/config')).json(); if (c.version) return location.reload(); } catch { /* ainda voltando */ } }
    throw new Error('O Bismuto demorou pra voltar. Olhe o registro do servidor');
  }
  const DEV = {
    'h-copy': async () => { await navigator.clipboard.writeText(host.url); saveChip('Endereço copiado'); },
    'h-backup': async () => { host = await api('POST', 'admin/host', { do: 'backup' }); show('dev'); saveChip(host.backup.error || 'Cópia feita', host.backup.error ? 'err' : ''); },
    'h-restart': async () => {
      if (!(await ask({ title: 'Reiniciar o servidor?', text: 'O Bismuto fica fora do ar por alguns segundos pra todo mundo, e as chamadas podem cair. O endereço continua o mesmo.', action: 'Reiniciar' }))) return;
      await api('POST', 'admin/host', { do: 'restart' });
      saveChip('Reiniciando', 'busy', 60000);
      await comeBack();
    },
    'a-dir': () => bz.native.hostDo('pasta'),
    'a-log': () => bz.native.hostDo('registro'),
    'd-test': () => {
      BzSounds.play('notif');
      BzApp.toast({ title: 'É assim que chega', body: 'Um aviso de teste' });
      if (S.cfg.notify !== false) bz.notify({ title: 'Aviso de teste', body: 'Se você está lendo, funcionou', tag: 'teste', path: '/ajustes/dev', silent: true });
    },
    'd-copy': async () => { await navigator.clipboard.writeText(diag()); saveChip('Copiado'); },
    'd-reset': async () => {
      if (!(await ask({ title: 'Voltar os ajustes ao padrão?', text: 'Vale só pra este aparelho. O modo de desenvolvedor continua ligado.', action: 'Voltar ao padrão' }))) return;
      store.set('cfg', { dev: { on: true } });
      location.reload();
    },
    'd-off': () => { bz.saveConfig({ dev: { on: false, season: '' } }); applyLook(); go('/ajustes/sobre'); saveChip('Desligado'); },
  };

  const page = $('#page-config');
  page.addEventListener('input', (e) => { if (e.target.matches('[data-fx-vol]')) { BzFx.setVolume(Number(e.target.value)); e.target.nextElementSibling.textContent = e.target.value + '%'; } if (e.target.matches('[data-bub-any]')) setBubble(e.target.value, false); if (e.target.matches('[data-mou-any]')) setMouse(e.target.value, false); if (e.target.matches('[data-vol-of]')) { BzCall.volumes.set(e.target.dataset.volOf, e.target.value / 100); e.target.nextElementSibling.textContent = e.target.value + '%'; } });
  page.addEventListener('change', async (e) => {
    const k = e.target.dataset.c;
    if (e.target.matches('[data-fx-vol]')) return void BzFx.play('acertou');
    if (e.target.matches('[data-bub-any]')) return setBubble(e.target.value);
    if (e.target.matches('[data-mou-any]')) return setMouse(e.target.value);
    if (e.target.matches('[data-app-auto]')) return void bz.native.hostDo(e.target.checked ? 'ligar-junto' : 'nao-ligar').then(() => saveChip('Salvo'));
    if (k) {
      const [a, b] = k.split('.');
      await bz.saveConfig(b ? { [a]: { [b]: e.target.checked } } : { [a]: e.target.checked });
      if (a === 'look') applyLook();
      if (a === 'react') drawSlots();
      if (a === 'notify') { (e.target.checked ? bz.push.start() : bz.push.stop()).catch((x) => console.warn('[avisos]', x.message)).then(() => tab === 'avisos' && show(tab)); if (bz.native && bz.native.guardSet) bz.native.guardSet(e.target.checked).then(() => { if (tab === 'avisos') show(tab); }); }
      if (b === 'mouse') $('#mouCor').classList.toggle('hidden', !e.target.checked || !matchMedia('(pointer: fine)').matches);
    }
    if (e.target.dataset.pref) { try { BzApp.setMe(await api('PUT', 'me', { prefs: { [e.target.dataset.pref]: e.target.value } })); saveChip('Salvo'); } catch (x) { oops(x); show(tab); } }
    if (e.target.name === 'dm') { try { BzApp.setMe(await api('PUT', 'me', { prefs: { dm: e.target.value } })); saveChip('Salvo'); } catch (x) { oops(x); } }
  });
  page.addEventListener('click', async (e) => {
    if (e.target.closest('a[href="/ajustes/sobre"]') || (tab === 'sobre' && e.target.closest('#cfgTitle'))) { if (tap()) { e.preventDefault(); e.stopPropagation(); } return; }
    const t = e.target.closest('[data-theme-set]');
    if (t) { await BzMotion.fade(() => { bz.saveConfig({ look: { theme: t.dataset.themeSet } }); applyLook(); mouseCor(); for (const b of $$('[data-theme-set]')) { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }); return; }
    const c = e.target.closest('[data-bub]');
    if (c) return setBubble(c.dataset.bub);
    const mou = e.target.closest('[data-mou]');
    if (mou) return setMouse(mou.dataset.mou);
    const rx = e.target.closest('[data-rx]');
    if (rx) {
      const where = rx.parentElement.dataset.rxs;
      return pickEmoji(rx, (k) => { emojiPop.hidePopover(); BzReact.put(where, Number(rx.dataset.rx), k); drawSlots(); saveChip('Salvo'); }, { own: where === 'posts' });
    }
    const hex = e.target.closest('[data-hex]');
    if (hex) return void busy(hex, async () => { await navigator.clipboard.writeText(hex.dataset.hex); saveChip(hex.dataset.hex + ' copiado'); });
    const day = e.target.closest('[data-day]');
    if (day) { bz.saveConfig({ dev: { season: day.dataset.day } }); applyLook(); for (const b of $$('[data-day]')) { b.classList.toggle('on', b === day); b.setAttribute('aria-pressed', b === day); } $('#diag').textContent = diag(); BzApp.right(); return; }
    const end = e.target.closest('[data-end]');
    if (end) return void busy(end, async () => { sessions(await api('DELETE', 'sessions', { id: end.dataset.end })); saveChip('Encerrado'); });
    const un = e.target.closest('[data-un]');
    if (un) return void busy(un, async () => { await api('POST', `users/${un.dataset.un}/block`, { on: false }); blocks(); });
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const k = x.dataset.x;
    if (Object.hasOwn(DEV, k)) return void busy(x, async () => DEV[k]());
    if (k === 'cp-now') busy(x, async () => { await bz.native.copyDo('agora'); copyBox(); });
    if (k === 'cp-open') bz.native.copyDo('abrir');
    if (k === 'cp-dir') busy(x, async () => { await bz.native.copyDo('trocar'); copyBox(); });
    if (k === 'vols') { BzCall.volumes.clear(); put('#vols', volRows()); }
    if (k === 'rx-reset') { BzReact.reset(); drawSlots(); saveChip('Reações no padrão'); }
    if (k === 'pal') busy(x, async () => { await navigator.clipboard.writeText(`${BzThemes.get(S.look).name}\n${colorsNow().map(([n, c]) => `${n}: ${c}`).join('\n')}`); saveChip('Paleta copiada'); });
    if (k === 'edit') BzPeople.edit();
    if (k === 'mood') BzPeople.mood();
    if (k === 'vault') BzChat.passwordDialog();
    if (k === 'allow') return void busy(x, async () => { const on = await bz.push.ask(); show(tab); if (on) saveChip('Avisos ligados'); });
    if (k === 'guard') return void busy(x, async () => { await bz.native.guardSet(!bz.native.guard()); show(tab); });
    if (k === 'appup') bz.native.update();
    if (k === 'appchg') bz.native.change();
    if (k === 'pass') busy(x, async () => { await BzAuth.reset(); saveChip('Link enviado. Olhe seu e-mail', '', 4000); });
    if (k === 'out') BzApp.logout();
    if (k === 'export') busy(x, async () => { const d = await api('GET', 'me/export'); if (await bz.download(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), `bismuto-${S.me.handle}.json`)) saveChip('Pronto'); });
    if (k === 'erase') {
      if (!(await ask({ title: 'Excluir sua conta?', text: 'Suas publicações, momentos, comentários e conversas somem agora, pra todo mundo. Não tem como voltar atrás.', action: 'Excluir minha conta' }))) return;
      const idToken = await BzAuth.again().catch((x2) => { oops(x2); return null; });
      if (!idToken) return;
      const id = S.me.id;
      busy(x, async () => { await api('DELETE', 'me', { idToken }); await BzAuth.erase(); await bz.forget(id); BzApp.leave('Conta excluída'); });
    }
  });

  // ---------- administração ----------
  let upd = ''; // a última resposta sobre atualização: procurar no GitHub demora
  async function admin(el) {
    el.innerHTML = BzPages.head('Administração') + '<div class="skel" style="height:300px"></div>';
    let d;
    try { d = await api('GET', 'admin'); } catch (e) { el.innerHTML = BzPages.head('Administração') + `<div class="card empty"><b>${esc(e.message)}</b></div>`; return false; }
    const draw = () => {
      el.innerHTML = `${BzPages.head('Administração')}<div class="card stats"><span><b>${count(d.n.people)}</b>${d.n.people === 1 ? 'usuário' : 'usuários'}</span><span title="Quem abriu o Bismuto nos últimos 7 dias"><b>${count(d.n.week)}</b>${d.n.week === 1 ? 'usuário ativo' : 'usuários ativos'} na semana</span><span><b>${count(d.n.posts)}</b>${d.n.posts === 1 ? 'publicação' : 'publicações'}</span></div>
        ${d.reports.length ? `<div class="card"><h2>Denúncias</h2>${d.reports.map((r) => `<div class="rep"><p><b>${esc(r.by ? r.by.name : 'Alguém')}</b> denunciou ${r.post ? 'uma publicação de ' : r.story ? 'um momento de ' : ''}<a href="/@${r.user.handle}">@${r.user.handle}</a> <time class="muted">${ago(r.at)}</time></p><p>${esc(r.reason)}</p>${r.post ? `<a class="p-quote" href="/p/${r.post.id}"><span class="p-text">${esc(r.post.text || 'Publicação sem texto')}</span></a>` : ''}${r.story ? `<div class="p-quote ${r.story.gone ? 'gone' : ''}">${r.story.gone ? 'O momento já saiu do ar' : `<span class="p-text">${esc(r.story.text || (r.story.media ? '' : 'Momento sem texto'))}</span>${!r.story.media ? '' : r.story.media.type.startsWith('video/') ? `<video src="/media/${r.story.media.id}" controls playsinline preload="metadata"></video>` : `<img src="${picOf(r.story.media)}" alt="Momento denunciado" loading="lazy" />`}`}</div>` : ''}<div class="inline"><button type="button" class="small ghost" data-rep="${r.id}">Resolvida</button>${r.post ? `<button type="button" class="small ghost" data-rmp="${r.post.id}">${I.trash}Apagar publicação</button>` : ''}${r.story && !r.story.gone ? `<button type="button" class="small ghost" data-rms="${r.story.id}">${I.trash}Apagar momento</button>` : ''}</div></div>`).join('')}</div>` : ''}
        <div class="card"><h2>Entrada</h2><label class="inline sw-row"><span>Cadastro aberto<small>Qualquer pessoa com e-mail confirmado cria conta. Desligado, só com convite</small></span><input type="checkbox" class="sw" data-adm="open" ${d.open ? 'checked' : ''} /></label><label class="inline sw-row"><span>Todo mundo pode convidar<small>Desligado, só quem administra cria convites</small></span><input type="checkbox" class="sw" data-adm="invites" ${d.invites === 'all' ? 'checked' : ''} /></label><button type="button" class="small ghost" data-invite>${I.invite}Criar convite</button></div>
        <div class="card"><h2>Atualização</h2><div id="upd">${upd || '<div class="skel" style="height:54px"></div>'}</div>${d.auto.can ? `<label class="inline sw-row"><span>Atualizar sozinho<small>Entre 3h e 6h da manhã, com ninguém em chamada. Só versões que passaram nos testes, e com cópia dos dados antes${d.auto.last ? `. ${d.auto.last.ok ? esc(d.auto.last.text) : 'A última tentativa falhou: ' + esc(d.auto.last.text)}, em ${new Date(d.auto.last.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}</small></span><input type="checkbox" class="sw" data-adm="auto" ${d.auto.on ? 'checked' : ''} /></label>` : ''}</div>
        <div class="card"><h2>Chamadas em qualquer rede</h2>${row(I.phone, d.turn.on ? 'TURN ligado' : 'TURN desligado', d.turn.on ? 'Quando os aparelhos não se acham direto, a chamada passa cifrada pela Cloudflare' : 'Em algumas redes de celular ou empresa a chamada não conecta. A Cloudflare tem um TURN de graça até 1.000 GB por mês', d.turn.on && !d.turn.fixed ? '<button type="button" class="small ghost" data-turnoff>Desligar</button>' : '')}${d.turn.on ? '' : `<details class="turn"><summary>${I.next}<b>Ligar o TURN</b></summary>
          <ol><li>Abra o <a href="https://dash.cloudflare.com/?to=/:account/realtime/turn" target="_blank" rel="noreferrer">TURN no painel da Cloudflare</a> e entre na sua conta.</li><li>Crie uma chave TURN, com o nome que quiser.</li><li>Copie os dois códigos que ela mostra e cole aqui. O segredo só aparece uma vez.</li></ol>
          <form data-turn><label>ID da chave<input name="keyId" autocomplete="off" spellcheck="false" required /></label><label>Segredo da chave<input name="token" type="password" autocomplete="off" required /></label><button class="small">Conferir e ligar</button></form>
          <p class="muted">Acima de 1.000 GB no mês, a Cloudflare cobra 0,05 dólar por GB. Só gasta a chamada que não consegue ir direto.</p></details>`}</div>
        <div class="card"><h2>Servidor</h2>${row(I.copy, 'Cópia de segurança', d.backup && d.backup.dir ? (d.backup.error ? esc(d.backup.error) : `${d.backup.at ? `Última ${ago(Date.parse(d.backup.at) || d.backup.at) === 'agora' ? 'agora' : 'há ' + ago(Date.parse(d.backup.at) || d.backup.at)}` : 'Fazendo a primeira'}, na pasta ${esc(d.backup.dir)}`) : 'Desligada no bismuto.config.json', '')}${keeper()}</div>
        <div class="card"><div class="md-h"><h2>Erros</h2>${d.errors.length ? '<button type="button" class="small ghost" data-noerr>Limpar</button>' : ''}</div><p class="muted">O que quebrou na tela de alguém ou no servidor nos últimos 30 dias. Não diz de quem foi nem guarda o que a pessoa escreveu.</p>${d.errors.map((x) => `<div class="rep err"><p><b>${esc(x.text)}</b></p><p class="muted">${[x.kind === 'tela' ? 'Na tela' : 'No servidor', x.place && `<code>${esc(x.place)}</code>`, x.device && esc(x.device), 'versão ' + esc(x.version), x.n > 1 ? `${count(x.n)} vezes, a última ${ago(x.last) === 'agora' ? 'agora' : 'há ' + ago(x.last)}` : ago(x.last) === 'agora' ? 'agora' : 'há ' + ago(x.last)].filter(Boolean).join(', ')}</p></div>`).join('') || '<p>Nenhum erro por aqui.</p>'}</div>
        <div class="card"><h2>Pessoas</h2>${d.people.length > 8 ? '<input type="search" placeholder="Procurar" aria-label="Procurar pessoa" data-q />' : ''}<div class="plist" data-pl></div></div>`;
      people('');
      return update();
    };
    /** Quem leva a cópia pra outro computador, e quando foi a última. */
    const keeper = () => {
      const who = d.people.filter((p) => p.backup).map((p) => '@' + p.handle).join(', ');
      return row(I.shield, 'Cópia em outro computador', !who ? 'Nenhuma conta de backup. Em Pessoas, abra as opções de uma conta e toque em Tornar conta de backup. Depois entre com ela no app do Windows do computador que vai guardar'
        : `Feita por ${esc(who)}, pelo app do Windows. ${d.copied ? `Última ${ago(d.copied.at) === 'agora' ? 'agora' : 'há ' + ago(d.copied.at)}, com ${plural(d.copied.files, 'arquivo', 'arquivos')}` : 'Nenhuma chegou lá ainda'}`, '');
    };
    const people = (q) => { const f = BzEmojis.fold(q); $('[data-pl]', el).innerHTML = d.people.filter((p) => BzEmojis.fold(p.name + ' ' + p.handle).includes(f)).map((p) => `<div class="prow">${face(p, 's')}<a class="b" href="/@${p.handle}"><b>${esc(p.name)}${BzProfile.seals(p)}</b><small>@${p.handle}${p.banned ? ', suspensa' : ''}, visto há ${ago(p.seen)}</small></a>${`<button type="button" class="ib" data-pm="${p.handle}" aria-label="Opções de ${esc(p.name)}">${I.dots}</button>`}</div>`).join(''); };
    async function update(force) {
      const box = $('#upd', el);
      let u;
      try { u = await api('GET', 'admin/update' + (force ? '?force' : '')); } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
      if (!box.isConnected) return;
      const repo = `<a href="https://github.com/Brasilianite/Bismuto" target="_blank" rel="noreferrer">GitHub</a>`;
      box.innerHTML = upd = u.app ? '<p class="muted">Este servidor veio dentro do app e se atualiza junto com ele. Procure a versão nova pelo app.</p>' : !u.git ? `<p class="muted">Este servidor não foi baixado com o git, então atualize baixando a versão nova no ${repo}.</p>`
        : u.behind ? `<p>Tem ${plural(u.behind, 'novidade', 'novidades')} no ${repo}. Atualize quando quiser, nada muda sozinho.</p><ul class="know">${u.news.slice(0, 8).map((n) => `<li>${esc(n)}</li>`).join('')}</ul><button type="button" class="small" data-up>${I.update}Atualizar agora</button>`
          : `<div class="inline"><span>Tudo em dia (${esc(u.version || d.version)}), direto do ${repo}.</span><span class="spacer"></span><button type="button" class="small ghost" data-chk>Conferir</button></div>`;
    }
    el.onchange = async (e) => { const k = e.target.dataset.adm; if (!k) return; try { d = { ...d, ...(await api('PUT', 'admin', { [k]: k === 'invites' ? (e.target.checked ? 'all' : 'admin') : e.target.checked })) }; saveChip('Salvo'); } catch (x) { oops(x); draw(); } };
    el.onsubmit = (e) => {
      if (!e.target.matches('[data-turn]')) return;
      e.preventDefault();
      const f = e.target;
      busy($('button', f), async () => { d = { ...d, ...(await api('PUT', 'admin', { turn: { keyId: f.keyId.value, token: f.token.value } })) }; draw(); saveChip('TURN ligado. Vale pras próximas chamadas', '', 4000); });
    };
    el.oninput = (e) => { if (e.target.matches('[data-q]')) people(e.target.value); };
    el.onclick = async (e) => {
      const at = (s) => e.target.closest(s);
      let b;
      if ((b = at('[data-chk]'))) return void busy(b, () => update(true));
      if ((b = at('[data-up]'))) {
        return void busy(b, async () => {
          b.innerHTML = '<span class="spin"></span>Atualizando';
          const r = await api('POST', 'admin/update', {});
          if (!r.restart) { saveChip('Já estava em dia'); return update(true); }
          saveChip('Baixado. O Bismuto está reiniciando', 'busy', 60000);
          for (let i = 0; i < 60; i++) { await new Promise((r2) => setTimeout(r2, 2000)); try { const c = await (await fetch('/api/config')).json(); if (c.version) return location.reload(); } catch { /* ainda voltando */ } }
          throw new Error('O Bismuto demorou pra voltar. Olhe a janela do servidor');
        });
      }
      if ((b = at('[data-turnoff]'))) { if (await ask({ title: 'Desligar o TURN?', text: 'As chamadas voltam a depender da ligação direta. Pra ligar de novo, você vai precisar dos dois códigos.', action: 'Desligar' })) busy(b, async () => { d = { ...d, ...(await api('PUT', 'admin', { turn: null })) }; draw(); }); return; }
      if ((b = at('[data-noerr]'))) return void busy(b, async () => { d = { ...d, ...(await api('DELETE', 'admin/errors')) }; draw(); saveChip('Lista limpa'); });
      if ((b = at('[data-rep]'))) return void busy(b, async () => { d = { ...d, ...(await api('DELETE', 'admin/reports/' + b.dataset.rep)) }; draw(); });
      if ((b = at('[data-rmp]'))) { if (await ask({ title: 'Apagar publicação?', text: 'Ela some pra todo mundo.', action: 'Apagar' })) busy(b, async () => { await api('DELETE', 'posts/' + b.dataset.rmp); d = await api('GET', 'admin'); draw(); }); return; }
      if ((b = at('[data-rms]'))) { if (await ask({ title: 'Apagar momento?', text: 'Ele sai do ar pra todo mundo.', action: 'Apagar' })) busy(b, async () => { await api('DELETE', 'stories/' + b.dataset.rms); d = await api('GET', 'admin'); draw(); }); return; }
      if ((b = at('[data-pm]'))) {
        const p = d.people.find((x) => x.handle === b.dataset.pm);
        const set = async (ch) => { try { d = { ...d, ...(await api('PUT', 'admin/users/' + p.handle, ch)) }; draw(); saveChip('Salvo'); } catch (x) { oops(x); } };
        const keep = { icon: I.copy, label: p.backup ? 'Tirar da função de backup' : 'Tornar conta de backup', run: async () => {
          if (!p.backup && !(await ask({ title: `${p.me ? 'A sua conta' : first(p)} vai guardar a cópia?`, text: `Com ${p.me ? 'ela' : 'essa conta'}, o app do Windows baixa tudo do servidor: contas, e-mails, publicações, fotos e as chaves da configuração. As conversas vão cifradas, sem dar pra ler. Use uma conta sua, com uma senha forte, num computador de confiança.`, action: 'Tornar conta de backup' }))) return;
          set({ backup: !p.backup });
        } };
        if (p.me) return menu(b, [keep]);
        return menu(b, [
          keep,
          { icon: I.shield, label: p.admin ? 'Tirar da administração' : 'Tornar administrador', run: async () => { const r = await BzPeople.rank(p); if (r) { d = { ...d, ...r }; draw(); } } },
          { icon: I.lock, label: 'Destrancar conversas', run: () => BzPeople.unlock(p) },
          { icon: I.ban, label: p.banned ? 'Tirar suspensão' : 'Suspender conta', bad: !p.banned, run: async () => { if (p.banned || (await ask({ title: `Suspender ${first(p)}?`, text: 'A pessoa sai na hora e o que ela publicou some até você tirar a suspensão.', action: 'Suspender' }))) set({ banned: !p.banned }); } },
        ]);
      }
    };
    return draw();
  }
  let chatState = '';
  bz.on('look', () => { const el = $('#md-paleta'); if (el) el.outerHTML = palette(); }); // o tema automático trocou com a tela aberta
  bz.on('chat-state', (s) => { if (s === chatState) return; chatState = s; if (tab === 'conversas' && document.body.dataset.page === 'config') show(tab); });
  return { show, jump, admin, TABS };
})();
