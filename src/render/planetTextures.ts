import * as THREE from 'three';
import { getBody } from '../data/bodies';
import { mulberry32 } from '../sim/random';

/**
 * Prozedurale Oberflächen für die Systemkarte – ohne Bilddateien.
 * Jede Textur ist äquirektangulär (2:1) und deterministisch.
 */

type Style = 'gas' | 'ice_giant' | 'rocky' | 'mars' | 'venus' | 'icy' | 'io' | 'titan' | 'sun' | 'asteroid';

const STYLE: Record<string, Style> = {
  sun: 'sun', mercury: 'rocky', venus: 'venus', mars: 'mars', jupiter: 'gas', saturn: 'gas',
  uranus: 'ice_giant', neptune: 'ice_giant', pluto: 'icy', moon: 'rocky', io: 'io', europa: 'icy',
  ganymede: 'rocky', callisto: 'rocky', titan: 'titan', enceladus: 'icy', triton: 'icy',
  ceres: 'asteroid', vesta: 'asteroid', psyche: 'asteroid', eros: 'asteroid', bennu: 'asteroid',
  phobos: 'asteroid', deimos: 'asteroid',
};

/** Atmosphärenfarbe (Randleuchten) je Körper */
export const ATMOSPHERE: Record<string, number> = {
  earth: 0x8fb6ea, venus: 0xf2d9a0, mars: 0xe39a72, titan: 0xe0a04a,
  jupiter: 0xe8cfa8, saturn: 0xeedfb0, uranus: 0xa8e6ee, neptune: 0x7f9cff,
};

const W = 512;
const H = 256;

/** Glatter Wertrausch (periodisch in x) */
function noise2(rnd: () => number, cells: number): (u: number, v: number) => number {
  const cy = Math.max(2, Math.round(cells / 2));
  const g: number[] = [];
  for (let i = 0; i < cells * (cy + 1); i++) g.push(rnd());
  const at = (x: number, y: number) => g[((y % (cy + 1)) * cells) + (((x % cells) + cells) % cells)];
  return (u, v) => {
    const x = u * cells;
    const y = v * cy;
    const x0 = Math.floor(x);
    const y0 = Math.min(cy - 1, Math.floor(y));
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

function fbm(rnd: () => number, base: number, octaves: number): (u: number, v: number) => number {
  const ns = Array.from({ length: octaves }, (_, i) => noise2(rnd, base * 2 ** i));
  return (u, v) => {
    let s = 0;
    let amp = 0.5;
    let norm = 0;
    for (const n of ns) {
      s += n(u, v) * amp;
      norm += amp;
      amp *= 0.5;
    }
    return s / norm;
  };
}

const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c: [number, number, number], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];

function craters(ctx: CanvasRenderingContext2D, rnd: () => number, n: number, maxR: number, alpha = 0.35): void {
  for (let i = 0; i < n; i++) {
    const x = rnd() * W;
    const y = H * 0.08 + rnd() * H * 0.84;
    const r = 1 + rnd() ** 3 * maxR;
    // Breitenkorrektur: am Pol in x gestreckt
    const sx = 1 / Math.max(0.25, Math.sin((y / H) * Math.PI));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, 1);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${alpha * 0.6})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.15, -r * 0.15, r * 0.85, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.5})`;
    ctx.lineWidth = Math.max(0.6, r * 0.18);
    ctx.stroke();
    ctx.restore();
  }
}

export function makePlanetTexture(bodyId: string): THREE.CanvasTexture | null {
  const style = STYLE[bodyId];
  if (!style) return null;
  const body = getBody(bodyId);
  const seed = [...bodyId].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0;
  const rnd = mulberry32(seed);
  const base = rgb(body.color);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const n1 = fbm(rnd, 6, 5);
  const n2 = fbm(rnd, 3, 3);
  const bandNoise = fbm(rnd, 4, 4);
  const bands = Array.from({ length: 24 }, () => rnd());

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      let col: [number, number, number];
      switch (style) {
        case 'gas': {
          const warp = (bandNoise(u, v) - 0.5) * 0.06;
          const b = bands[Math.floor((v + warp) * bands.length) % bands.length];
          const light = mix(base, [250, 240, 220], 0.35);
          const dark = shade(mix(base, [150, 90, 60], 0.35), 0.8);
          col = mix(dark, light, b * 0.7 + n1(u, v) * 0.3);
          break;
        }
        case 'ice_giant': {
          const b = Math.sin(v * Math.PI * 9 + (n2(u, v) - 0.5) * 2) * 0.5 + 0.5;
          col = shade(base, 0.86 + b * 0.12 + (n1(u, v) - 0.5) * 0.06);
          break;
        }
        case 'mars': {
          const t = n1(u, v);
          const dark = shade(mix(base, [70, 40, 30], 0.4), 0.7);
          const light = mix(base, [225, 150, 100], 0.3);
          col = mix(dark, light, Math.min(1, Math.max(0, (t - 0.35) * 2.2)));
          const pole = Math.abs(v - 0.5) * 2;
          if (pole > 0.86 + (n2(u, v) - 0.5) * 0.08) col = [236, 232, 226];
          break;
        }
        case 'venus': {
          const t = n1(u + Math.sin(v * 6) * 0.05, v);
          col = mix(shade(base, 0.82), mix(base, [255, 245, 220], 0.4), t);
          break;
        }
        case 'icy': {
          const t = n1(u, v);
          col = mix(shade(base, 0.86), mix(base, [255, 255, 255], 0.35), t);
          break;
        }
        case 'io': {
          const t = n1(u, v);
          col = mix(mix(base, [200, 150, 40], 0.5), mix(base, [255, 250, 200], 0.3), t);
          break;
        }
        case 'titan': {
          col = shade(base, 0.9 + (n2(u, v) - 0.5) * 0.1 + Math.abs(v - 0.5) * 0.08);
          break;
        }
        case 'sun': {
          const t = n1(u, v);
          col = mix([255, 190, 90], [255, 246, 210], t);
          break;
        }
        default: {
          // rocky / asteroid: Maria und Hochländer
          const t = n1(u, v);
          const m = n2(u, v);
          col = shade(base, 0.72 + t * 0.4);
          if (style === 'rocky' && m < 0.42) col = shade(col, 0.78);
        }
      }
      const i = (y * W + x) * 4;
      img.data[i] = Math.min(255, col[0]);
      img.data[i + 1] = Math.min(255, col[1]);
      img.data[i + 2] = Math.min(255, col[2]);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  if (style === 'rocky' || style === 'asteroid' || (style === 'icy' && bodyId !== 'europa')) {
    craters(ctx, rnd, style === 'asteroid' ? 140 : 220, style === 'asteroid' ? 14 : 10);
  }
  if (bodyId === 'europa') {
    // Bruchlinien im Eis
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = `rgba(150,90,60,${0.25 + rnd() * 0.3})`;
      ctx.beginPath();
      let x = rnd() * W;
      let y = rnd() * H;
      ctx.moveTo(x, y);
      const a = rnd() * Math.PI * 2;
      for (let k = 0; k < 6; k++) {
        x += Math.cos(a + (rnd() - 0.5) * 0.6) * 18;
        y += Math.sin(a + (rnd() - 0.5) * 0.6) * 9;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  if (bodyId === 'io') {
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${rnd() < 0.5 ? '60,30,10' : '180,60,20'},${0.4 + rnd() * 0.4})`;
      ctx.beginPath();
      ctx.arc(rnd() * W, H * 0.1 + rnd() * H * 0.8, 1.5 + rnd() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (bodyId === 'jupiter') {
    // Großer Roter Fleck
    ctx.save();
    ctx.translate(W * 0.62, H * 0.64);
    ctx.scale(2.2, 1);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 9);
    g.addColorStop(0, 'rgba(190,90,60,0.95)');
    g.addColorStop(0.7, 'rgba(200,110,70,0.7)');
    g.addColorStop(1, 'rgba(220,170,130,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Saturnring mit Lücken und Streifen; u läuft radial. */
export function makeRingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  const rnd = mulberry32(77);
  for (let x = 0; x < 512; x++) {
    const t = x / 512;
    let a = 0.35 + rnd() * 0.25 + Math.sin(t * 80) * 0.06;
    if (t > 0.58 && t < 0.63) a = 0.05; // Cassini-Teilung
    if (t < 0.12) a *= t / 0.12;
    if (t > 0.92) a *= (1 - t) / 0.08;
    const l = 200 + Math.round(rnd() * 30 + (t > 0.63 ? -20 : 10));
    ctx.fillStyle = `rgba(${l},${l - 15},${l - 45},${Math.max(0, a)})`;
    ctx.fillRect(x, 0, 1, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Randleuchten einer Atmosphäre (Fresnel) */
export function makeAtmosphere(radius: number, color: number, strength = 1): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { glow: { value: new THREE.Color(color) }, strength: { value: strength } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform vec3 glow;
      uniform float strength;
      varying vec3 vNormal;
      varying vec3 vView;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float f = 1.0 - abs(dot(vNormal, vView));
        float a = pow(f, 4.0) * strength * 0.6;
        gl_FragColor = vec4(glow * a, a);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.06, 48, 32), mat);
}

/** Unregelmäßige Form für Asteroiden und kleine Monde */
export function makeLumpyGeometry(radius: number, seed: number, elong = 1): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const rnd = mulberry32(seed);
  const n = fbm(rnd, 3, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const u = 0.5 + Math.atan2(v.z, v.x) / (Math.PI * 2);
    const w = 0.5 - Math.asin(v.y) / Math.PI;
    const k = 0.78 + n(u, w) * 0.4;
    v.multiplyScalar(radius * k);
    v.x *= elong;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
