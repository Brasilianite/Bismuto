// Gera desktop/icon.ico e desktop/icon.png. O Windows usa tamanhos bem pequenos e, quando o arquivo só tem o grande,
// encolhe sozinho e fica pixelado: aqui cada tamanho é desenhado na medida. Rodar com o Electron: npm run icone
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 72, 96, 128, 256];
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'web', 'images', 'logoBrasilianite.png')).toString('base64');

/** Um .ico com os tamanhos menores sem compressão (o Explorer se dá melhor assim) e o 256 em PNG. */
function ico(list) {
  const parts = list.map(({ n, rgba, png }) => {
    if (n === 256) return png;
    const line = Math.ceil(n / 32) * 4;
    const b = Buffer.alloc(40 + n * n * 4 + line * n);
    b.writeUInt32LE(40, 0); b.writeInt32LE(n, 4); b.writeInt32LE(n * 2, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(32, 14); b.writeUInt32LE(n * n * 4, 20);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [s, d] = [((n - 1 - y) * n + x) * 4, 40 + (y * n + x) * 4];
      b[d] = rgba[s + 2]; b[d + 1] = rgba[s + 1]; b[d + 2] = rgba[s]; b[d + 3] = rgba[s + 3];
      if (!rgba[s + 3]) b[40 + n * n * 4 + y * line + (x >> 3)] |= 128 >> (x & 7);
    }
    return b;
  });
  const head = Buffer.alloc(6 + 16 * list.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(list.length, 4);
  let at = head.length;
  list.forEach(({ n }, i) => {
    const o = 6 + i * 16;
    head[o] = head[o + 1] = n === 256 ? 0 : n;
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(parts[i].length, o + 8); head.writeUInt32LE(at, o + 12);
    at += parts[i].length;
  });
  return Buffer.concat([head, ...parts]);
}

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html,<canvas></canvas>');
  const out = await w.webContents.executeJavaScript(`(async()=>{
    const a=new Image();a.src=${JSON.stringify(logo)};await a.decode();
    const cv=(n)=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.imageSmoothingQuality='high';return [c,g]};
    const [c0,g0]=cv(a.width);g0.drawImage(a,0,0);const d=g0.getImageData(0,0,a.width,a.width).data;
    let [x0,y0,x1,y1]=[1e9,1e9,0,0];for(let y=0;y<a.width;y++)for(let x=0;x<a.width;x++)if(d[(y*a.width+x)*4+3]>12){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
    const side=Math.max(x1-x0,y1-y0);
    return ${JSON.stringify([...SIZES, 512])}.map((n)=>{
      // desenha 8 vezes maior e vai cortando pela metade: é o que deixa a borda lisa
      const big=n*8;let [c,g]=cv(big);
      g.fillStyle='#26352B';g.beginPath();g.roundRect(0,0,big,big,big*.22);g.fill();
      const s=big*(n<=32?.94:.84);const k=s/side;g.drawImage(a,x0,y0,x1-x0,y1-y0,(big-(x1-x0)*k)/2,(big-(y1-y0)*k)/2,(x1-x0)*k,(y1-y0)*k);
      for(let m=big/2;m>=n;m/=2){const [e,h]=cv(m);h.drawImage(c,0,0,m,m);c=e;g=h}
      return {n,rgba:Array.from(g.getImageData(0,0,n,n).data),png:c.toDataURL('image/png')}})})()`);
  const list = out.map((x) => ({ n: x.n, rgba: Buffer.from(x.rgba), png: Buffer.from(x.png.split(',')[1], 'base64') }));
  fs.writeFileSync(path.join(root, 'desktop', 'icon.ico'), ico(list.filter((x) => x.n <= 256)));
  fs.writeFileSync(path.join(root, 'desktop', 'icon.png'), list.at(-1).png);
  console.log('desktop/icon.ico com', SIZES.join(', '), 'e desktop/icon.png');
  app.exit(0);
});
