import * as THREE from 'three';

// One atlas per storey count. Front elevation has its own physical trim and windows.
export const shell = new THREE.BoxGeometry();
const uv = shell.attributes.uv;
for (let i = 0; i < uv.count; i++) {
  const plain = i >= 8 && i < 20;
  uv.setX(i, (plain ? 0.5 : 0) + .002 + uv.getX(i) * .496);
  if (i >= 8 && i < 16) uv.setY(i, .4 + uv.getY(i) * .2);
}
const cache = new Map<number, THREE.Texture>();
export function streetMap(floors: number) {
  const saved = cache.get(floors);
  if (saved) return saved;
  const canvas = document.createElement('canvas');
  canvas.width = floors ? 1024 : 512;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  let state = 5371;
  const rnd = () => (state = state * 16807 % 2147483647) / 2147483647;
  function rect(x:number,y:number,w:number,h:number,color:string) {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  }
  if (floors) {
    rect(0,0,1024,512,'#fffaf0');
    for (let i=0;i<460;i++) rect(rnd()*1024,0,rnd()*14,8+rnd()**3*190,'#57372008');
    for (let i=0;i<80;i++) rect(0,i,1024,1,'rgba(50,30,10,'+(.32*(1-i/80)**3)+')');
    rect(0,460,1024,52,'#846f59');
    rect(0,455,1024,5,'#534539');
    for (let f=0; f<floors; f++) {
      c.save();
      c.scale(1, 2/floors);
      c.translate(0,256*f);
      rect(0,0,1024,6,'#927e68');
      rect(0,6,1024,7,'#ffffff');
      for (const x of [68,218,368]) {
        rect(x-8,77,104,117,'#62463545');
        rect(x-5,74,86,110,'#72584a');
        rect(x,80,76,98,'#182325');
        rect(x+6,88,64,82,rnd()>.5?'#53636a':'#364349');
        rect(x+7,90,18,78,'#dac69877');
        for(let j=11;j<74;j+=11) rect(x+j,80,2,98,'#1c1918');
        for(let j=94;j<176;j+=19) rect(x,j,76,2,'#211e1c');
        rect(x+36,80,5,98,'#181313');
        rect(x-14,74,108,26,'#140f0c66');
        rect(x-16,66,108,9,'#fffbee');
        rect(x-12,75,104,6,'#594c3f');
        rect(x-9,182,94,6,'#fbefd5');
      }
      c.restore();
    }
  } else {
    rect(0,0,512,512,'#77746e');
    for(let i=0;i<180;i++) rect(rnd()*512,rnd()*512,rnd()*80,rnd()*23,'#382f280c');
    for(const y of [0,512]) {
      const dir=y? -1:1;
      for(let i=0;i<512;i++) rect(i,y,1,dir*(28+rnd()*28),'#caa77759');
      for(let i=0;i<512;i+=32) rect(i,y,30,dir*18,rnd()>.5?'#a28f79':'#908374');
      rect(0,y+dir*18,512,dir*4,'#493e35');
    }
    c.beginPath(); c.arc(140,96,21,0,Math.PI*2); c.fillStyle='#454342'; c.fill();
    c.strokeStyle='#aaa194'; c.lineWidth=3; c.stroke();
    for(let i=-10;i<=10;i+=5) rect(127,96+i,26,2,'#242424');
  }
  for(let i=0;i<36000;i++) rect(rnd()*canvas.width,rnd()*512,1+rnd()*2,1+rnd()*2,i%2?'#21150819':'#fffcef1d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  if(!floors) map.repeat.x=12;
  map.anisotropy = 4;
  cache.set(floors,map);
  return map;
}
