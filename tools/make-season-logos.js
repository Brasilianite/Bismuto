// Gera, em web/images: logo.png (a logo sem a borda vazia), logo-<data>.png (vestida pra cada data comemorativa),
// arte-<data>.png (só o enfeite, pra animação do clique) e os ícones do app instalado. Rodar com: npm run logos
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { AT, FRAME } = require('../web/js/logo-fun'); // onde a logo fica em cada desenho

const dir = path.join(__dirname, '..', 'web', 'images');
const url = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
const star = (x, y, r, c) => `<path fill="${c}" d="M${x} ${y - r}Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y}Q${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r}Q${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y}Q${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}Z"/>`;
const rays = (x, y, a, b, n, c) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return `<path d="M${x + Math.cos(t) * a} ${y + Math.sin(t) * a}L${x + Math.cos(t) * b} ${y + Math.sin(t) * b}" stroke="${c}" stroke-width="11" stroke-linecap="round"/>`; }).join('');
const flag = (inner) => `<g transform="translate(262 292) rotate(-6 100 80)"><rect x="-6" y="-6" width="212" height="150" rx="18" fill="#26352B" opacity=".28"/><rect width="200" height="138" rx="14" fill="#fff"/>${inner}</g>`;
// desenho por cima da logo, num quadro de 480
const ART = {
  natal: '<g transform="rotate(8 250 150)"><path d="M168 160C172 78 226 14 300 18C356 22 392 66 396 128C376 98 352 88 330 92C338 118 336 142 332 162Z" fill="#d7263d"/><path d="M300 18C356 22 392 66 396 128C376 98 352 88 330 92C324 62 314 38 300 18Z" fill="#a81730"/><path d="M196 128C206 84 232 52 266 38" stroke="#ef6a79" stroke-width="9" stroke-linecap="round" fill="none"/><rect x="150" y="140" width="204" height="44" rx="22" fill="#fff"/><path d="M160 168Q250 186 344 168" stroke="#dfe7ea" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="398" cy="142" r="27" fill="#fff"/><circle cx="405" cy="149" r="17" fill="#e6edef"/></g>',
  anonovo: rays(386, 96, 30, 72, 10, '#ffd35c') + rays(82, 112, 20, 50, 8, '#A9D943') + rays(422, 252, 16, 38, 8, '#ff8f6b') + star(386, 96, 26, '#fff3c4') + star(82, 112, 18, '#F0F2AC') + star(422, 252, 14, '#ffe2d6') + star(56, 256, 24, '#ffd35c') + star(170, 44, 18, '#ffd35c') + star(300, 34, 13, '#A9D943'),
  carnaval: '<g transform="translate(254 196) scale(.86) translate(-230 -146)"><path d="M150 96C120 40 128 0 146 -12C176 14 184 60 180 100Z" fill="#17c3a2"/><path d="M196 92C184 20 206 -14 230 -22C254 -14 276 20 264 92Z" fill="#ffcf33"/><path d="M310 96C340 40 332 0 314 -12C284 14 276 60 280 100Z" fill="#3ba4ff"/><path d="M86 108C140 78 196 86 230 106C264 86 320 78 374 108C386 172 344 214 296 208C262 204 246 178 230 178C214 178 198 204 164 208C116 214 74 172 86 108Z" fill="#c2217f"/><path d="M86 108C140 78 196 86 230 106V178C214 178 198 204 164 208C116 214 74 172 86 108Z" fill="#7b2fe0"/><path d="M124 146C146 122 184 126 202 152C180 174 146 176 124 146Z" fill="#26352B"/><path d="M336 146C314 122 276 126 258 152C280 174 314 176 336 146Z" fill="#26352B"/><circle cx="230" cy="104" r="15" fill="#ffcf33"/></g><rect x="50" y="250" width="18" height="28" rx="4" fill="#ffcf33" transform="rotate(25 59 264)"/><rect x="420" y="230" width="18" height="28" rx="4" fill="#17c3a2" transform="rotate(-30 429 244)"/><rect x="60" y="96" width="18" height="28" rx="4" fill="#ff5fb0" transform="rotate(40 69 110)"/><circle cx="430" cy="130" r="11" fill="#3ba4ff"/>',
  tiradentes: flag('<path d="M100 20L150 110H50Z" fill="none" stroke="#c1272d" stroke-width="17" stroke-linejoin="round"/>'),
  junina: '<g transform="rotate(-7 246 150)"><path d="M176 158C172 92 196 58 244 56C294 58 318 92 314 158Z" fill="#e3b65b"/><path d="M244 56C294 58 318 92 314 158H262C268 118 262 82 244 56Z" fill="#c9963c"/><path d="M174 136Q245 156 316 136L315 164Q245 182 175 164Z" fill="#c1272d"/><path d="M96 164Q246 122 394 164Q410 174 392 186Q246 214 98 186Q80 174 96 164Z" fill="#edc873"/><path d="M96 164Q246 122 394 164Q246 196 96 164Z" fill="#d8a64a"/><path d="M174 140Q245 160 316 140L315 164Q245 182 175 164Z" fill="#c1272d"/><path d="M200 96L216 88M232 78L248 74M268 84L284 94M204 122L222 118M268 118L286 122" stroke="#a87a2a" stroke-width="6" stroke-linecap="round"/><path d="M84 176L62 166M88 184L66 188M404 176L428 168M402 184L426 190" stroke="#edc873" stroke-width="6" stroke-linecap="round"/><g transform="translate(300 150)"><circle cx="0" cy="-15" r="11" fill="#fff"/><circle cx="14" cy="-5" r="11" fill="#fff"/><circle cx="9" cy="12" r="11" fill="#fff"/><circle cx="-9" cy="12" r="11" fill="#fff"/><circle cx="-14" cy="-5" r="11" fill="#fff"/><circle r="9" fill="#ffcf33"/></g></g>',
  patria: flag('<rect x="8" y="8" width="184" height="122" rx="9" fill="#0b9444"/><path d="M100 18L182 69L100 120L18 69Z" fill="#ffd93b"/><circle cx="100" cy="69" r="31" fill="#1b3f94"/><path d="M71 61Q102 54 129 78" stroke="#fff" stroke-width="7.500" fill="none"/>'),
  halloween: '<g transform="translate(250 172) rotate(9) scale(.8) translate(-243 -158)"><path d="M150 146C176 100 196 20 244 -22C276 -34 318 -10 330 10C300 6 290 14 294 30C304 80 316 120 332 146Z" fill="#4a2a72"/><path d="M62 158Q240 118 420 158Q410 192 240 196Q72 192 62 158Z" fill="#3a1f5c"/><path d="M146 126Q240 160 328 126L333 148Q240 182 142 148Z" fill="#A9D943"/><rect x="217" y="134" width="44" height="34" rx="6" fill="none" stroke="#ffd35c" stroke-width="9"/></g><path transform="translate(38 -166)" d="M330 392Q344 366 360 380Q368 366 376 380Q392 366 406 392Q424 388 440 404Q414 404 404 424Q390 414 368 434Q346 414 332 424Q322 404 296 404Q312 388 330 392Z" fill="#8f5cd0"/><path transform="translate(-188 -190) scale(.7) translate(40 250)" d="M330 392Q344 366 360 380Q368 366 376 380Q392 366 406 392Q424 388 440 404Q414 404 404 424Q390 414 368 434Q346 414 332 424Q322 404 296 404Q312 388 330 392Z" fill="#8f5cd0"/>',
  finados: '<g transform="translate(14 22)"><circle cx="372" cy="252" r="70" fill="#ffd98a" opacity=".34"/><path d="M372 178C402 216 408 236 400 256C394 274 350 274 344 256C336 236 346 216 372 178Z" fill="#ffb53d"/><path d="M372 216C386 236 388 246 384 258C380 266 364 266 360 258C356 246 360 234 372 216Z" fill="#fff4cf"/><path d="M372 262V286" stroke="#4a4358" stroke-width="8" stroke-linecap="round"/><path d="M326 294Q372 274 418 294V422H326Z" fill="#f4eee2"/><path d="M386 284Q404 286 418 294V422H386Z" fill="#d9d2b8"/><path d="M326 294Q338 286 352 284V330Q352 342 342 342T332 330Z" fill="#fff"/><rect x="304" y="414" width="136" height="24" rx="12" fill="#A1A60A"/></g>',
};

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html,<canvas></canvas>');
  const run = (js) => w.webContents.executeJavaScript(`(async()=>{const im=(s)=>new Promise((r,e)=>{const i=new Image();i.onload=()=>r(i);i.onerror=e;i.src=s});
    const cv=(n)=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.imageSmoothingQuality='high';return [c,g]};${js}})()`);
  const save = (name, png) => { fs.writeFileSync(path.join(dir, name), Buffer.from(png.split(',')[1], 'base64')); console.log('web/images/' + name); };
  // a original tem uma borda vazia em volta: corta num quadrado do tamanho do desenho, sem mexer nele
  save('logo.png', await run(`const a=await im(${JSON.stringify(url('logoBrasilianite.png'))});const [c,g]=cv(a.width);g.drawImage(a,0,0);
    const d=g.getImageData(0,0,c.width,c.height).data;let [x0,y0,x1,y1]=[c.width,c.height,0,0];for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>12){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
    const s=Math.max(x1-x0,y1-y0)+8;const [o,h]=cv(320);h.drawImage(a,(x0+x1-s)/2,(y0+y1-s)/2,s,s,0,0,320,320);return o.toDataURL('image/png')`));
  const logo = url('logo.png');
  for (const [id, svg] of Object.entries(ART)) {
    const [x, y, size] = AT[id];
    const art = 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAME} ${FRAME}" width="${FRAME}" height="${FRAME}">${svg}</svg>`).toString('base64');
    const pngs = await run(`const [a,b]=await Promise.all([im(${JSON.stringify(logo)}),im(${JSON.stringify(art)})]);return [true,false].map((full)=>{const [c,g]=cv(320);g.scale(320/${FRAME},320/${FRAME});
      if(full)g.drawImage(a,${x},${y},${size},${size});g.drawImage(b,0,0,${FRAME},${FRAME});return c.toDataURL('image/png')})`);
    pngs.forEach((png, i) => save(`${i ? 'arte' : 'logo'}-${id}.png`, png));
  }
  // ícones do app instalado: a logo no verde da marca. O "maskable" tem folga porque o celular corta em círculo
  for (const [name, n, part] of [['icon-192.png', 192, 0.8], ['icon-512.png', 512, 0.8], ['icon-maskable.png', 512, 0.62]]) {
    save(name, await run(`const a=await im(${JSON.stringify(logo)});const [c,g]=cv(${n});g.fillStyle='#26352B';g.fillRect(0,0,${n},${n});const s=${n * part};g.drawImage(a,(${n}-s)/2,(${n}-s)/2,s,s);return c.toDataURL('image/png')`));
  }
  if (process.argv[2] && process.argv[2].endsWith('.png')) { // amostra de todas juntas, pra conferir
    const all = ['logo.png', ...Object.keys(ART).map((id) => `logo-${id}.png`)].map(url);
    const png = await run(`const c=document.createElement('canvas');c.width=1400;c.height=700;const g=c.getContext('2d');g.fillStyle='#18221c';g.fillRect(0,0,1400,350);g.fillStyle='#F8F7F1';g.fillRect(0,350,1400,350);const L=${JSON.stringify(all)};
      for(let i=0;i<L.length;i++){const m=await im(L[i]);const x=(i%5)*280,y=Math.floor(i/5)*350;g.drawImage(m,x+10,y+10,256,256);g.drawImage(m,x+20,y+280,42,42);g.drawImage(m,x+90,y+290,28,28)}return c.toDataURL('image/png')`);
    fs.writeFileSync(process.argv[2], Buffer.from(png.split(',')[1], 'base64'));
  }
  app.exit(0);
});
