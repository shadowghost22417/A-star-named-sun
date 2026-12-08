import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import countriesTopo from 'world-atlas/countries-110m.json';

/**
 * Erzeugt eine äquirektanguläre Erdtextur aus Natural-Earth-Ländergrenzen
 * (world-atlas, gemeinfrei) – ohne externe Bilddateien.
 */

type CountryFeature = Feature<Polygon | MultiPolygon, { name: string }>;

let cachedFeatures: CountryFeature[] | null = null;
function countries(): CountryFeature[] {
  if (!cachedFeatures) {
    const topo = countriesTopo as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
    const fc = feature(topo, topo.objects.countries);
    cachedFeatures = fc.features as CountryFeature[];
  }
  return cachedFeatures;
}

export interface EarthTextureOptions {
  width?: number;
  /** Ländercode → Farbe (Nationen hervorheben) */
  highlight?: Map<string, number>;
  /** Diese Ländercodes werden besonders kräftig gezeichnet */
  emphasize?: Set<string>;
  /** 'mono' für den Auswahl-Globus, 'natural' (gedämpfte Naturtöne) für die Systemkarte */
  palette?: 'mono' | 'natural';
}

const PALETTES = {
  mono: { oceanPole: '#07090c', oceanEq: '#10151b', land: '#22262c', ice: '#2c3036', grid: 'rgba(255,255,255,0.05)', border: 'rgba(255,255,255,0.10)' },
  natural: { oceanPole: '#0c1824', oceanEq: '#1a3247', land: '#4a5443', ice: '#b9bec2', grid: 'rgba(255,255,255,0)', border: 'rgba(0,0,0,0.25)' },
};

const hex = (c: number, a = 1) =>
  `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

export function drawEarthCanvas(opts: EarthTextureOptions = {}): HTMLCanvasElement {
  const W = opts.width ?? 2048;
  const H = W / 2;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const pal = PALETTES[opts.palette ?? 'mono'];

  // Ozean: dunkler zu den Polen
  const ocean = ctx.createLinearGradient(0, 0, 0, H);
  ocean.addColorStop(0, pal.oceanPole);
  ocean.addColorStop(0.5, pal.oceanEq);
  ocean.addColorStop(1, pal.oceanPole);
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, W, H);

  // Gradnetz
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * H;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  const project = (p: Position, shift: number): [number, number] => [
    ((p[0] + 180 + shift) / 360) * W,
    ((90 - p[1]) / 180) * H,
  ];

  /** Ring zeichnen; Sprünge über die Datumsgrenze werden „ausgewickelt“ und mehrfach gezeichnet. */
  const traceRing = (ring: Position[]) => {
    const unwrapped: Position[] = [];
    let offset = 0;
    for (let i = 0; i < ring.length; i++) {
      if (i > 0) {
        const d = ring[i][0] - ring[i - 1][0];
        if (d > 180) offset -= 360;
        else if (d < -180) offset += 360;
      }
      unwrapped.push([ring[i][0] + offset, ring[i][1]]);
    }
    for (const shift of [-360, 0, 360]) {
      unwrapped.forEach((p, i) => {
        const [x, y] = project(p, shift);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
  };

  for (const f of countries()) {
    const id = String(f.id);
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    ctx.beginPath();
    for (const poly of polys) for (const ring of poly) traceRing(ring);

    const hl = opts.highlight?.get(id);
    const strong = opts.emphasize?.has(id);
    if (hl !== undefined) ctx.fillStyle = hex(hl);
    else if (f.properties?.name === 'Antarctica') ctx.fillStyle = pal.ice;
    else ctx.fillStyle = pal.land;
    ctx.fill('evenodd');
    ctx.strokeStyle = strong ? 'rgba(255,255,255,0.95)' : pal.border;
    ctx.lineWidth = strong ? 2 : 1;
    ctx.stroke();
  }
  return canvas;
}

/**
 * Unsichtbare Pick-Karte: jede Gruppe von Ländern bekommt eine eigene Farbe.
 * Liefert eine Funktion, die zu (lat, lon) die Gruppe findet – für Tippen auf den Globus.
 */
export function makeCountryPicker(groups: { id: string; countries: string[] }[]): (lat: number, lon: number) => string | null {
  const W = 1024, H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  const owner = new Map<string, number>();
  groups.forEach((g, i) => g.countries.forEach((c) => owner.set(c, i + 1)));

  for (const f of countries()) {
    const idx = owner.get(String(f.id));
    if (!idx) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    ctx.beginPath();
    for (const poly of polys) {
      for (const ring of poly) {
        ring.forEach((p, i) => {
          const x = ((p[0] + 180) / 360) * W, y = ((90 - p[1]) / 180) * H;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      }
    }
    ctx.fillStyle = `rgb(${idx},0,0)`;
    ctx.fill('evenodd');
  }
  const data = ctx.getImageData(0, 0, W, H).data;
  return (lat, lon) => {
    const x = Math.min(W - 1, Math.max(0, Math.floor(((lon + 180) / 360) * W)));
    const y = Math.min(H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * H)));
    const o = (y * W + x) * 4;
    // Kantenglättung kann Mischfarben erzeugen – nur exakte Treffer zählen.
    const idx = data[o];
    return idx > 0 && idx <= groups.length && data[o + 3] === 255 ? groups[idx - 1].id : null;
  };
}

export function makeEarthTexture(opts: EarthTextureOptions = {}): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(drawEarthCanvas(opts));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Punkt auf einer Kugel mit Radius r passend zur UV-Abbildung von THREE.SphereGeometry. */
export function latLonToVector(lat: number, lon: number, r: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;
  return out.set(-r * Math.sin(theta) * Math.cos(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.sin(phi));
}
