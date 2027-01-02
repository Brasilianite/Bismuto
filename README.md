<img src="web/images/logoBrasilianite.png" alt="" width="96" />

# Bismuto

Uma rede social fácil e "secreta" que permite comunicação rápida, compartilhamento de tela e arquivos sem envolver grandes empresas, completamente open-source.

Você liga o Bismuto no seu computador, chama as pessoas por convite, e as publicações, fotos e conversas ficam com você.

## O que tem

- **Feed** com texto, fotos, vídeos, GIFs, enquetes e links. Dá pra publicar pra todo mundo ou só pra amigos (quem você segue e te segue de volta).
- **Seis reações**, comentários com respostas, republicar, citar, salvar, `@menções` e `#assuntos` em alta.
- **Momentos** que somem em 24 horas.
- **Perfis** com capa, foto, cor, recado e conquistas.
- **Conversas cifradas de ponta a ponta**, em dupla ou em grupo, com áudio, arquivos, reações, mensagens temporárias e agendadas.
- **Grupos** com administradores, permissões e stickers próprios, e **reações e sons** em qualquer chamada.
- **Chamadas** de voz e vídeo com compartilhamento de tela.
- **Logo vestida pra cada data**, com neve no Natal que junta no fundo da tela.
- Tema claro e escuro, no computador e no celular, e apps pro Windows e pro Android.

## Cada Bismuto é separado

Não existe um Bismuto central. Cada pessoa que hospeda tem o seu, com as próprias contas, publicações e conversas, e a conta de um não entra no outro. Baixar o app ou este código não leva ninguém pro servidor de outra pessoa.

- **Quer entrar no de alguém?** Peça o endereço e um convite pra quem hospeda.
- **Quer ter o seu?** Siga abaixo. O login usa um projeto do Firebase, e cada Bismuto precisa do próprio.

## Hospedar pelo app do Windows

É o jeito mais fácil: não precisa baixar o projeto, instalar o Node.js nem mexer em arquivo.

1. Instale o app, em [Releases](https://github.com/Brasilianite/Bismuto/releases).
2. Na primeira tela, clique em **Hospedar neste computador**. O app explica o que é hospedar e pede pra confirmar.
3. Siga os passos do Firebase. O app confere cada um antes de continuar.
4. No fim ele baixa o túnel da Cloudflare, liga o servidor e abre a tela pra você criar a primeira conta, que administra tudo.

A configuração, os dados e as cópias de segurança ficam na pasta `Bismuto`, dentro da sua pasta de usuário. O servidor se atualiza junto com o app. O ícone perto do relógio desliga, copia o endereço da internet e mostra o registro. Fechar a janela não desliga nada. Sair do app desliga.

O resto deste README serve pra quem hospeda pelo código. As opções do `bismuto.config.json` e do `.env` valem pros dois: no app, os arquivos ficam nessa pasta `Bismuto`.

## App pro Android

O `.apk` fica em [Releases](https://github.com/Brasilianite/Bismuto/releases). Baixe pelo celular, abra o arquivo e deixe o navegador instalar apps quando o Android perguntar. Na primeira tela, cole o endereço ou o convite.

Ele abre o Bismuto por um endereço interno que não muda, então o login e as conversas continuam quando o link do túnel troca. Durante uma chamada, o microfone segue ligado com a tela apagada. Com o app fechado ele não recebe avisos, porque não usa o serviço de notificações do Google.

Pra montar o seu, a partir do código:

1. `npm run chave-android` cria a chave que assina o app e mostra os dois segredos pra colocar no GitHub. **Guarde uma cópia dela**: sem a mesma chave, ninguém consegue atualizar por cima.
2. A cada etiqueta `v1.2.3`, o GitHub monta o instalador do Windows e o APK e põe os dois na página de versões.
3. `npm run test:android` testa a ponte do app contra um servidor de verdade, sem precisar de celular.

## Hospedar pelo código

Precisa do [Node.js](https://nodejs.org) 22.13 ou mais novo.

```
git clone https://github.com/Brasilianite/Bismuto.git
cd Bismuto
npm ci --omit=dev
```

Copie `bismuto.config.example.json` pra `bismuto.config.json` e preencha com o Firebase (abaixo). Depois:

```
npm start
```

No Windows, o app também liga essa cópia: em **Hospedar neste computador**, clique em **Já tenho a pasta do Bismuto** e escolha ela uma vez. Daí em diante ele liga junto com o app, sem terminal. O arquivo `Iniciar Bismuto.bat` continua funcionando pra quem prefere.

Na primeira vez aparece um link de convite no terminal. **A conta criada por ele administra o Bismuto**, então abra você. O resto das pessoas entra pelos convites que vocês criarem.

## Login com o Firebase

O Firebase só confere quem está entrando. Publicações e conversas nunca passam por ele.

1. Crie um projeto em [console.firebase.google.com](https://console.firebase.google.com). O plano grátis serve.
2. Em **Authentication**, clique em **Vamos começar** e, na aba **Método de login**, ative **Google** e **E-mail/senha**.
3. Em **Configurações do projeto**, crie um **app da Web** e copie `apiKey`, `authDomain`, `projectId` e `appId` pro `bismuto.config.json`. Esses quatro não são segredo: toda página com Firebase mostra os seus.
4. Em **Authentication**, **Configurações**, **Domínios autorizados**, coloque o endereço do seu Bismuto (ex.: `bismuto.seudominio.com`). Sem isso o botão do Google não funciona por ele.

### Ponto de encontro (pra quem usa o endereço de teste)

O endereço de teste muda toda vez que o Bismuto liga. Com o ponto de encontro, o servidor deixa o endereço atual no Firestore do seu projeto e o app de quem já entrou acha ele sozinho, com o mesmo login e as mesmas conversas.

1. No Firebase, em **Firestore Database**, crie o banco `(default)` no modo de produção. O plano grátis serve.
2. Em **Regras**, cole o conteúdo de `firestore.rules` e publique.
3. Deixe o login por **E-mail/senha** ligado: o servidor cria uma conta só dele (`ponto-...@bismuto.invalid`) pra poder gravar. Não apague ela em **Authentication**.

O endereço vai cifrado e assinado, e a chave só chega a quem tem conta no seu Bismuto. Quem for removido ainda consegue descobrir o endereço, mas não entrar. Vale pros apps. No navegador, use o endereço fixo do Cloudflare Pages, mais abaixo, ou um domínio próprio.

## Colocar na internet com o Cloudflare Tunnel

O servidor só escuta no próprio computador. Quem leva pra internet é o `cloudflared`, com https e sem abrir porta no roteador.

```
winget install --id Cloudflare.cloudflared
```

**Endereço fixo (recomendado).** Precisa de um domínio na sua conta da Cloudflare.

1. No painel da Cloudflare, crie um túnel do tipo **Cloudflared** e copie o token (o texto comprido do comando de instalação).
2. Aponte um endereço público dele, como `bismuto.seudominio.com`, pro serviço `http://localhost:8790`.
3. No `bismuto.config.json`:

```json
"url": "https://bismuto.seudominio.com",
"tunnel": { "token": "o token do túnel" }
```

O `npm start` liga o servidor e o túnel juntos. O token é segredo: o `bismuto.config.json` já fica fora do git.

**Endereço de teste.** Troque por `"tunnel": "quick"` e o endereço aparece no terminal. Ele muda toda vez que liga, e pra entrar com o Google precisa ir pros domínios autorizados do Firebase. Entrar com e-mail e senha funciona direto.

O plano grátis da Cloudflare aceita até 100 MB por envio. O Bismuto manda os arquivos em pedaços, então isso não atrapalha.

## Endereço fixo e grátis no Cloudflare Pages (opcional)

Um endereço `.pages.dev` que abre o seu Bismuto em qualquer navegador e nunca muda, mesmo com o endereço de teste do túnel trocando. O site só leva os pedidos: ele acha o servidor pelo ponto de encontro, confere a assinatura e repassa. Publicações, conversas e perfis continuam no computador de quem hospeda, e com ele desligado o site mostra uma página de fora do ar.

Precisa do ponto de encontro ligado e tem que ser montado onde está a pasta `data` do servidor, porque a chave sai dela. Sem isso, o comando monta só um site de criar conta.

```
npm run conta -- publicar
```

Na primeira vez o navegador abre pra você entrar na Cloudflare, e o projeto é criado sozinho. Depois:

1. No Firebase, coloque o endereço `.pages.dev` que apareceu nos domínios autorizados.
2. No `bismuto.config.json`, coloque `"signupUrl": "https://o-endereco.pages.dev"` e ligue o Bismuto de novo. O botão de criar conta do app passa a abrir esse site.

Os convites passam a sair com esse endereço, e o login com o Google funciona por ele. Qualquer pessoa que souber o endereço vê a tela de entrada, mas criar conta continua dependendo de convite. O plano grátis da Cloudflare aceita 100 mil pedidos por dia.

A pasta `dist/conta` leva a chave do ponto de encontro, então não mande ela pra ninguém. Publicar de novo só é preciso quando este código mudar.

## Chamadas em qualquer rede

A voz e o vídeo vão direto de um aparelho pro outro. Em algumas redes de celular ou empresa isso não passa, e é preciso um servidor TURN. A Cloudflare tem um, de graça até 1.000 GB por mês: crie uma chave TURN em **Realtime** e cole os dois códigos em **Administração**, **Chamadas em qualquer rede**. O Bismuto confere a chave antes de guardar. Quem preferir pode colocar em `"turn": { "keyId": "", "token": "" }`, no `bismuto.config.json`.

## Busca de GIFs

A busca usa o KLIPY. Crie uma chave de graça em [partner.klipy.com](https://partner.klipy.com), copie o `.env.example` com o nome `.env` e coloque a chave nele:

```
BISMUTO_KLIPY=sua-chave
```

Ligue o Bismuto de novo e pronto, os GIFs funcionam pra todo mundo.

## Atualizações

Tudo vem deste repositório, e nada é instalado sem você mandar.

- **Servidor instalado pelo app:** vem dentro do app e se atualiza junto com ele.
- **Servidor ligado pelo código:** em Administração aparece quando saiu coisa nova, com o que mudou e o botão de atualizar. Quem quiser liga **Atualizar sozinho**: entre 3h e 6h da manhã, com ninguém em chamada, ele faz uma cópia dos dados e pega a versão que passou nos testes. Vem desligado.
- **App do Windows:** avisa quando sai uma versão em [Releases](https://github.com/Brasilianite/Bismuto/releases) e pergunta se quer atualizar. Dá pra deixar pra depois.

Pra publicar uma versão do app, escreva as novidades em `desktop/notas.md`, crie a etiqueta e o GitHub monta o instalador:

```
git tag v1.0.1
git push origin v1.0.1
```

## O que é secreto e o que não é

- **Conversas** (texto, arquivos, nome e foto dos grupos) são cifradas no aparelho. Quem cuida do servidor não consegue ler. Ele ainda sabe quem fala com quem e quando.
- **Publicações, momentos e perfis** ficam no servidor sem essa cifra: quem cuida dele consegue ver. Só quem tem conta vê o resto.
- **O disco:** as publicações, fotos, momentos e perfis ficam na pasta `data` sem cifra. Pra proteger se alguém levar o computador, ligue a criptografia do disco (BitLocker no Windows Pro) onde está a pasta, e também no disco da segunda cópia.
- **Senha das conversas:** crie a sua em Conversas. Sem ela, quem perde o aparelho perde as mensagens, e ninguém consegue recuperar.
- O túnel passa pela Cloudflare, que vê o tráfego das publicações, mas não o conteúdo das conversas.
- **Avisos com o Bismuto fechado:** no navegador e no iPhone eles passam pelo serviço de avisos do próprio navegador (Google, Mozilla, Apple ou Microsoft), cifrados daqui até o aparelho. No app de Android, vêm direto do seu servidor. O aviso diz quem mandou e onde, nunca a mensagem, porque o servidor não consegue ler.

## Guardar uma cópia

Tudo fica na pasta `data`. O servidor guarda sozinho uma segunda cópia na pasta `backup`, do lado dela, com os últimos 14 dias.

Essa cópia salva você de um engano, mas não de um disco quebrado. Pra guardar em outro disco, coloque `"backupDir": "D:/copias/bismuto"` no `bismuto.config.json`. Pra desligar, use `"backupDir": false`.

### Em outro computador, pela conta de backup

1. Crie uma conta só pra isso, com uma senha forte.
2. Em Administração, na lista de Pessoas, abra as opções dela e toque em **Tornar conta de backup**.
3. No computador que vai guardar, instale o app do Windows e entre com essa conta. Deixe o app abrir junto com o computador.

A cada 6 horas, com o app aberto, ele baixa o que é novo pra pasta `Cópia do Bismuto`, dentro de Documentos. Em **Ajustes, Conta** dá pra ver quando foi a última, trocar a pasta e copiar na hora. Administração também mostra a última.

Quem entra nessa conta consegue baixar tudo que o servidor guarda, inclusive os e-mails e as chaves da configuração. As conversas continuam cifradas. As mensagens temporárias não vão na cópia.

### Voltar com uma cópia

Serve pras duas: a da pasta `backup` e a do outro computador.

1. No aparelho novo, baixe o Bismuto e rode `npm ci`. No mesmo aparelho, desligue o servidor.
2. Leve a pasta da cópia pra ele e rode:

```
npm run restaurar -- "D:/Cópia do Bismuto"
```

3. Ligue com `npm start`.

Ele usa a cópia mais nova. Pra voltar a um dia, coloque a data no fim, como `2027-01-02`. O que já estava na pasta de dados não é apagado, só muda de nome. Se não tiver `bismuto.config.json`, ele também vem da cópia.

## Mexer no código

```
npm ci
npm run dev
npm test
```

O `npm run testar` abre uma versão de teste desta pasta em http://localhost:8791, com gente de mentira pra entrar num clique e sem encostar nos dados de verdade. Use pra experimentar uma mudança antes do commit.

O `npm run dev` liga o emulador de login do Firebase, então não precisa de projeto nem de senha de verdade.

| Pasta | O que tem |
| --- | --- |
| `iniciar.js` | liga o servidor e o túnel, e religa depois de atualizar |
| `server` | servidor em Node, com SQLite e WebSocket |
| `web` | o site, sem etapa de build |
| `conta` | o site de criar conta, pro Cloudflare Pages |
| `desktop` | o app do Windows, em Electron |
| `tools` | desenvolvimento, bibliotecas e as logos das datas |

feito pela [Brasilianite](https://brasilianite.pages.dev/), [@brasilianite.br](https://www.instagram.com/brasilianite.br/)
