/* Menu de emojis com busca em português. Cada item é "emoji palavras de busca"; acento não importa. */
(() => {
  const GROUPS = {
    Objetos: `💻 notebook computador|🖥️ monitor desktop pc computador|⌨️ teclado digitando|🖱️ mouse|📱 celular telefone app|📲 celular instalar baixar|📞 telefone ligação reunião|☎️ telefone fixo|🎧 fone focado música|🎤 microfone apresentação|📅 calendário agenda data|📆 calendário|⏰ despertador alarme hora|⏱️ cronômetro tempo|⏳ ampulheta esperando aguardando|⌛ ampulheta tempo acabou|📝 anotação escrevendo nota|📋 prancheta tarefas|📌 fixado alfinete importante|📎 clipe anexo|📂 pasta arquivos|📁 pasta|🗂️ arquivo organizando|📊 gráfico relatório barras|📈 gráfico subindo crescimento|📉 gráfico caindo queda|📦 caixa pacote entrega|🚚 caminhão entrega levando|🛵 moto entrega motoboy|🏪 loja cliente mercado|🏢 prédio escritório empresa|🏭 fábrica|🧾 recibo nota cupom comanda|💳 cartão pagamento|💰 dinheiro saco|💵 dinheiro nota|🪙 moeda|🖨️ impressora imprimindo|🔧 chave ferramenta consertando manutenção|🔨 martelo construindo|🛠️ ferramentas manutenção arrumando|⚙️ engrenagem configuração|🧰 caixa ferramentas|🔩 parafuso|🧪 teste tubo|🔬 microscópio analisando|🐛 inseto erro|🔍 lupa procurando buscando investigando|🔎 lupa procurando|🔒 cadeado fechado segurança|🔓 cadeado aberto|🔑 chave senha|💡 ideia lâmpada|🔋 bateria carregada|🪫 bateria fraca cansado|🔌 tomada cabo conexão|📡 antena sinal internet|🌐 internet web site|☁️ nuvem servidor|💾 disquete salvar|📧 email|✉️ carta envelope email|💬 conversa mensagem balão chat|🗨️ mensagem balão|📣 megafone aviso anúncio|📢 alto falante aviso|🔔 sino aviso notificação|🔕 silencioso mudo sino|🚧 obra em construção andamento|🎓 formatura estudando faculdade treinamento|📚 livros estudando|📖 livro lendo|✏️ lápis editando|🖊️ caneta|🎨 paleta design arte|📷 câmera foto|📸 câmera flash print|🎥 filmando vídeo|📺 televisão tv|💼 maleta trabalho|🧑‍💻 programador dev pessoa computador|👩‍💻 programadora dev mulher|👨‍💻 programador dev homem|🧑‍🏫 professor ensinando treinamento|🧑‍🔧 mecânico técnico|🤝 aperto mão acordo reunião cliente|🏷️ etiqueta preço versão|🗑️ lixo lixeira apagando`,
    Rostos: `😀 sorriso feliz|😃 sorriso feliz|😄 sorriso feliz alegre|😁 sorriso dentes|😆 risada rindo|😅 suando alívio nervoso|😂 chorando rir risada kkk|🤣 rolando rir risada kkk|🙂 sorriso leve|🙃 cabeça baixo ironia|😉 piscando piscada|😊 feliz corado|😇 anjo santo|🥰 apaixonado amor corações|😍 apaixonado olhos coração|🤩 estrelas uau|😘 beijo|😋 delícia gostoso fome|😛 língua|😜 língua piscando brincadeira|🤪 doido maluco louco|🤑 dinheiro rico|🤗 abraço|🤭 ops risadinha|🤫 silêncio quieto|🤔 pensando dúvida|🫡 continência entendido sim senhor|🤐 boca fechada zíper|🤨 desconfiado sobrancelha|😐 neutro sério|😑 sem expressão|😶 sem boca mudo|🫠 derretendo calor|😏 malicioso|😒 chateado entediado|🙄 revirando olhos|😬 careta tenso|😮‍💨 suspiro alívio cansado|😌 aliviado calmo paz|😔 triste pensativo|😪 sono|😴 dormindo sono|🥱 bocejo sono cansado|😷 máscara doente|🤒 febre doente termômetro|🤕 machucado doente|🤢 enjoo nojo|🤮 vomitando|🤧 espirro gripe|🥵 calor quente|🥶 frio congelando|🥴 tonto bêbado|😵 tonto zonzo|😵‍💫 tonto confuso|🤯 cabeça explodindo chocado|🤠 cowboy|🥳 festa aniversário comemorando|🥸 disfarce|😎 óculos escuros descolado|🤓 nerd óculos|🧐 monóculo analisando|😕 confuso|😟 preocupado|☹️ triste|😮 surpreso uau|😲 chocado surpreso|😳 envergonhado|🥺 por favor pidão|🥹 emocionado|😢 triste choro|😭 chorando muito|😱 grito medo susto|😨 medo|😰 ansioso suando|😞 decepcionado|😩 exausto cansado|😫 exausto cansado|😤 bufando irritado|😡 bravo raiva|😠 bravo irritado|🤬 xingando palavrão raiva|😈 diabo|💀 caveira morto|💩 cocô|🤡 palhaço|👻 fantasma|👽 alienígena et|👾 jogo invasor monstro|🤖 robô|🎃 abóbora halloween`,
    Pessoas: `👋 oi tchau acenando mão|✋ mão pare|🖐️ mão|👌 ok perfeito|🤌 italiano|✌️ paz vitória dois|🤞 dedos cruzados sorte torcendo|🤘 rock|🤙 hang loose liga|👈 esquerda aponta|👉 direita aponta|👆 cima aponta|👇 baixo aponta|👍 joinha positivo ok legal|👎 negativo ruim|✊ punho|👊 soco|👏 palmas parabéns|🙌 mãos cima comemorando|🙏 obrigado por favor rezando|💪 força forte músculo academia|🧠 cérebro pensando|👀 olhos olhando vendo|👂 ouvido escutando|🏃 correndo pressa atrasado|🚶 andando caminhando|🧘 meditando calma yoga|🏋️ academia treino peso|🚴 bicicleta pedalando|🏊 nadando|🛌 dormindo cama|🛀 banho|🤷 sei lá ombros|🤦 facepalm vergonha|🙋 levantando mão eu dúvida|🙆 ok pessoa|🙅 não proibido|💇 cabelo corte|👨‍👩‍👧 família|👶 bebê|🧑‍🍳 cozinheiro cozinhando|🧑‍⚕️ médico saúde|🦸 herói|🧙 mago|🥷 ninja|🎅 papai noel natal|👥 pessoas equipe time|❤️ coração amor vermelho|🧡 coração laranja|💛 coração amarelo|💚 coração verde|💙 coração azul|💜 coração roxo|🖤 coração preto|🤍 coração branco|💔 coração partido`,
    Comida: `☕ café pausa|🍵 chá|🧉 mate chimarrão|🥤 refrigerante copo|🧃 suco|🥛 leite|💧 água gota|🍺 cerveja|🍻 cerveja brinde happy hour|🍷 vinho|🥂 brinde champanhe|🍹 drink|🍽️ almoço almoçando jantar prato restaurante|🍴 talheres almoço|🍕 pizza|🍔 hambúrguer lanche|🍟 batata frita|🌭 cachorro quente|🥪 sanduíche lanche|🌮 taco|🍝 macarrão massa|🍜 lámen sopa|🍣 sushi japonês|🍚 arroz|🥗 salada|🍗 frango|🥩 carne churrasco|🍖 carne churrasco|🥓 bacon|🍳 ovo cozinhando|🍞 pão|🥐 croissant|🧀 queijo|🍿 pipoca|🎂 bolo aniversário|🍰 bolo torta|🍫 chocolate|🍩 rosquinha donut|🍪 biscoito cookie|🍦 sorvete|🍨 sorvete|🍎 maçã|🍌 banana|🍇 uva|🍉 melancia|🍓 morango|🍍 abacaxi|🥭 manga|🍋 limão|🥑 abacate|🥕 cenoura|🌽 milho|🌶️ pimenta`,
    Natureza: `🐶 cachorro|🐱 gato|🐭 rato|🐹 hamster|🐰 coelho|🦊 raposa|🐻 urso|🐼 panda|🐨 coala|🐯 tigre|🦁 leão|🐮 vaca|🐷 porco|🐸 sapo|🐵 macaco|🙈 macaco não vi|🐔 galinha|🐧 pinguim|🦅 águia|🦉 coruja noite|🦆 pato|🐺 lobo|🐴 cavalo|🦄 unicórnio|🐝 abelha|🦋 borboleta|🐌 caracol lento lerdo|🐢 tartaruga lento|🐍 cobra|🐙 polvo|🐳 baleia|🐬 golfinho|🦈 tubarão|🐊 jacaré|🦖 dinossauro|🦥 preguiça|🦫 capivara castor|🌵 cacto|🌴 palmeira férias praia|🌳 árvore|🌱 planta broto|🍀 trevo sorte|🌹 rosa flor|🌻 girassol flor|🌸 flor|☀️ sol dia calor|🌤️ sol nuvem|⛅ nublado|🌧️ chuva|⛈️ tempestade chuva|❄️ neve frio|🌈 arco íris|🌙 lua noite|⭐ estrela|🌟 estrela brilhando|✨ brilho novo|⚡ raio energia rápido|🔥 fogo urgente quente|💥 explosão quebrou|🌊 onda mar|🌎 mundo planeta terra`,
    'Lazer e lugares': `🏠 casa|🏡 casa home office|🏖️ praia férias|⛱️ praia guarda sol|🏥 hospital médico consulta|🏦 banco|🏫 escola|⛪ igreja|🏨 hotel|🚗 carro dirigindo|🚕 táxi|🚌 ônibus|🏍️ moto|🚲 bicicleta|🚦 semáforo trânsito|⛽ posto gasolina|✈️ avião viagem viajando|🧳 mala viagem|🗺️ mapa|📍 local lugar aqui|🚀 foguete lançamento|🛸 disco voador|🚨 sirene urgente emergência|🎉 festa comemorando parabéns|🎊 festa confete|🎁 presente|🎈 balão|🎄 natal árvore|🎆 fogos ano novo|🎮 videogame jogo jogando|🕹️ joystick jogo|🎲 dado jogo|🧩 quebra cabeça|🎯 alvo foco meta|🎳 boliche|⚽ futebol bola jogo|🏀 basquete|🏐 vôlei|🎾 tênis|🏆 troféu campeão|🥇 medalha ouro primeiro|🎸 guitarra música|🎵 música nota|🎶 música|🥁 bateria|🎬 filme cinema|🎭 teatro|💊 remédio|💉 vacina injeção|🦷 dente dentista|🛒 carrinho compras mercado|🧹 vassoura limpeza|👕 camiseta roupa|💎 diamante`,
    Símbolos: `✅ certo feito pronto concluído ok|☑️ marcado feito|✔️ certo ok|❌ erro não errado|⛔ proibido bloqueado|🚫 proibido não perturbe|⚠️ atenção aviso cuidado|❗ exclamação importante|❓ interrogação dúvida pergunta|‼️ urgente exclamação|💯 cem perfeito|🆘 ajuda socorro sos|🆕 novo|🆗 ok|🔴 vermelho ocupado bolinha|🟠 laranja bolinha|🟡 amarelo ausente bolinha|🟢 verde disponível livre online bolinha|🔵 azul bolinha|🟣 roxo bolinha|⚫ preto bolinha|⚪ branco bolinha|🔄 atualizando sincronizando recarregar|🔁 repetir|▶️ play começar|⏸️ pausa pausado|⏹️ parar|⏩ avançar rápido|⬆️ cima subindo|⬇️ baixo baixando|➡️ direita|⬅️ esquerda voltar|➕ mais|➖ menos|💤 dormindo sono zzz|🏁 chegada fim final|🚩 bandeira problema|🇧🇷 brasil bandeira|♻️ reciclar|♾️ infinito|🔗 link corrente`,
  };
  const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const LIST = Object.entries(GROUPS).flatMap(([group, s]) => s.split('|').map((l) => {
    const [emoji, ...words] = l.split(' ');
    return { emoji, group, title: words.join(' '), words: fold(words.join(' ')).split(' ') };
  }));

  /** Todas as palavras digitadas precisam começar alguma palavra do emoji; palavra exata vem antes. */
  function search(q) {
    const raw = q.trim();
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(raw)) return [{ emoji: raw, title: raw }]; // colado ou do teclado do aparelho
    const qs = fold(raw).split(/\s+/).filter(Boolean);
    const exact = (e) => qs.filter((t) => e.words.includes(t)).length;
    return LIST.filter((e) => qs.every((t) => e.words.some((w) => w.startsWith(t)))).sort((a, b) => exact(b) - exact(a));
  }

  /** Abre o painel embaixo do botão ou, sem espaço, em cima. */
  // o clique fora fecha o menu antes do click chegar no botão: aqui fica de quem ele era quando o dedo desceu
  const owner = new Map();
  let was = [];
  document.addEventListener('pointerdown', (e) => { was = [...owner].filter(([p, a]) => p.matches(':popover-open') && a.contains(e.target)); }, true);
  /** Segundo clique no mesmo botão: fecha o menu dele e devolve true, pra não abrir de novo. */
  function again(pop, input) {
    const yes = was.some(([p, a]) => p === pop && a === input) || (pop.matches(':popover-open') && owner.get(pop) === input);
    was = [];
    if (yes && pop.matches(':popover-open')) pop.hidePopover();
    return yes;
  }

  function place(pop, input) {
    owner.set(pop, input);
    pop.showPopover();
    // medidas em px de tela; o left/top é multiplicado pelo zoom do app, por isso a divisão
    const zoom = pop.currentCSSZoom || 1;
    const r = input.getBoundingClientRect();
    const { width, height } = pop.getBoundingClientRect();
    const top = r.bottom + 6 + height <= innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - height);
    pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - width - 8)) / zoom}px`;
    pop.style.top = `${top / zoom}px`;
  }

  /**
   * Liga o menu a um campo: clicar abre, escolher preenche o campo e chama `onPick`.
   * `keep`: continua aberto pra escolher vários, e não mexe no campo. `onClose` roda quando fecha.
   */
  function attach(input, onPick, { keep = false, onClose } = {}) {
    const pop = document.createElement('div');
    pop.className = 'emojipop';
    pop.popover = 'auto'; // fecha sozinho com Esc ou clique fora
    pop.innerHTML = `<div class="ehead"><input type="search" placeholder="Buscar emoji" aria-label="Buscar emoji" maxlength="40" />${keep ? '' : '<button type="button" class="small ghost" data-e="">Tirar</button>'}</div><div class="elist"></div>`;
    document.body.append(pop);
    const q = pop.querySelector('input');
    const list = pop.querySelector('.elist');
    const btn = (e) => `<button type="button" data-e="${e.emoji}" title="${e.title}" aria-label="${e.title}">${e.emoji}</button>`;
    const isOpen = () => pop.matches(':popover-open');

    function render() {
      const found = q.value.trim() ? search(q.value) : null;
      list.innerHTML = '';
      if (found && !found.length) list.innerHTML = '<div class="muted">Nenhum emoji com esse nome</div>';
      else if (found) {
        const g = document.createElement('div');
        g.className = 'egrid';
        // o texto digitado entra aqui, então nada de innerHTML
        for (const e of found) {
          const b = document.createElement('button');
          Object.assign(b, { type: 'button', title: e.title, textContent: e.emoji });
          b.dataset.e = e.emoji;
          g.append(b);
        }
        list.append(g);
      } else list.innerHTML = Object.keys(GROUPS).map((g) => `<h4>${g}</h4><div class="egrid">${LIST.filter((e) => e.group === g).map(btn).join('')}</div>`).join('');
      list.scrollTop = 0;
    }
    function open() {
      q.value = '';
      render();
      place(pop, input);
      q.focus();
    }
    function pick(emoji) {
      if (keep) return void onPick(emoji);
      input.value = emoji;
      pop.hidePopover();
      if (onPick) onPick(emoji);
    }

    // o clique fora já fecha o menu antes do click: sem isso, clicar no campo reabriria na hora
    let wasOpen = false;
    input.addEventListener('pointerdown', () => { wasOpen = isOpen(); });
    input.addEventListener('click', () => { if (!wasOpen) open(); wasOpen = false; });
    input.addEventListener('keydown', (e) => {
      if (!['Enter', ' ', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      open();
    });
    pop.addEventListener('toggle', (e) => { if (e.newState === 'closed' && onClose) onClose(); });
    q.addEventListener('input', render);
    q.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = q.value.trim() && list.querySelector('[data-e]');
      if (!first) return;
      pick(first.dataset.e);
      if (keep) q.select(); // já dá pra digitar o próximo
    });
    pop.addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (b) pick(b.dataset.e); });
    window.addEventListener('resize', () => { if (isOpen()) pop.hidePopover(); });
  }

  window.BzEmojis = { LIST, search, attach, place, again, fold };
})();
