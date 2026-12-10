import * as THREE from 'three';
import type { MissionTypeId } from '../data/missions';

/**
 * Kleine 3D-Modelle der Raumfahrzeuge. Aus der Ferne zeigt die Karte nur ein Symbol;
 * wer nah heranzoomt, sieht Rakete, Satellit, Sonde oder Lander.
 * Modelle sind etwa 1 Einheit lang und werden mit CRAFT_SCALE in die Karte gesetzt.
 */
export const CRAFT_SCALE = 0.05;

export type CraftKind = 'rocket' | 'satellite' | 'probe' | 'capsule' | 'station' | 'lander' | 'cargo' | 'telescope' | 'miner';

const M = {
  hull: new THREE.MeshStandardMaterial({ color: 0xe9e8e4, roughness: 0.45, metalness: 0.2, emissive: 0x2a2c30 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.5, metalness: 0.5 }),
  foil: new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 0.9, emissive: 0x2a2010 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x1b2a44, roughness: 0.25, metalness: 0.7, emissive: 0x0a1428, emissiveIntensity: 0.6 }),
  engine: new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.35, metalness: 0.9 }),
  window: new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffe2a8, emissiveIntensity: 0.8 }),
};

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

/** Solarflügel mit Zellraster */
function wing(len: number, w: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(len, 0.012, w), M.panel, len / 2));
  for (let i = 1; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(0.008, 0.016, w * 1.02), M.dark, (len * i) / 4));
  g.add(mesh(new THREE.BoxGeometry(len * 0.25, 0.01, 0.015), M.dark, -len * 0.12));
  return g;
}

/** Rakete steht entlang +y; Abgasflamme hängt unten. */
function rocket(crewed: boolean): THREE.Group {
  const g = new THREE.Group();
  const h = crewed ? 1 : 0.85;
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, h * 0.55, 14), M.hull, 0, h * 0.275));
  g.add(mesh(new THREE.CylinderGeometry(0.065, 0.07, h * 0.25, 14), M.hull, 0, h * 0.675));
  g.add(mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.03, 14), M.dark, 0, h * 0.55));
  if (crewed) {
    g.add(mesh(new THREE.ConeGeometry(0.06, 0.13, 14), M.hull, 0, h * 0.865));
    g.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 4), M.dark, 0, h * 0.99));
  } else g.add(mesh(new THREE.ConeGeometry(0.066, 0.16, 14), M.hull, 0, h * 0.88));
  for (let i = 0; i < 4; i++) {
    const fin = mesh(new THREE.BoxGeometry(0.008, 0.12, 0.08), M.dark, 0, 0.06, 0);
    fin.position.set(Math.cos((i * Math.PI) / 2) * 0.09, 0.06, Math.sin((i * Math.PI) / 2) * 0.09);
    fin.rotation.y = (-i * Math.PI) / 2;
    g.add(fin);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.06, 12, 1, true), M.engine, 0, -0.03));
  g.add(flame());
  return g;
}

/** Additive Abgasflamme; wird nur während des Aufstiegs gezeigt. */
function flame(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'flame';
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.42, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffa04a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  outer.rotation.x = Math.PI;
  outer.position.y = -0.27;
  const inner = new THREE.Mesh(
    new THREE.ConeGeometry(0.03, 0.22, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  inner.rotation.x = Math.PI;
  inner.position.y = -0.16;
  g.add(outer, inner);
  g.visible = false;
  return g;
}

function satellite(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.22, 0.3), M.foil));
  for (const s of [-1, 1]) {
    const w = wing(0.42, 0.16);
    w.position.x = s * 0.11;
    w.rotation.y = s < 0 ? Math.PI : 0;
    g.add(w);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), M.dark, 0, 0.25, 0));
  const dish = mesh(new THREE.SphereGeometry(0.08, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3.5), M.hull, 0, 0, 0.2);
  dish.rotation.x = -Math.PI / 2;
  g.add(dish);
  return g;
}

function probe(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 6), M.foil));
  const dish = mesh(new THREE.SphereGeometry(0.26, 18, 6, 0, Math.PI * 2, 0, Math.PI / 4), M.hull, 0, 0.09, 0);
  g.add(dish);
  g.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 4), M.dark, 0, 0.2));
  const boom = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.55, 4), M.dark, 0.32, -0.05, 0);
  boom.rotation.z = Math.PI / 2;
  g.add(boom);
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 10), M.dark, -0.2, -0.04, 0));
  g.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), M.hull, 0.6, -0.05, 0));
  return g;
}

function capsule(): THREE.Group {
  const g = new THREE.Group();
  const cap = mesh(new THREE.ConeGeometry(0.15, 0.2, 16), M.hull, 0, 0.32);
  g.add(cap);
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 16), M.hull, 0, 0.06));
  g.add(mesh(new THREE.CylinderGeometry(0.151, 0.151, 0.03, 16), M.dark, 0, 0.21));
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.03, 0.005), M.window, 0, 0.3, 0.115));
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.09, 12, 1, true), M.engine, 0, -0.14));
  for (const s of [-1, 1]) {
    const w = wing(0.36, 0.11);
    w.position.set(s * 0.15, 0.06, 0);
    w.rotation.y = s < 0 ? Math.PI : 0;
    g.add(w);
  }
  return g;
}

function station(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1, 0.04, 0.04), M.dark));
  for (const x of [-0.42, -0.3, 0.3, 0.42]) {
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, 0.008, 0.34), M.panel, x, 0, s * 0.2));
  }
  const mod = (x: number, z: number, len: number, along: 'x' | 'z') => {
    const c = mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 14), M.hull, x, -0.07, z);
    if (along === 'x') c.rotation.z = Math.PI / 2;
    else c.rotation.x = Math.PI / 2;
    g.add(c);
  };
  mod(0, 0.1, 0.3, 'z');
  mod(0, -0.1, 0.18, 'z');
  mod(0.12, 0.17, 0.2, 'x');
  g.add(mesh(new THREE.SphereGeometry(0.065, 12, 8), M.hull, 0, -0.07, 0));
  for (const x of [-0.12, 0.12]) g.add(mesh(new THREE.BoxGeometry(0.02, 0.18, 0.12), M.hull, x, 0.1, 0));
  return g;
}

function lander(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 8), M.foil, 0, 0.2));
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), M.hull, 0, 0.36));
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.04, 0.005), M.window, 0, 0.38, 0.1));
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.07, 10, 1, true), M.engine, 0, 0.11));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 4), M.dark, Math.cos(a) * 0.19, 0.11, Math.sin(a) * 0.19);
    leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(leg);
    g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 8), M.dark, Math.cos(a) * 0.25, 0.005, Math.sin(a) * 0.25));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 4), M.dark, 0.07, 0.53, 0.05));
  g.add(flame());
  return g;
}

function cargo(): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 14), M.hull);
  body.rotation.z = Math.PI / 2;
  g.add(body);
  for (const x of [-0.18, 0, 0.18]) {
    const ring = mesh(new THREE.CylinderGeometry(0.103, 0.103, 0.02, 14), M.dark, x);
    ring.rotation.z = Math.PI / 2;
    g.add(ring);
  }
  const eng = mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.08, 10, 1, true), M.engine, -0.31);
  eng.rotation.z = -Math.PI / 2;
  g.add(eng);
  for (const s of [-1, 1]) {
    const w = wing(0.3, 0.12);
    w.position.set(0.12, 0, s * 0.1);
    w.rotation.y = (s * Math.PI) / 2;
    g.add(w);
  }
  return g;
}

function telescope(): THREE.Group {
  const g = new THREE.Group();
  const tube = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 18), M.hull, 0, 0.1);
  g.add(tube);
  g.add(mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.01, 18), M.dark, 0, 0.405));
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 18), M.foil, 0, -0.27));
  const lid = mesh(new THREE.CircleGeometry(0.12, 18), M.hull, 0.09, 0.45, 0);
  lid.rotation.set(0, 0, -1.1);
  g.add(lid);
  for (const s of [-1, 1]) {
    const w = wing(0.3, 0.2);
    w.position.set(s * 0.11, -0.05, 0);
    w.rotation.y = s < 0 ? Math.PI : 0;
    g.add(w);
  }
  return g;
}

function miner(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.26, 0.2, 0.26), M.foil));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.3, 8), M.engine, 0, -0.22));
  g.add(mesh(new THREE.ConeGeometry(0.05, 0.1, 8), M.dark, 0, -0.42).rotateX(Math.PI));
  for (const [x, z] of [[0.18, 0.18], [-0.18, 0.18], [0.18, -0.18], [-0.18, -0.18]]) {
    g.add(mesh(new THREE.SphereGeometry(0.07, 10, 8), M.hull, x, 0.06, z));
  }
  for (const s of [-1, 1]) {
    const w = wing(0.34, 0.14);
    w.position.set(s * 0.13, 0.12, 0);
    w.rotation.y = s < 0 ? Math.PI : 0;
    g.add(w);
  }
  return g;
}

export function craftKind(type: MissionTypeId): CraftKind {
  switch (type) {
    case 'satellite': return 'satellite';
    case 'lunar_probe':
    case 'planetary_probe':
    case 'orbiter': return 'probe';
    case 'crewed_orbit':
    case 'docking': return 'capsule';
    case 'station': return 'station';
    case 'lander':
    case 'moon_landing':
    case 'outpost': return 'lander';
    case 'supply': return 'cargo';
    case 'telescope': return 'telescope';
    case 'miner': return 'miner';
  }
}

export function makeCraft(kind: CraftKind, crewed = false): THREE.Group {
  const g = (() => {
    switch (kind) {
      case 'rocket': return rocket(crewed);
      case 'satellite': return satellite();
      case 'probe': return probe();
      case 'capsule': return capsule();
      case 'station': return station();
      case 'lander': return lander();
      case 'cargo': return cargo();
      case 'telescope': return telescope();
      case 'miner': return miner();
    }
  })();
  g.scale.setScalar(CRAFT_SCALE);
  return g;
}

/** Flamme eines Modells ein-/ausschalten und flackern lassen. */
export function setFlame(g: THREE.Object3D, on: boolean, nowMs = 0): void {
  const f = g.getObjectByName('flame');
  if (!f) return;
  f.visible = on;
  if (on) f.scale.set(1, 0.85 + 0.3 * Math.abs(Math.sin(nowMs * 0.031) * Math.cos(nowMs * 0.017)), 1);
}
