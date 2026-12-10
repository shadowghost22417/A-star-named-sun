import * as THREE from 'three';
import { getBody } from '../data/bodies';
import type { WorldEnv } from '../data/worlds';
import { mulberry32 } from '../sim/random';
import { makeEarthTexture } from './earthTexture';
import { makePlanetTexture, makeRingTexture } from './planetTextures';

/**
 * Details für die Lokalansicht der Basen: Oberflächen der Module, Gelände mit
 * Relief, Himmel mit Sternen, Sonne und dem Mutterplaneten.
 */

const css = (c: THREE.Color, a = 1) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;

/** Hüllenblech: Plattenfugen, Nieten, leichte Tonunterschiede */
export function makeHullTexture(base = 0xd4d6da, seed = 5): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = mulberry32(seed);
  const col = new THREE.Color(base);
  ctx.fillStyle = css(col);
  ctx.fillRect(0, 0, size, size);
  const n = 4;
  const s = size / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      // Platten mit minimal anderem Ton
      ctx.fillStyle = css(col.clone().multiplyScalar(0.94 + rnd() * 0.1));
      ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      // Nieten
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (const [x, y] of [[6, 6], [s - 6, 6], [6, s - 6], [s - 6, s - 6]]) {
        ctx.beginPath();
        ctx.arc(i * s + x, j * s + y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Fugen
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  for (let k = 0; k <= n; k++) {
    ctx.beginPath();
    ctx.moveTo(k * s, 0);
    ctx.lineTo(k * s, size);
    ctx.moveTo(0, k * s);
    ctx.lineTo(size, k * s);
    ctx.stroke();
  }
  // ein Warnstreifen und Beschriftungsfeld
  ctx.fillStyle = 'rgba(40,42,46,0.55)';
  ctx.fillRect(0, s * 2 - 6, size, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(s * 0.4, s * 0.45, s * 0.9, 6);
  // Staub von unten
  const g = ctx.createLinearGradient(0, size, 0, size * 0.6);
  g.addColorStop(0, 'rgba(120,110,95,0.25)');
  g.addColorStop(1, 'rgba(120,110,95,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Solarzellen: dunkelblaues Raster mit Silberlinien */
export function makeSolarTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#1a2a4a');
  g.addColorStop(1, '#0f1a30');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(200,210,225,0.55)';
  ctx.lineWidth = 1.5;
  const n = 8;
  for (let k = 0; k <= n; k++) {
    const p = (k * size) / n;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(200,210,225,0.15)';
  ctx.lineWidth = 0.7;
  for (let k = 0; k < n * 4; k++) {
    const p = (k * size) / (n * 4);
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Fensterband: dunkle Scheiben mit warmem Licht */
export function makeWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 128, 16);
  const rnd = mulberry32(11);
  for (let i = 0; i < 8; i++) {
    const on = rnd() < 0.8;
    ctx.fillStyle = on ? `rgba(255,${210 + Math.round(rnd() * 30)},${150 + Math.round(rnd() * 60)},1)` : '#222';
    ctx.fillRect(i * 16 + 3, 3, 10, 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// ------------------------------------------------------------------ Gelände

export interface Terrain {
  height: (x: number, z: number) => number;
}

/** Höhenfeld: Bauplatz flach, außen Krater, Hügel und ferne Bergketten. */
export function makeTerrain(seed: number, flatHalf: number, world: WorldEnv): Terrain {
  const rnd = mulberry32(seed);
  const craters = Array.from({ length: 34 }, () => {
    const a = rnd() * Math.PI * 2;
    const d = flatHalf + 10 + rnd() * 120;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 3 + rnd() ** 2 * 18, depth: 0.25 + rnd() * 0.35 };
  });
  const waves = Array.from({ length: 6 }, () => ({ kx: (rnd() - 0.5) * 0.12, kz: (rnd() - 0.5) * 0.12, p: rnd() * 6, a: 0.6 + rnd() * 1.4 }));
  const ridge = Array.from({ length: 5 }, () => ({ k: 1 + Math.floor(rnd() * 6), p: rnd() * 6, a: rnd() }));
  const rough = world.micro ? 1.5 : world.body === 'mars' ? 1.1 : 1;
  return {
    height(x, z) {
      const d = Math.max(Math.abs(x), Math.abs(z));
      const t = THREE.MathUtils.smoothstep(d, flatHalf + 2, flatHalf + 16);
      if (t <= 0) return 0;
      let h = 0;
      for (const w of waves) h += Math.sin(x * w.kx + z * w.kz + w.p) * w.a;
      for (const c of craters) {
        const q = Math.hypot(x - c.x, z - c.z) / c.r;
        if (q < 1) h -= (1 - q * q) * c.r * c.depth;
        else if (q < 1.5) h += Math.sin(((q - 1) / 0.5) * Math.PI) * c.r * 0.12;
      }
      // Bergkette am Horizont
      const r = Math.hypot(x, z);
      if (r > 95) {
        const ang = Math.atan2(z, x);
        let m = 0.4;
        for (const g of ridge) m += Math.max(0, Math.sin(ang * g.k + g.p)) * g.a * 0.5;
        h += Math.min(2.5, ((r - 95) / 70) ** 2) * 22 * m;
      }
      return h * t * rough;
    },
  };
}

/** Ebene mit Relief (in Weltlage, y = oben) */
export function makeTerrainGeometry(size: number, segments: number, terrain: Terrain): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrain.height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  return geo;
}

/** Brocken mit unregelmäßiger Form */
export function makeRockGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.3, 1);
  const rnd = mulberry32(seed);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cache = new Map<string, number>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = cache.get(key);
    if (k === undefined) cache.set(key, (k = 0.75 + rnd() * 0.45));
    v.multiplyScalar(k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ------------------------------------------------------------------ Himmel

/** Welche Körper stehen am Himmel? */
const SKY_BODY: Record<string, { id: string; size: number; elev: number; az: number }> = {
  moon: { id: 'earth', size: 16, elev: 0.22, az: -1.05 },
  phobos: { id: 'mars', size: 70, elev: 0.26, az: -1.05 },
  deimos: { id: 'mars', size: 30, elev: 0.26, az: -1.05 },
  io: { id: 'jupiter', size: 90, elev: 0.24, az: -1.05 },
  europa: { id: 'jupiter', size: 60, elev: 0.22, az: -1.05 },
  ganymede: { id: 'jupiter', size: 40, elev: 0.24, az: -1.05 },
  callisto: { id: 'jupiter', size: 24, elev: 0.24, az: -1.05 },
  titan: { id: 'saturn', size: 30, elev: 0.2, az: -1.05 },
  enceladus: { id: 'saturn', size: 70, elev: 0.2, az: -1.05 },
};

/** Himmel als Gruppe: Verlauf, Sterne, Sonne, Mutterplanet. */
export function makeSky(world: WorldEnv, sunDir: THREE.Vector3, radius = 460): THREE.Group {
  const g = new THREE.Group();
  const air = world.sky !== 0x050608;
  const horizon = new THREE.Color(world.sky);
  const zenith = air ? horizon.clone().multiplyScalar(0.35) : new THREE.Color(0x020305);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: { h: { value: horizon }, z: { value: zenith } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 h; uniform vec3 z; varying vec3 vP; void main(){ float t = pow(clamp(vP.y,0.0,1.0),0.5); gl_FragColor = vec4(mix(h,z,t),1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  dome.renderOrder = -10;
  g.add(dome);

  // Sterne – bei dichter Atmosphäre kaum zu sehen
  const N = 2500;
  const pos = new Float32Array(N * 3);
  const rnd = mulberry32(99);
  for (let i = 0; i < N; i++) {
    const u = rnd() * 0.96 + 0.04;
    const t = rnd() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    pos.set([s * Math.cos(t) * radius * 0.97, u * radius * 0.97, s * Math.sin(t) * radius * 0.97], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({
    color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: air ? 0.15 : 0.85, fog: false, depthWrite: false,
  }));
  g.add(stars);

  // Sonne: Scheibe mit Schein, kleiner je ferner die Welt
  const sunSize = 10 * Math.sqrt(Math.max(0.05, world.solar));
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  sun.scale.setScalar(sunSize * 6);
  sun.position.copy(sunDir).normalize().multiplyScalar(radius * 0.9);
  g.add(sun);

  const host = SKY_BODY[world.body];
  if (host) {
    const tex = host.id === 'earth' ? makeEarthTexture({ width: 512, palette: 'natural' }) : makePlanetTexture(host.id);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(host.size, 48, 32),
      new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : getBody(host.id).color, roughness: 1, fog: false }),
    );
    const d = radius * 0.8;
    planet.position.set(Math.cos(host.az) * Math.cos(host.elev) * d, Math.sin(host.elev) * d, Math.sin(host.az) * Math.cos(host.elev) * d);
    planet.rotation.set(0.3, 1.2, 0.2);
    g.add(planet);
    if (getBody(host.id).hasRing) {
      const ringGeo = new THREE.RingGeometry(host.size * 1.25, host.size * 2.3, 96, 1);
      const p = ringGeo.attributes.position as THREE.BufferAttribute;
      const uv = ringGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - host.size * 1.25) / (host.size * 1.05), 0.5);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: makeRingTexture(), transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
      ring.position.copy(planet.position);
      ring.lookAt(0, 0, 0);
      ring.rotateX(1.2);
      g.add(ring);
    }
  }
  return g;
}

let glowTex: THREE.CanvasTexture | null = null;
function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,250,1)');
  g.addColorStop(0.12, 'rgba(255,250,235,1)');
  g.addColorStop(0.2, 'rgba(255,230,190,0.45)');
  g.addColorStop(1, 'rgba(255,200,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
