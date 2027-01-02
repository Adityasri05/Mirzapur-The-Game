import * as THREE from 'three';
import { enqueueDeferredTextureTask } from './pbrMaps';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function weatherRoad(ctx: CanvasRenderingContext2D, seed: number) {
  const rand = seededRandom(seed);
  const { width, height } = ctx.canvas;
  ctx.save();
  // Exposed aggregate and irregular edges where the top layer has worn away.
  for (let i = 0; i < height / 32; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const radius = 3 + rand() * 12;
    ctx.beginPath();
    for (let j = 0; j < 18; j++) {
      const angle = j * Math.PI / 9;
      const r = radius * (0.65 + rand() * 0.55);
      ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.68);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(24,18,15,0.52)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(168,121,76,0.33)';
    ctx.fill();
    for (let branch = 0; branch < 3; branch++) {
      let px = x;
      let py = y;
      const direction = rand() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let step = 0; step < 9; step++) {
        const angle = direction + (rand() - 0.5) * 2.3;
        px += Math.cos(angle) * 5;
        py += Math.sin(angle) * 5;
        ctx.lineTo(px, py);
      }
      ctx.lineWidth = 0.65 + rand();
      ctx.stroke();
    }
  }
  for (let i = 0; i < width * height / 12; i++) {
    ctx.fillStyle = rand() < 0.55 ? 'rgba(23,19,16,0.27)' : 'rgba(238,208,167,0.19)';
    ctx.fillRect(rand() * width, rand() * height, 1 + rand() * 2, 1.4);
  }
  ctx.restore();
}

function drawAsphaltMarkings(ctx: CanvasRenderingContext2D): void {
  // Subtle tire-track wear along lanes
  ctx.fillStyle = 'rgba(20,23,27,0.22)';
  ctx.fillRect(0, 58, 512, 26);
  ctx.fillRect(0, 172, 512, 26);

  // Clean curb shadow along outer road edges
  const topEdge = ctx.createLinearGradient(0, 0, 0, 18);
  topEdge.addColorStop(0, 'rgba(18,20,24,0.52)');
  topEdge.addColorStop(1, 'rgba(18,20,24,0)');
  ctx.fillStyle = topEdge;
  ctx.fillRect(0, 0, 512, 18);

  const botEdge = ctx.createLinearGradient(0, 238, 0, 256);
  botEdge.addColorStop(0, 'rgba(18,20,24,0)');
  botEdge.addColorStop(1, 'rgba(18,20,24,0.52)');
  ctx.fillStyle = botEdge;
  ctx.fillRect(0, 238, 512, 18);

  // Crisp solid white edge lines
  ctx.fillStyle = 'rgba(238,242,240,0.82)';
  ctx.fillRect(0, 10, 512, 5);
  ctx.fillRect(0, 241, 512, 5);

  // Dashed yellow center divider
  ctx.fillStyle = 'rgba(240,198,74,0.92)';
  for (let x = 20; x < 512; x += 128) {
    ctx.fillRect(x, 124, 68, 8);
  }
}

export function getAsphaltTexture(repeatX = 8, repeatY = 1): THREE.CanvasTexture {
  const key = `asphalt_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(512, 256);

  // Clean charcoal-slate asphalt base + crisp markings immediately on frame 1
  ctx.fillStyle = '#464341';
  ctx.fillRect(0, 0, 512, 256);
  drawAsphaltMarkings(ctx);

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);

  // Defer mineral bitumen aggregate noise to idle slice
  enqueueDeferredTextureTask(() => {
    const rand = seededRandom(42);
    for (let i = 0; i < 6500; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const v = 42 + Math.floor(rand() * 26);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      ctx.fillRect(x, y, 2, 2);
    }
    weatherRoad(ctx, 42 + repeatX);
    tex.needsUpdate = true;
  });

  return tex;
}

function drawMultiLaneMarkings(ctx: CanvasRenderingContext2D): void {
  // Subtle roadside dust along gutters for realistic Indian street shoulders
  const dustTop = ctx.createLinearGradient(0, 0, 0, 32);
  dustTop.addColorStop(0, 'rgba(128,112,88,0.22)');
  dustTop.addColorStop(1, 'rgba(128,112,88,0)');
  ctx.fillStyle = dustTop;
  ctx.fillRect(0, 0, 512, 32);
  const dustBot = ctx.createLinearGradient(0, 480, 0, 512);
  dustBot.addColorStop(0, 'rgba(128,112,88,0)');
  dustBot.addColorStop(1, 'rgba(128,112,88,0.22)');
  ctx.fillStyle = dustBot;
  ctx.fillRect(0, 480, 512, 32);

  // Subtle asphalt repair patches
  ctx.fillStyle = 'rgba(22,25,29,0.28)';
  ctx.fillRect(72, 138, 68, 42);
  ctx.fillRect(344, 312, 84, 38);

  // Tire-track polish along lanes
  ctx.fillStyle = 'rgba(18,20,24,0.22)';
  for (const ty of [62, 178, 304, 418]) {
    ctx.fillRect(0, ty, 512, 32);
  }
  ctx.fillStyle = 'rgba(240,244,242,0.88)';
  ctx.fillRect(0, 14, 512, 7);
  ctx.fillRect(0, 491, 512, 7);
  ctx.fillStyle = 'rgba(232,238,236,0.78)';
  for (let x = 22; x < 512; x += 128) {
    ctx.fillRect(x, 128, 66, 7);
    ctx.fillRect(x, 377, 66, 7);
  }
  ctx.fillStyle = 'rgba(232,190,96,0.69)';
  ctx.fillRect(0, 244, 512, 8);
  ctx.fillRect(0, 260, 512, 8);
}

export function getMultiLaneAsphaltTexture(repeatX = 10, repeatY = 1): THREE.CanvasTexture {
  const key = `asphalt_multilane_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(512, 512);

  // Rich dark multi-lane asphalt + lane markings immediately on frame 1
  ctx.fillStyle = '#484441';
  ctx.fillRect(0, 0, 512, 512);
  drawMultiLaneMarkings(ctx);

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);

  enqueueDeferredTextureTask(() => {
    const rand = seededRandom(77);
    for (let i = 0; i < 9000; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const v = 38 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      ctx.fillRect(x, y, 2, 2);
    }
    weatherRoad(ctx, 77 + repeatX);
    for(const lane of [65,189,323,447]){
      for(const offset of [-31,31]){
        const band=ctx.createLinearGradient(0,lane+offset-16,0,lane+offset+16);
        band.addColorStop(0,'rgba(18,17,16,0)');
        band.addColorStop(.5,'rgba(18,17,16,.24)');
        band.addColorStop(1,'rgba(18,17,16,0)');
        ctx.fillStyle=band;ctx.fillRect(0,lane+offset-16,512,32);
      }
    }
    tex.needsUpdate = true;
  });

  return tex;
}

export function getSidewalkTexture(repeatX = 8, repeatY = 1): THREE.CanvasTexture {
  const key = `sidewalk_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 128);
  const rand = seededRandom(144);

  // Clean light-grey concrete sidewalk slabs
  ctx.fillStyle = '#aeb4b0';
  ctx.fillRect(0, 0, 256, 128);

  const tileW = 64;
  for (let x = 0; x < 256; x += tileW) {
    const shade = Math.floor((rand() - 0.5) * 14);
    ctx.fillStyle = `rgb(${172 + shade},${178 + shade},${174 + shade})`;
    ctx.fillRect(x + 2, 4, tileW - 4, 120);
  }

  // Abraded slab corners and dust accumulating where concrete meets the kerb.
  for(let i=0;i<820;i++){
    const x=rand()*256, y=Math.pow(rand(),2)*60;
    ctx.fillStyle=rand()>.32?'rgba(95,65,37,.24)':'rgba(246,216,165,.29)';
    ctx.fillRect(x,i%2?y:128-y,1+rand()*3,1+rand()*2);
  }
  // Crisp joint lines
  ctx.fillStyle = 'rgba(72,78,76,0.42)';
  for (let x = 0; x < 256; x += tileW) {
    ctx.fillRect(x, 0, 2, 128);
  }
  ctx.fillRect(0, 0, 256, 5);
  ctx.fillRect(0, 123, 256, 5);

  // Authentic subtle black/yellow painted kerb border indicator along sidewalk edges
  for (let x = 0; x < 256; x += 32) {
    const isYellow = Math.floor(x / 32) % 2 === 0;
    ctx.fillStyle = isYellow ? 'rgba(218,178,62,0.58)' : 'rgba(38,38,40,0.58)';
    ctx.fillRect(x, 0, 32, 8);
    ctx.fillRect(x, 120, 32, 8);
  }

  // Subtle concrete aggregate noise
  for (let i = 0; i < 1200; i++) {
    const d = Math.floor((rand() - 0.5) * 18);
    ctx.fillStyle = `rgb(${170 + d},${176 + d},${172 + d})`;
    ctx.fillRect(rand() * 256, rand() * 128, 2, 2);
  }

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);
  return tex;
}

export function getGrassLawnTexture(repeatX = 8, repeatY = 8): THREE.CanvasTexture {
  const key = `grass_lawn_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRandom(211);

  // Lush North Indian lawn green immediately
  ctx.fillStyle = '#777b47';
  ctx.fillRect(0, 0, 512, 512);

  // Natural turf patches
  for (let i = 0; i < 55; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 34 + rand() * 78;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    const bright = rand() > 0.45;
    grad.addColorStop(0, bright ? 'rgba(166,141,82,0.46)' : 'rgba(54,72,38,0.51)');
    grad.addColorStop(1, 'rgba(79,122,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);

  // Defer fine grass blade speckle loop
  enqueueDeferredTextureTask(() => {
    for (let i = 0; i < 7000; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const g = 104 + Math.floor(rand() * 44);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.62)},${g},${Math.floor(g * 0.48)})`;
      ctx.fillRect(x, y, 2, 3);
    }
    tex.needsUpdate = true;
  });

  return tex;
}

export function getSoilLawnTexture(repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  const key = `soil_lawn_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRandom(307);

  ctx.fillStyle = '#4f653c';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 48; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 36 + rand() * 82;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    const soil = rand() > 0.56;
    grad.addColorStop(0, soil ? 'rgba(78,62,48,0.34)' : 'rgba(84,124,56,0.3)');
    grad.addColorStop(1, 'rgba(79,101,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);

  enqueueDeferredTextureTask(() => {
    for (let i = 0; i < 5500; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const pick = rand();
      if (pick > 0.42) {
        const g = 92 + Math.floor(rand() * 36);
        ctx.fillStyle = `rgb(${Math.floor(g * 0.68)},${g},${Math.floor(g * 0.5)})`;
      } else {
        const b = 62 + Math.floor(rand() * 24);
        ctx.fillStyle = `rgb(${b + 14},${b + 4},${b - 8})`;
      }
      ctx.fillRect(x, y, 2, 2);
    }
    tex.needsUpdate = true;
  });

  return tex;
}

export function getDustyGroundTexture(): THREE.CanvasTexture {
  const key = 'dusty_ground';
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRandom(101);

  ctx.fillStyle = '#687169';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 42; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 38 + rand() * 82;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    const cool = rand() > 0.42;
    grad.addColorStop(0, cool ? 'rgba(88,98,94,0.22)' : 'rgba(118,128,118,0.18)');
    grad.addColorStop(1, 'rgba(104,113,105,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = finalizeTexture(canvas, 32, 32, true);
  textureCache.set(key, tex);

  enqueueDeferredTextureTask(() => {
    for (let i = 0; i < 6500; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const d = Math.floor((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${104 + d},${112 + d},${104 + d})`;
      ctx.fillRect(x, y, 2, 2);
    }
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = 'rgba(74,118,62,0.34)';
      ctx.fillRect(x, y, 3, 2);
    }
    tex.needsUpdate = true;
  });

  return tex;
}

export function getPlasterTexture(baseHex: string, seed = 7, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const key = `plaster_${baseHex}_${seed}_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle grime & sun-bleach mottling
  for (let i = 0; i < 38; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 18 + rand() * 44;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const dark = rand() > 0.4;
    grad.addColorStop(0, dark ? 'rgba(65,48,32,0.11)' : 'rgba(255,244,225,0.09)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Painted masonry plinth and faded trim below the parapet.
  ctx.fillStyle = ['#27494588', '#77403299', '#31445688'][seed % 3];
  ctx.fillRect(0, 231, 256, 25);
  ctx.fillRect(0, 7, 256, 4);
  ctx.fillStyle = 'rgba(255,235,195,0.53)';
  ctx.fillRect(0, 228, 256, 3);
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = 'rgba(65,42,25,0.15)';
    ctx.fillRect(rand() * 256, 256 - rand() * 28, 1 + rand() * 5, 12);
  }

  // Local plaster loss exposes staggered courses of fired brick and joint mortar.
  for(let patch=0;patch<2;patch++){
    const start=14+rand()*207;
    ctx.save();
    ctx.beginPath();
    for(let n=0;n<24;n++){
      const angle=n*Math.PI/12,radius=11+rand()*14;
      ctx.lineTo(start+radius*Math.cos(angle),232+radius*Math.sin(angle)*.7);
    }
    ctx.closePath();ctx.clip();
    ctx.fillStyle='#a38b70';ctx.fillRect(start-26,210,52,46);
    for(let row=0;row<7;row++)for(let col=-3;col<3;col++){
      ctx.fillStyle=rand()>.48?'#915b42':'#a16a4a';
      ctx.fillRect(start+col*12+(row%2)*6,211+row*6,11,5);
    }
    ctx.restore();
  }
  // Damp staining near base of walls
  const baseStain = ctx.createLinearGradient(0, 175, 0, 256);
  baseStain.addColorStop(0, 'rgba(72,56,40,0)');
  baseStain.addColorStop(1, 'rgba(58,44,30,0.36)');
  ctx.fillStyle = baseStain;
  ctx.fillRect(0, 175, 256, 81);

  // Vertical rainwater drip streaks & subtle hairline weathering from roof ledges
  for (let i = 0; i < 14; i++) {
    const sx = rand() * 256;
    const sw = 2 + rand() * 5;
    const sh = 42 + rand() * 110;
    const streak = ctx.createLinearGradient(0, 0, 0, sh);
    streak.addColorStop(0, 'rgba(52,40,28,0.22)');
    streak.addColorStop(1, 'rgba(52,40,28,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(sx, 0, sw, sh);
  }
  ctx.strokeStyle = 'rgba(42,32,22,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    let cx = rand() * 256;
    let cy = 12 + rand() * 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (rand() - 0.5) * 14;
      cy += 6 + rand() * 14;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Subtle speckle
  for (let i = 0; i < 2000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(30,20,10,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);
  return tex;
}

export function getCorrugatedMetalTexture(tintHex = '#6c7a82'): THREE.CanvasTexture {
  const key = `corrugated_${tintHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 256, 128);

  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, 0, 5, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x + 8, 0, 6, 128);
  }

  // Light rust streaks
  const rand = seededRandom(55);
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = 'rgba(130,68,38,0.18)';
    ctx.fillRect(rand() * 256, rand() * 128, 3 + rand() * 6, 18 + rand() * 44);
  }

  const tex = finalizeTexture(canvas, 2, 1, true);
  textureCache.set(key, tex);
  return tex;
}

export function getShopSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  textHex: string,
  borderHex = '#d9a441',
): THREE.CanvasTexture {
  const key = `sign_${title}_${subtitle}_${bgHex}_${textHex}_${borderHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(512, 144);

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 144);

  // Subtle aging overlay
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillRect(0, 120, 512, 24);

  // Double painted border
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 124);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 104);

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px "Barlow Condensed", sans-serif';
  ctx.fillText(title.toUpperCase(), 256, subtitle ? 58 : 74, 470);

  if (subtitle) {
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = borderHex;
    ctx.fillText(subtitle, 256, 102, 470);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getPavingTexture(repeatX = 4, repeatY = 2): THREE.CanvasTexture {
  const key = `paving_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(88);

  ctx.fillStyle = '#8b918d';
  ctx.fillRect(0, 0, 256, 256);

  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const shade = Math.floor((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${148 + shade},${152 + shade},${149 + shade})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow';
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18,12,8,0.55)');
  grad.addColorStop(0.55, 'rgba(18,12,8,0.22)');
  grad.addColorStop(1, 'rgba(18,12,8,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Weathered North Indian lakhori/red brick base with pale lime mortar and subtle dust wash.
 */
export function getExposedBrickTexture(
  tintHex = '#924834',
  seed = 19,
  repeatX = 2,
  repeatY = 1,
): THREE.CanvasTexture {
  const key = `brick_${tintHex}_${seed}_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(seed);

  // Lime mortar base
  ctx.fillStyle = '#aba08e';
  ctx.fillRect(0, 0, 256, 256);

  const baseColor = new THREE.Color(tintHex);
  const r0 = Math.round(baseColor.r * 255);
  const g0 = Math.round(baseColor.g * 255);
  const b0 = Math.round(baseColor.b * 255);

  const rows = 16;
  const cols = 6;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : colW * 0.5;
    for (let col = -1; col <= cols; col++) {
      const shade = Math.floor((rand() - 0.5) * 34);
      const r = Math.min(255, Math.max(20, r0 + shade));
      const g = Math.min(255, Math.max(20, g0 + Math.floor(shade * 0.7)));
      const b = Math.min(255, Math.max(18, b0 + Math.floor(shade * 0.6)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(col * colW + offset + 2, row * rowH + 2, colW - 4, rowH - 3.5);
    }
  }

  // Occasional pale chipped plaster remnants & rising damp
  for (let i = 0; i < 6; i++) {
    const x = rand() * 256;
    const y = rand() * 140;
    const rad = 18 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
    g.addColorStop(0, 'rgba(218,204,178,0.42)');
    g.addColorStop(1, 'rgba(218,204,178,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const damp = ctx.createLinearGradient(0, 170, 0, 256);
  damp.addColorStop(0, 'rgba(46,36,28,0)');
  damp.addColorStop(1, 'rgba(42,32,24,0.4)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, 170, 256, 86);

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Carved geometric jharokha jaali lattice panel (alpha-cutout for shadows & depth).
 */
export function getJaaliLatticeTexture(tintHex = '#c9b18d'): THREE.CanvasTexture {
  const key = `jaali_${tintHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 256);

  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 256, 256);

  // Outer carved frame border
  ctx.globalCompositeOperation = 'destination-out';
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const cx = x + step * 0.5;
      const cy = y + step * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, y + 10);
      ctx.lineTo(x + step - 10, cy);
      ctx.lineTo(cx, y + step - 10);
      ctx.lineTo(x + 10, cy);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  // Inner subtle carved shading around lattice ribs
  ctx.strokeStyle = 'rgba(54,38,24,0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 248);

  const tex = finalizeTexture(canvas, 2, 1, true);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Woven striped cotton fabric for North Indian bazaar awnings (yellow/blue/ochre/terracotta).
 */
export function getDrapedFabricTexture(
  baseHex = '#d9a432',
  stripeHex = '#b87e1b',
): THREE.CanvasTexture {
  const key = `fabric_${baseHex}_${stripeHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(313);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Striped bazaar tarpaulin / cloth bands
  ctx.fillStyle = stripeHex;
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 12, 256);
  }

  // Sun-fade gradient along lower edge + fine cross-weave
  const fade = ctx.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, 'rgba(255,248,230,0.08)');
  fade.addColorStop(0.75, 'rgba(40,28,18,0.05)');
  fade.addColorStop(1, 'rgba(40,28,18,0.22)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,235,0.05)' : 'rgba(20,14,10,0.06)';
    ctx.fillRect(0, Math.floor(rand() * 256), 256, 1);
  }

  const tex = finalizeTexture(canvas, 2, 1, true);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Handpainted Hindi/Devanagari shop board & aged street wall notice.
 */
export function getHindiNoticeTexture(
  hindiHeader: string,
  subline: string,
  detail: string,
  bgHex: string,
  inkHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const key = `hnotice_${hindiHeader}_${subline}_${bgHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(512, 192);
  const rand = seededRandom(hashStringSimple(key));

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 192);

  // Subtle aging & sun-bleach speckles
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,244,220,0.05)' : 'rgba(30,20,10,0.08)';
    ctx.fillRect(rand() * 512, rand() * 192, 14 + rand() * 38, 12 + rand() * 28);
  }

  // Painted double border with corner flourishes
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, 468, 148);

  // Devanagari headline + crisp transliterated subtitle
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = inkHex;
  ctx.font = 'bold 54px "Noto Sans Devanagari", "Nirmala UI", sans-serif';
  ctx.fillText(hindiHeader, 256, 66);

  ctx.fillStyle = accentHex;
  ctx.font = '700 24px "Barlow Condensed", sans-serif';
  ctx.fillText(subline.toUpperCase(), 256, 120);

  if (detail) {
    ctx.fillStyle = inkHex;
    ctx.globalAlpha = 0.85;
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(detail, 256, 150);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

function hashStringSimple(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h) + 1;
}

/**
 * Irregular old bazaar cobble / sandstone paving with dusty tan-grey earth joints.
 */
export function getCobblePavingTexture(repeatX = 4, repeatY = 2): THREE.CanvasTexture {
  const key = `cobble_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(509);

  // Warm tan-grey earth joint base
  ctx.fillStyle = '#998b76';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw * 0.48;
    for (let c = -1; c <= cols; c++) {
      const base = 132 + Math.floor((rand() - 0.5) * 28);
      const warm = Math.floor((rand() - 0.35) * 18);
      ctx.fillStyle = `rgb(${base + warm + 10},${base + warm},${base - 6})`;
      const x = c * cw + off + 3 + (rand() - 0.5) * 2;
      const y = r * rh + 3 + (rand() - 0.5) * 2;
      ctx.fillRect(x, y, cw - 6, rh - 5.5);
    }
  }

  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(196,178,148,0.16)' : 'rgba(62,52,40,0.16)';
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }

  const tex = finalizeTexture(canvas, repeatX, repeatY, true);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Weathered painted rolling shop shutter with horizontal slats and subtle lower grime.
 */
export function getCorrugatedShutterTexture(tintHex = '#485258'): THREE.CanvasTexture {
  const key = `shutter_${tintHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(hashStringSimple(tintHex));

  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 14) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, y + 9, 256, 4);
  }

  const grime = ctx.createLinearGradient(0, 150, 0, 256);
  grime.addColorStop(0, 'rgba(60,44,30,0)');
  grime.addColorStop(1, 'rgba(54,38,24,0.42)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 150, 256, 106);

  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = 'rgba(128,70,40,0.14)';
    ctx.fillRect(rand() * 256, rand() * 220, 4 + rand() * 14, 10 + rand() * 34);
  }

  const tex = finalizeTexture(canvas, 1, 1, true);
  textureCache.set(key, tex);
  return tex;
}

