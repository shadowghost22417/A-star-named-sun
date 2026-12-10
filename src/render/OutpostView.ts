import { onQualityChange, pixelRatio, shadowSize } from './quality';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getBody } from '../data/bodies';
import { getModule, GRID_SIZE, type ModuleId } from '../data/modules';
import type { CityState, OutpostState, RoverState, TileState, ZoneKind } from '../core/state';
import { ZONES } from '../data/zones';
import { connectedTiles, roverPosition, tileDays } from '../sim/outpost';
import { mulberry32 } from '../sim/random';
import { worldOf } from '../data/worlds';
import { makeHullTexture, makeRockGeometry, makeSky, makeSolarTexture, makeTerrain, makeTerrainGeometry, makeWindowTexture } from './baseDetail';

/** Vorschau beim Bauen: Rechteck oder einzelne Felder, gültig oder nicht. */
export interface Ghost {
  cells: [number, number][];
  valid: boolean;
}

const HALF = GRID_SIZE / 2;
/** Feldmitte in Weltkoordinaten (1 Feld = 1 Einheit) */
const wx = (x: number) => x - HALF + 0.5;
const wz = (y: number) => y - HALF + 0.5;

const COLOR_DONE = 0xd4d6da;
const COLOR_DARK = 0x4a4d52;
const COLOR_CORE = 0xf2f1ee;

interface RoverVisual {
  group: THREE.Group;
  line: THREE.Line;
}

/**
 * Lokalansicht eines Außenpostens: Gelände, Bauraster, Module, Gänge, Rover.
 * Eine Fingerbewegung verschiebt, zwei Finger zoomen und drehen.
 */
export class OutpostView {
  readonly renderer: THREE.WebGLRenderer;
  private labels: CSS2DRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 700);
  private controls: OrbitControls;
  private ground: THREE.Mesh;
  private tilesGroup = new THREE.Group();
  private depositGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private cityGroup = new THREE.Group();
  private rangeRing: THREE.Mesh;
  private citySig = '';
  /** Geteilte Geometrien für die vielen Stadtgebäude */
  private lotGeo = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
    cap: new THREE.SphereGeometry(0.5, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    cell: new THREE.PlaneGeometry(1, 1),
  };
  private rocks: THREE.InstancedMesh | null = null;
  /** Wolkenstadt: Plattform über der Wolkendecke */
  private deck: THREE.Group | null = null;
  private sky = 0x050608;
  private skyGroup: THREE.Group | null = null;
  /** Normale Sichtweite (ohne Sturm) */
  private fogNear = 140;
  private fogFar = 420;
  private readonly pickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly pickHit = new THREE.Vector3();
  private rovers = new Map<number, RoverVisual>();
  private highlight: THREE.LineSegments;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private outpostId: number | null = null;
  private signature = '';
  private depositSig = '';
  private ghostSig = '';
  private insetLeft = 0;
  private down: { x: number; y: number; id: number } | null = null;
  private mats = {
    done: new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeHullTexture(COLOR_DONE, 5), roughness: 0.62, metalness: 0.18 }),
    core: new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeHullTexture(COLOR_CORE, 9), roughness: 0.48, metalness: 0.22 }),
    win: new THREE.MeshStandardMaterial({ color: 0x111111, map: makeWindowTexture(), emissive: 0xffffff, emissiveMap: makeWindowTexture(), emissiveIntensity: 1.1, roughness: 0.2 }),
    solar: new THREE.MeshStandardMaterial({ map: makeSolarTexture(), roughness: 0.25, metalness: 0.6, emissive: 0x0a1428, emissiveIntensity: 0.4 }),
    beacon: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    beaconRed: new THREE.MeshBasicMaterial({ color: 0xff5a4a }),
    radiator: new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: COLOR_DARK, roughness: 0.8 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.3, metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfd2c4, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 }),
    build: new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.35 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x6d7076, roughness: 0.95 }),
    rover: new THREE.MeshStandardMaterial({ color: 0xe8e6e1, roughness: 0.6, metalness: 0.2 }),
    road: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.95 }),
    roadLine: new THREE.MeshBasicMaterial({ color: 0xbfc2c6 }),
    domeGlass: new THREE.MeshStandardMaterial({
      color: 0xdfe8ef, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide,
    }),
    domeFrame: new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.12 }),
    green: new THREE.MeshStandardMaterial({ color: 0x6f8a6a, roughness: 1 }),
  };
  /** Zonenfarben: Fläche und Gebäude */
  private zoneMats = new Map<ZoneKind, { fill: THREE.MeshBasicMaterial; body: THREE.MeshStandardMaterial }>();
  private active = false;
  private sun!: THREE.DirectionalLight;
  private crisisSig = '';

  /** Tipp auf ein Rasterfeld */
  onCellTap: (x: number, y: number) => void = () => {};
  /** Zeiger über einem Feld (nur mit Maus) */
  onCellHover: (x: number, y: number) => void = () => {};

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.setClearColor(0x050608);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.classList.add('outpost-canvas');
    container.appendChild(this.renderer.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'label-layer outpost-labels';
    container.appendChild(this.labels.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.1;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 95;
    this.controls.maxPolarAngle = 1.42;
    this.controls.minPolarAngle = 0.15;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.22));
    this.scene.add(new THREE.HemisphereLight(0xb8c4d6, 0x3a3630, 0.35));
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 2.4));
    sun.position.set(-30, 22, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSize(), shadowSize());
    onQualityChange(() => {
      this.renderer.setPixelRatio(pixelRatio());
      sun.shadow.mapSize.set(shadowSize(), shadowSize());
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    });
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -HALF - 8;
    sc.right = sc.top = HALF + 8;
    sc.far = 120;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);
    this.scene.fog = new THREE.Fog(0x050608, 140, 420);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    );
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    // Bauraster
    const grid = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, 0xffffff, 0xffffff);
    const gm = grid.material as THREE.LineBasicMaterial;
    gm.transparent = true;
    gm.opacity = 0.07;
    grid.position.y = 0.01;
    this.scene.add(grid);
    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 }),
    );
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.012;
    this.scene.add(border);

    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.02, 1)),
      new THREE.LineBasicMaterial({ color: 0xffffff }),
    );
    this.highlight.visible = false;

    for (const z of ZONES) {
      this.zoneMats.set(z.id, {
        fill: new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.22, depthWrite: false }),
        body: new THREE.MeshStandardMaterial({ color: new THREE.Color(z.color).lerp(new THREE.Color(0xd4d6da), 0.55), roughness: 0.75, metalness: 0.1 }),
      });
    }
    // Wirkradius beim Platzieren von Kuppeln und Diensten
    this.rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.97, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.position.y = 0.05;
    this.rangeRing.visible = false;

    this.scene.add(this.tilesGroup, this.cityGroup, this.depositGroup, this.ghostGroup, this.highlight, this.rangeRing);
    this.setActive(false);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.setupPointer();
  }

  get isActive(): boolean {
    return this.active;
  }

  setActive(on: boolean): void {
    this.active = on;
    this.renderer.domElement.style.display = on ? '' : 'none';
    this.labels.domElement.style.display = on ? '' : 'none';
    if (on) this.resize();
  }

  /** Außenposten öffnen: Gelände neu erzeugen und Kamera auf den Kern. */
  open(o: OutpostState): void {
    if (this.outpostId !== o.id) {
      this.outpostId = o.id;
      this.signature = this.depositSig = this.citySig = '';
      this.crisisSig = '-';
      this.buildTerrain(o);
      for (const v of this.rovers.values()) this.scene.remove(v.group, v.line);
      this.rovers.clear();
      this.camera.position.set(-12, 15, 26);
      this.controls.target.set(0, 0, 0);
    }
    this.setGhost(null);
  }

  setInsetLeft(px: number): void {
    this.insetLeft = px;
    this.resize();
  }

  // ---------------------------------------------------------------- Gelände

  private buildTerrain(o: OutpostState): void {
    const world = worldOf(o.body);
    this.sky = world.sky ?? 0x050608;
    this.crisisSig = '-';
    if (this.deck) {
      this.scene.remove(this.deck);
      this.deck = null;
    }
    const air = this.sky !== 0x050608;
    this.fogNear = air ? 50 : 140;
    this.fogFar = air ? 300 : 420;
    const base = new THREE.Color(getBody(o.body).color);
    // Fast farblos: nur ein Hauch der Körperfarbe
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    base.setHSL(hsl.h, Math.min(hsl.s, world.body === 'mars' ? 0.24 : world.cold ? 0.08 : 0.18), world.cold && !world.micro ? 0.62 : 0.42);
    const mat = this.ground.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.map = makeRegolithTexture(o.id * 977 + o.site.length, base);
    mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
    mat.map.repeat.set(12, 12);
    mat.needsUpdate = true;
    // Relief außerhalb des Bauplatzes; die Wolkenstadt schwebt über flachen Wolken
    const terrain = makeTerrain(o.id * 131 + o.site.length * 7, HALF, world);
    const height = world.floating ? () => 0 : terrain.height;
    this.ground.geometry.dispose();
    this.ground.geometry = makeTerrainGeometry(600, world.floating ? 4 : 220, { height });
    this.ground.rotation.x = 0;
    this.ground.position.y = world.floating ? -14 : 0;
    mat.color.set(world.floating ? 0xfff2d0 : 0xffffff);
    if (world.floating) {
      mat.map.repeat.set(4, 4);
      this.deck = this.buildDeck();
      this.scene.add(this.deck);
    }

    // Himmel: Verlauf, Sterne, Sonne und der Mutterplanet
    if (this.skyGroup) this.scene.remove(this.skyGroup);
    this.skyGroup = makeSky(world, this.sun.position.clone());
    this.scene.add(this.skyGroup);

    if (this.rocks) {
      this.scene.remove(this.rocks);
      this.rocks.geometry.dispose();
    }
    if (world.floating) {
      this.rocks = null;
      return;
    }
    const rnd = mulberry32(o.id * 7919 + 3);
    const n = 420;
    const rocks = new THREE.InstancedMesh(
      makeRockGeometry(o.id + 17),
      new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.85), roughness: 1, flatShading: true }),
      n,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let i = 0;
    while (i < n) {
      const x = (rnd() - 0.5) * 240;
      const z = (rnd() - 0.5) * 240;
      // Bauplatz bleibt frei
      if (Math.abs(x) < HALF + 1 && Math.abs(z) < HALF + 1) continue;
      const s = 0.3 + rnd() ** 3 * 4.5;
      e.set(rnd() * 6, rnd() * 6, rnd() * 6);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, height(x, z) + s * 0.05, z), q, new THREE.Vector3(s, s * (0.5 + rnd() * 0.4), s));
      rocks.setMatrixAt(i++, m);
    }
    rocks.castShadow = rocks.receiveShadow = true;
    this.rocks = rocks;
    this.scene.add(rocks);
  }

  /** Schwebende Plattform mit Rand und Auftriebskörpern darunter */
  private buildDeck(): THREE.Group {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(GRID_SIZE + 1, 0.4, GRID_SIZE + 1),
      new THREE.MeshStandardMaterial({ color: 0x8c8a84, roughness: 0.8, metalness: 0.2 }),
    );
    deck.position.y = -0.21;
    deck.receiveShadow = true;
    g.add(deck);
    const rim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(GRID_SIZE + 1, 0.4, GRID_SIZE + 1)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 }),
    );
    rim.position.y = -0.21;
    g.add(rim);
    const envelope = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.6 });
    const step = GRID_SIZE / 4;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(step * 0.42, 16, 10), envelope);
        b.scale.y = 0.45;
        b.position.set(-HALF + step * (i + 0.5), -0.6 - step * 0.42 * 0.45, -HALF + step * (j + 0.5));
        g.add(b);
      }
    }
    return g;
  }

  // ---------------------------------------------------------------- Zustand

  /** Pro Frame: Module neu aufbauen, wenn sich etwas geändert hat; Rover bewegen. */
  sync(o: OutpostState, jd: number): void {
    const sig = o.tiles.map((t) => `${t.id}:${t.x},${t.y}:${t.done ? 1 : Math.floor((t.progress / tileDays(t)) * 8)}`).join('|');
    if (sig !== this.signature) {
      this.signature = sig;
      this.rebuildTiles(o);
    }
    const dsig = o.deposits.map((d) => (d.revealed ? 1 : 0)).join('');
    if (dsig !== this.depositSig) {
      this.depositSig = dsig;
      this.rebuildDeposits(o);
    }
    const csig = cityKey(o.city);
    if (csig !== this.citySig) {
      this.citySig = csig;
      this.rebuildCity(o.city);
    }
    this.syncRovers(o.rovers, jd);
    this.syncCrisis(o, jd);
  }

  /** Eruption färbt das Licht, ein Staubsturm verdunkelt und trübt die Sicht. */
  private syncCrisis(o: OutpostState, jd: number): void {
    const now = (o.crises ?? []).filter((c) => jd >= c.startJd && jd < c.endJd).map((c) => c.kind);
    const sig = now.sort().join();
    if (sig === this.crisisSig) return;
    this.crisisSig = sig;
    const flare = now.includes('flare');
    const storm = now.includes('storm');
    this.sun.color.set(flare ? 0xffd2a8 : storm ? 0xc9a98a : 0xffffff);
    this.sun.intensity = storm ? 1.1 : flare ? 3.2 : 2.4;
    const fog = this.scene.fog as THREE.Fog;
    const sky = storm ? 0x3a2c22 : this.sky;
    fog.color.set(sky);
    fog.near = storm ? 20 : this.fogNear;
    fog.far = storm ? 90 : this.fogFar;
    this.renderer.setClearColor(sky);
    if (this.skyGroup) this.skyGroup.visible = !storm;
  }

  /** Zonenflächen und gewachsene Gebäude */
  private rebuildCity(city: CityState | undefined): void {
    for (const c of [...this.cityGroup.children]) this.cityGroup.remove(c);
    if (!city) return;
    const G = this.lotGeo;
    const lotAt = new Set(city.lots.map((l) => `${l.x},${l.y}`));
    for (const [k, z] of Object.entries(city.zones)) {
      if (lotAt.has(k)) continue;
      const [x, y] = k.split(',').map(Number);
      const q = new THREE.Mesh(G.cell, this.zoneMats.get(z)!.fill);
      q.scale.set(0.92, 0.92, 1);
      q.rotation.x = -Math.PI / 2;
      q.position.set(wx(x), 0.025, wz(y));
      this.cityGroup.add(q);
    }
    for (const l of city.lots) {
      const g = new THREE.Group();
      const body = this.zoneMats.get(l.zone)!.body;
      const part = (geo: THREE.BufferGeometry, mat: THREE.Material, sx: number, sy: number, sz: number, x = 0, z = 0, y0 = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.scale.set(sx, sy, sz);
        m.position.set(x, y0 + (geo === G.cap ? 0 : sy / 2), z);
        m.castShadow = m.receiveShadow = true;
        g.add(m);
      };
      // Spielraum je Gebäude, damit es nicht wie ein Block wirkt
      const v = ((l.x * 73856093) ^ (l.y * 19349663)) >>> 0;
      const jitter = (v % 7) / 30;
      switch (l.zone) {
        case 'residential': {
          const h = 0.5 + l.level * 0.55 + jitter;
          part(G.box, body, 0.7, h, 0.7);
          for (let f = 0.25; f < h - 0.1; f += 0.32) part(G.box, this.mats.win, 0.71, 0.08, 0.71, 0, 0, f);
          part(G.box, this.mats.panel, 0.72, 0.05, 0.72, 0, 0, h * 0.5);
          if (l.level >= 2) part(G.box, body, 0.35, h * 0.4, 0.35, 0.12, 0.12, h);
          break;
        }
        case 'industry': {
          const h = 0.35 + l.level * 0.18;
          part(G.box, body, 0.88, h, 0.75);
          part(G.cyl, this.mats.panel, 0.18, h + 0.5 + l.level * 0.2, 0.18, 0.28, -0.22);
          if (l.level >= 2) part(G.cyl, this.mats.done, 0.32, 0.35, 0.32, -0.2, 0.15, h);
          break;
        }
        case 'commerce': {
          const h = 0.4 + l.level * 0.35 + jitter;
          part(G.box, body, 0.8, h, 0.8);
          part(G.box, this.mats.glass, 0.82, 0.18, 0.82, 0, 0, h * 0.35);
          for (let f = 0.6; f < h - 0.1; f += 0.3) part(G.box, this.mats.win, 0.81, 0.07, 0.81, 0, 0, f);
          if (l.level >= 3) part(G.cyl, this.mats.done, 0.04, 0.6, 0.04, 0.25, 0.25, h);
          break;
        }
        case 'research': {
          const h = 0.35 + l.level * 0.25;
          part(G.box, body, 0.8, h, 0.8);
          part(G.cap, this.mats.glass, 0.5 + l.level * 0.08, 0.5 + l.level * 0.08, 0.5 + l.level * 0.08, 0, 0, h);
          break;
        }
      }
      g.position.set(wx(l.x), 0, wz(l.y));
      this.cityGroup.add(g);
    }
  }

  private rebuildTiles(o: OutpostState): void {
    for (const c of [...this.tilesGroup.children]) {
      this.tilesGroup.remove(c);
      c.traverse((x) => {
        if (x instanceof THREE.Mesh) x.geometry.dispose();
      });
    }
    const connected = connectedTiles(o);
    const occ = new Map<string, TileState>();
    for (const t of o.tiles) for (let dx = 0; dx < t.w; dx++) for (let dy = 0; dy < t.h; dy++) occ.set(`${t.x + dx},${t.y + dy}`, t);

    for (const t of o.tiles) {
      const g = t.kind === 'corridor' ? this.corridorMesh(t, occ) : t.kind === 'road' ? this.roadMesh(t, occ) : this.moduleMesh(t.kind, t.w, t.h);
      const lit = t.done && connected.has(t.id);
      g.traverse((x) => {
        if (!(x instanceof THREE.Mesh)) return;
        x.castShadow = !x.userData.noShadow;
        x.receiveShadow = !x.userData.noShadow;
        if (!t.done) x.material = this.mats.build;
        else if (!lit && x.material !== this.mats.panel && x.material !== this.mats.pad && !x.userData.keep) x.material = this.mats.dark;
      });
      if (!t.done) {
        const k = Math.max(0.12, t.progress / tileDays(t));
        g.scale.y = k;
        // Fundament zeigt die belegte Fläche
        const base = new THREE.Mesh(new THREE.PlaneGeometry(t.w - 0.08, t.h - 0.08), this.mats.dark);
        base.rotation.x = -Math.PI / 2;
        base.position.set(wx(t.x) + (t.w - 1) / 2, 0.015, wz(t.y) + (t.h - 1) / 2);
        this.tilesGroup.add(base);
      }
      g.position.set(wx(t.x) + (t.w - 1) / 2, 0, wz(t.y) + (t.h - 1) / 2);
      g.userData.tileId = t.id;
      this.tilesGroup.add(g);
    }
  }

  /** Straße: flache Fahrbahn mit Mittellinie zu den Nachbarstraßen. */
  private roadMesh(t: TileState, occ: Map<string, TileState>): THREE.Group {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 1), this.mats.road);
    slab.position.y = 0.03;
    slab.userData.keep = true;
    g.add(slab);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (occ.get(`${t.x + dx},${t.y + dy}`)?.kind !== 'road') continue;
      const line = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.3 : 0.05, 0.01, dy ? 0.3 : 0.05), this.mats.roadLine);
      line.position.set(dx * 0.3, 0.065, dy * 0.3);
      line.userData.keep = true;
      g.add(line);
    }
    return g;
  }

  /** Gangstück: Mittelstück plus Arme zu allen Nachbarn. */
  private corridorMesh(t: TileState, occ: Map<string, TileState>): THREE.Group {
    const g = new THREE.Group();
    const h = 0.55;
    const w = 0.5;
    const hub = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), this.mats.done);
    hub.position.y = h / 2;
    g.add(hub);
    const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const n = occ.get(`${t.x + dx},${t.y + dy}`);
      if (!n || n.kind === 'solar' || n.kind === 'landing_pad' || n.kind === 'road' || n.kind === 'spaceport') continue;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.5 : w, h * 0.92, dy ? 0.5 : w), this.mats.done);
      arm.position.set(dx * 0.25, h * 0.46, dy * 0.25);
      g.add(arm);
      // Rippen an den Übergängen
      const rib = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.06 : w + 0.08, h + 0.06, dy ? 0.06 : w + 0.08), this.mats.panel);
      rib.position.set(dx * 0.47, (h + 0.06) / 2, dy * 0.47);
      g.add(rib);
    }
    return g;
  }

  /** Schlichte Low-Poly-Formen je Modul, zentriert auf seiner Fläche. */
  moduleMesh(kind: ModuleId, w: number, h: number): THREE.Group {
    const g = new THREE.Group();
    const M = this.mats;
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    const long = Math.max(w, h);
    const alongX = w >= h;
    switch (kind) {
      case 'core': {
        add(new THREE.CylinderGeometry(0.95, 0.95, 1.1, 8), M.core, 0, 0.55);
        add(new THREE.SphereGeometry(0.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.core, 0, 1.1);
        add(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 4), M.panel, 0.4, 1.9, 0.2);
        add(new THREE.CylinderGeometry(0.97, 0.97, 0.08, 8), M.panel, 0, 0.75);
        add(new THREE.CylinderGeometry(0.958, 0.958, 0.14, 8, 1, true), M.win, 0, 0.45);
        // Antennenschüssel und Leuchtfeuer
        const dish = add(new THREE.SphereGeometry(0.28, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3), M.core, -0.45, 1.55, -0.25);
        dish.rotation.set(-0.9, 0, 0.5);
        add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 5), M.panel, -0.45, 1.35, -0.25);
        add(new THREE.SphereGeometry(0.05, 8, 6), M.beaconRed, 0.4, 2.47, 0.2);
        // Leiter
        for (const y of [0.2, 0.35, 0.5, 0.65]) add(new THREE.BoxGeometry(0.22, 0.02, 0.02), M.panel, 0, y, 0.97);
        break;
      }
      case 'quarters':
      case 'lifesupport':
      case 'lab': {
        // liegender Zylinder
        const r = Math.min(w, h) * 0.38;
        const tube = add(new THREE.CylinderGeometry(r, r, long - 0.3, 10), M.done, 0, r + 0.05);
        tube.rotation.z = alongX ? Math.PI / 2 : 0;
        tube.rotation.x = alongX ? 0 : Math.PI / 2;
        if (kind === 'lab') add(new THREE.SphereGeometry(r * 0.7, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, 0, r * 1.9);
        if (kind === 'lifesupport') {
          for (const s of [-1, 1]) {
            const ox = alongX ? s * 0.45 : r + 0.25;
            const oz = alongX ? r + 0.25 : s * 0.45;
            add(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 10), M.core, ox, 0.45, oz);
            add(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 10), M.panel, ox, 0.7, oz);
          }
          // Radiatorpaneele auf dem Dach
          const rad = add(new THREE.BoxGeometry(alongX ? long - 0.5 : 0.9, 0.02, alongX ? 0.9 : long - 0.5), M.radiator, 0, r * 2 + 0.35);
          rad.rotation.set(alongX ? 0.25 : 0, 0, alongX ? 0 : 0.25);
          add(new THREE.BoxGeometry(0.05, 0.3, 0.05), M.panel, 0, r * 2 + 0.2);
        }
        if (kind === 'quarters' || kind === 'lab') {
          // Fensterband auf beiden Seiten
          for (const side of [-1, 1]) {
            add(new THREE.BoxGeometry(alongX ? long - 0.6 : 0.02, 0.12, alongX ? 0.02 : long - 0.6), M.win, alongX ? 0 : side * r * 0.97, r + 0.08, alongX ? side * r * 0.97 : 0);
          }
        }
        // Ringrippen
        for (const k of [-0.5, 0, 0.5]) {
          const off = k * (long - 0.5);
          const rib = add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.05, 10), M.panel, alongX ? off : 0, r + 0.05, alongX ? 0 : off);
          rib.rotation.z = alongX ? Math.PI / 2 : 0;
          rib.rotation.x = alongX ? 0 : Math.PI / 2;
        }
        break;
      }
      case 'solar': {
        for (const [ox, oz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
          add(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 4), M.done, ox, 0.4, oz);
          const p = add(new THREE.BoxGeometry(1.35, 0.04, 1.35), M.solar, ox, 0.82, oz);
          p.rotation.x = -0.35;
          p.userData.keep = true;
        }
        break;
      }
      case 'greenhouse': {
        const r = Math.min(w, h) * 0.46;
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long - 0.2, 14, 1, false, 0, Math.PI), M.glass);
        dome.rotation.z = Math.PI / 2;
        dome.position.y = 0.05;
        const holder = new THREE.Group();
        holder.add(dome);
        if (!alongX) holder.rotation.y = Math.PI / 2;
        g.add(holder);
        add(new THREE.BoxGeometry(alongX ? long - 0.25 : r * 2, 0.1, alongX ? r * 2 : long - 0.25), M.done, 0, 0.05);
        add(new THREE.BoxGeometry(alongX ? long - 0.6 : r * 1.2, 0.12, alongX ? r * 1.2 : long - 0.6), M.dark, 0, 0.12);
        // Pflanzreihen unter Wachstumslicht
        for (let i = 0; i < 6; i++) {
          const t = (i / 5 - 0.5) * (long - 0.9);
          for (const sd of [-0.22, 0.22]) {
            add(new THREE.IcosahedronGeometry(0.16, 0), M.green, alongX ? t : sd * r * 2, 0.3, alongX ? sd * r * 2 : t).scale.y = 0.8;
          }
        }
        break;
      }
      case 'storage': {
        add(new THREE.BoxGeometry(w - 0.3, 0.9, h - 0.3), M.done, 0, 0.45);
        for (const s of [-0.35, 0, 0.35]) add(new THREE.BoxGeometry(w - 0.24, 0.05, 0.06), M.panel, 0, 0.45 + s, h / 2 - 0.15);
        // Frachtcontainer davor
        add(new THREE.BoxGeometry(0.55, 0.32, 0.32), M.core, -w / 2 + 0.45, 0.16, h / 2 + 0.05).userData.keep = true;
        add(new THREE.BoxGeometry(0.32, 0.32, 0.32), M.panel, -w / 2 + 0.95, 0.16, h / 2 + 0.05);
        break;
      }
      case 'mine': {
        add(new THREE.BoxGeometry(w - 0.4, 0.6, h - 0.4), M.done, 0, 0.3);
        add(new THREE.CylinderGeometry(0.08, 0.35, 1.8, 4), M.panel, 0.3, 1.2, -0.3);
        add(new THREE.CylinderGeometry(0.55, 0.65, 0.12, 12), M.pad, -0.3, 0.06, 0.4);
        break;
      }
      case 'workshop': {
        add(new THREE.BoxGeometry(w - 0.3, 0.7, h - 0.3), M.done, 0, 0.35);
        const roof = add(new THREE.CylinderGeometry(0.01, (Math.min(w, h) - 0.3) * 0.72, 0.5, 4, 1), M.done, 0, 0.95);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(alongX ? long / Math.min(w, h) : 1, 1, alongX ? 1 : long / Math.min(w, h));
        break;
      }
      case 'airlock': {
        add(new THREE.CylinderGeometry(0.36, 0.36, 0.75, 10), M.done, 0, 0.375);
        add(new THREE.BoxGeometry(0.3, 0.5, 0.05), M.panel, 0, 0.3, 0.36);
        break;
      }
      case 'propellant': {
        add(new THREE.BoxGeometry(w - 0.5, 0.5, h - 0.5), M.done, 0, 0.25);
        for (const [ox, oz] of [[-0.42, -0.42], [0.42, 0.42]]) {
          add(new THREE.SphereGeometry(0.42, 14, 10), M.core, ox, 0.95, oz);
          add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 4), M.panel, ox, 0.5, oz);
        }
        add(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 4), M.panel, 0.45, 0.9, -0.45);
        break;
      }
      case 'factory': {
        add(new THREE.BoxGeometry(w - 0.3, 0.85, h - 0.3), M.done, 0, 0.425);
        add(new THREE.BoxGeometry(alongX ? 0.9 : w - 0.1, 0.45, alongX ? h - 0.1 : 0.9), M.panel, alongX ? -long / 2 + 0.6 : 0, 0.65, alongX ? 0 : -long / 2 + 0.6);
        add(new THREE.CylinderGeometry(0.15, 0.2, 0.9, 8), M.done, alongX ? long / 2 - 0.6 : 0.4, 1.25, alongX ? 0.4 : long / 2 - 0.6);
        for (const s of [-0.3, 0.3]) add(new THREE.BoxGeometry(alongX ? 0.05 : w - 0.26, 0.6, alongX ? h - 0.26 : 0.05), M.panel, alongX ? s : 0, 0.43, alongX ? 0 : s);
        break;
      }
      case 'reactor': {
        add(new THREE.BoxGeometry(w - 0.4, 0.3, h - 0.4), M.pad, 0, 0.15);
        add(new THREE.CylinderGeometry(0.55, 0.6, 1.2, 12), M.core, -0.25, 0.9, -0.25);
        add(new THREE.SphereGeometry(0.55, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.core, -0.25, 1.5, -0.25);
        // Radiatorflügel
        for (const s of [-1, 1]) {
          const fin = add(new THREE.BoxGeometry(0.04, 0.9, 1.3), M.radiator, 0.6, 0.75, s * 0.2);
          fin.rotation.y = s * 0.35;
        }
        break;
      }
      case 'fusion': {
        add(new THREE.BoxGeometry(w - 0.3, 0.35, h - 0.3), M.done, 0, 0.175);
        const torus = add(new THREE.TorusGeometry(0.95, 0.32, 10, 28), M.core, 0, 0.75);
        torus.rotation.x = Math.PI / 2;
        add(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 12), M.panel, 0, 0.9);
        for (const [ox, oz] of [[-1.05, 1.05], [1.05, -1.05]]) add(new THREE.CylinderGeometry(0.22, 0.28, 1.6, 10), M.done, ox, 1.15, oz);
        break;
      }
      case 'medbay': {
        add(new THREE.BoxGeometry(w - 0.35, 0.7, h - 0.35), M.core, 0, 0.35);
        add(new THREE.BoxGeometry(w - 0.31, 0.12, h - 0.31), M.win, 0, 0.42);
        add(new THREE.BoxGeometry(0.6, 0.04, 0.18), M.panel, 0, 0.72);
        add(new THREE.BoxGeometry(0.18, 0.04, 0.6), M.panel, 0, 0.72);
        break;
      }
      case 'lounge': {
        const r = Math.min(w, h) * 0.4;
        add(new THREE.CylinderGeometry(r, r, 0.55, 12), M.done, 0, 0.275);
        add(new THREE.SphereGeometry(r * 0.95, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, 0, 0.55);
        break;
      }
      case 'shelter': {
        // Unter Regolith vergraben: flacher Hügel mit Eingang
        add(new THREE.SphereGeometry(Math.min(w, h) * 0.48, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.pad, 0, 0).scale.y = 0.45;
        add(new THREE.BoxGeometry(0.35, 0.35, 0.3), M.panel, 0, 0.17, h / 2 - 0.2);
        break;
      }
      case 'admin': {
        add(new THREE.BoxGeometry(w - 0.4, 0.9, h - 0.4), M.core, 0, 0.45);
        add(new THREE.BoxGeometry(w - 0.36, 0.14, h - 0.36), M.win, 0, 0.55);
        add(new THREE.BoxGeometry(w - 0.2, 0.08, h - 0.2), M.panel, 0, 0.94);
        add(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 12), M.done, 0, 1.23);
        add(new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, 0, 1.48);
        add(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 4), M.panel, 0.9, 1.6, -0.9);
        break;
      }
      case 'dome': {
        // Kuppelzentrum mit Druckhülle über dem ganzen Viertel
        add(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 12), M.done, 0, 0.25);
        add(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 8), M.panel, 0, 1.35);
        const r = getModule('dome').radius!;
        const shell = add(new THREE.SphereGeometry(r, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.domeGlass);
        shell.scale.y = 0.42;
        shell.userData.keep = true;
        shell.userData.noShadow = true;
        const frame = add(new THREE.SphereGeometry(r, 18, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.domeFrame);
        frame.scale.y = 0.42;
        frame.userData.keep = true;
        frame.userData.noShadow = true;
        break;
      }
      case 'clinic': {
        add(new THREE.BoxGeometry(w - 0.3, 0.7, h - 0.3), M.core, 0, 0.35);
        add(new THREE.BoxGeometry(w - 0.26, 0.12, h - 0.26), M.win, 0, 0.42);
        add(new THREE.BoxGeometry(0.7, 0.04, 0.2), M.panel, 0, 0.72);
        add(new THREE.BoxGeometry(0.2, 0.04, 0.7), M.panel, 0, 0.72);
        break;
      }
      case 'school': {
        add(new THREE.BoxGeometry(w - 0.3, 0.6, h - 0.3), M.done, 0, 0.3);
        add(new THREE.BoxGeometry(w - 0.26, 0.12, h - 0.26), M.win, 0, 0.36);
        const roof = add(new THREE.CylinderGeometry(0.01, (w - 0.3) * 0.72, 0.45, 4, 1), M.panel, 0, 0.82);
        roof.rotation.y = Math.PI / 4;
        add(new THREE.BoxGeometry(0.5, 0.06, 0.06), M.panel, 0, 0.4, h / 2 - 0.14);
        break;
      }
      case 'park': {
        add(new THREE.BoxGeometry(w - 0.2, 0.08, h - 0.2), M.green, 0, 0.04);
        for (const [ox, oz, k] of [[-0.45, -0.4, 1], [0.4, -0.2, 0.8], [-0.1, 0.45, 1.1]]) {
          add(new THREE.CylinderGeometry(0.04, 0.05, 0.4 * k, 5), M.panel, ox, 0.28 * k, oz);
          add(new THREE.IcosahedronGeometry(0.28 * k, 0), M.green, ox, 0.55 * k, oz);
        }
        break;
      }
      case 'spaceport': {
        add(new THREE.BoxGeometry(w - 0.1, 0.1, h - 0.1), M.pad, 0, 0.05);
        const ring = add(new THREE.TorusGeometry(1.3, 0.04, 4, 32), M.done, 0, 0.11);
        ring.rotation.x = Math.PI / 2;
        // Startturm und Kran
        add(new THREE.BoxGeometry(0.35, 2.6, 0.35), M.panel, w / 2 - 0.45, 1.3, -h / 2 + 0.45);
        add(new THREE.BoxGeometry(1.3, 0.1, 0.1), M.panel, w / 2 - 1, 2.5, -h / 2 + 0.45);
        add(new THREE.SphereGeometry(0.08, 8, 6), M.beaconRed, w / 2 - 0.45, 2.66, -h / 2 + 0.45);
        for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.SphereGeometry(0.06, 8, 6), M.beacon, ox * (w / 2 - 0.2), 0.14, oz * (h / 2 - 0.2));
        add(new THREE.BoxGeometry(0.9, 0.5, 0.6), M.done, -w / 2 + 0.7, 0.25, h / 2 - 0.55);
        break;
      }
      case 'landing_pad': {
        add(new THREE.CylinderGeometry(1.4, 1.45, 0.08, 24), M.pad, 0, 0.04);
        const ring = add(new THREE.TorusGeometry(1.05, 0.03, 4, 32), M.done, 0, 0.09);
        ring.rotation.x = Math.PI / 2;
        add(new THREE.BoxGeometry(0.08, 0.02, 0.8), M.done, -0.25, 0.09);
        add(new THREE.BoxGeometry(0.08, 0.02, 0.8), M.done, 0.25, 0.09);
        add(new THREE.BoxGeometry(0.5, 0.02, 0.08), M.done, 0, 0.09);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          add(new THREE.SphereGeometry(0.05, 8, 6), M.beacon, Math.cos(a) * 1.32, 0.1, Math.sin(a) * 1.32);
        }
        break;
      }
    }
    return g;
  }

  private rebuildDeposits(o: OutpostState): void {
    for (const c of [...this.depositGroup.children]) {
      this.depositGroup.remove(c);
      if (c instanceof CSS2DObject) c.element.remove();
    }
    for (const d of o.deposits) {
      if (!d.revealed) continue;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.6, 2, 32),
        new THREE.MeshBasicMaterial({ color: d.kind === 'ice' ? 0xbcd8e6 : 0xd9c2a0, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(wx(d.x), 0.03, wz(d.y));
      this.depositGroup.add(ring);
      const div = document.createElement('div');
      div.className = 'deposit-label';
      div.textContent = d.kind === 'ice' ? 'Wassereis' : 'Metallerz';
      const label = new CSS2DObject(div);
      label.position.set(wx(d.x), 0.2, wz(d.y) + 2.4);
      this.depositGroup.add(label);
    }
  }

  private syncRovers(list: RoverState[], jd: number): void {
    for (const [id, v] of this.rovers) {
      if (!list.some((r) => r.id === id)) {
        this.scene.remove(v.group, v.line);
        this.rovers.delete(id);
      }
    }
    for (const r of list) {
      let v = this.rovers.get(r.id);
      if (!v) {
        v = { group: this.makeRover(), line: new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.4, gapSize: 0.3, transparent: true, opacity: 0.6 })) };
        v.group.userData.roverId = r.id;
        this.rovers.set(r.id, v);
        this.scene.add(v.group, v.line);
      }
      const p = roverPosition(r, jd);
      v.group.position.set(wx(p.x), 0, wz(p.y));
      if (r.toX !== r.fromX || r.toY !== r.fromY) v.group.rotation.y = -p.heading;
      v.line.visible = r.moving;
      if (r.moving) {
        v.line.geometry.setFromPoints([new THREE.Vector3(wx(p.x), 0.1, wz(p.y)), new THREE.Vector3(wx(r.toX), 0.1, wz(r.toY))]);
        v.line.computeLineDistances();
      }
    }
  }

  private makeRover(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.22, 0.5), this.mats.rover);
    body.position.y = 0.3;
    g.add(body);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 4), this.mats.panel);
    mast.position.set(0.25, 0.6, 0);
    g.add(mast);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.45), this.mats.panel);
    panel.position.set(-0.1, 0.43, 0);
    g.add(panel);
    const wheel = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10);
    for (const x of [-0.28, 0.28]) {
      for (const z of [-0.3, 0.3]) {
        const w = new THREE.Mesh(wheel, this.mats.panel);
        w.rotation.x = Math.PI / 2;
        w.position.set(x, 0.13, z);
        g.add(w);
      }
    }
    g.traverse((x) => {
      if (x instanceof THREE.Mesh) x.castShadow = true;
    });
    return g;
  }

  // ---------------------------------------------------------------- Vorschau

  /** Bau-Vorschau: Module als halbtransparente Form, Gänge als Feldmarken. */
  setGhost(ghost: (Ghost & { module?: ModuleId; rect?: { x: number; y: number; w: number; h: number; rotated: boolean } }) | null): void {
    const sig = ghost ? `${ghost.module ?? 'c'}:${ghost.valid}:${ghost.rect ? Object.values(ghost.rect).join(',') : ghost.cells.join(';')}` : '';
    if (sig === this.ghostSig) return;
    this.ghostSig = sig;
    for (const c of [...this.ghostGroup.children]) this.ghostGroup.remove(c);
    if (!ghost) return;
    const color = ghost.valid ? 0xffffff : 0xe06a5c;
    const fill = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false });
    const edge = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const square = new THREE.PlaneGeometry(0.94, 0.94);
    for (const [x, y] of ghost.cells) {
      const q = new THREE.Mesh(square, fill);
      q.rotation.x = -Math.PI / 2;
      q.position.set(wx(x), 0.04, wz(y));
      this.ghostGroup.add(q);
    }
    if (ghost.rect && ghost.module) {
      const { x, y, w, h } = ghost.rect;
      const g = this.moduleMesh(ghost.module, w, h);
      const ghostMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false });
      g.traverse((m) => {
        if (m instanceof THREE.Mesh) m.material = ghostMat;
      });
      g.position.set(wx(x) + (w - 1) / 2, 0, wz(y) + (h - 1) / 2);
      this.ghostGroup.add(g);
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h)), edge);
      outline.rotation.x = -Math.PI / 2;
      outline.position.set(wx(x) + (w - 1) / 2, 0.05, wz(y) + (h - 1) / 2);
      this.ghostGroup.add(outline);
    }
  }

  /** Wirkradius um ein Rechteck zeigen (Kuppel, Dienste). */
  setRange(rect: { x: number; y: number; w: number; h: number; r: number } | null): void {
    this.rangeRing.visible = !!rect;
    if (!rect) return;
    this.rangeRing.scale.set(rect.r, rect.r, 1);
    this.rangeRing.position.set(wx(rect.x) + (rect.w - 1) / 2, 0.05, wz(rect.y) + (rect.h - 1) / 2);
  }

  /** Ausgewähltes Teil umranden. */
  setHighlight(rect: { x: number; y: number; w: number; h: number } | null): void {
    this.highlight.visible = !!rect;
    if (!rect) return;
    this.highlight.scale.set(rect.w + 0.1, 1, rect.h + 0.1);
    this.highlight.position.set(wx(rect.x) + (rect.w - 1) / 2, 0.03, wz(rect.y) + (rect.h - 1) / 2);
  }

  /** Kamera auf ein Feld schwenken. */
  lookAt(x: number, y: number): void {
    const t = new THREE.Vector3(wx(x), 0, wz(y));
    const d = t.clone().sub(this.controls.target);
    this.controls.target.add(d);
    this.camera.position.add(d);
  }

  // ---------------------------------------------------------------- Eingabe

  private setupPointer(): void {
    const el = this.renderer.domElement;
    let pointers = 0;
    let multi = false;
    el.addEventListener('pointerdown', (e) => {
      pointers++;
      if (pointers > 1) multi = true;
      if (pointers === 1) {
        multi = false;
        this.down = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }
    });
    const up = (e: PointerEvent) => {
      pointers = Math.max(0, pointers - 1);
      const d = this.down;
      if (!d || d.id !== e.pointerId) return;
      this.down = null;
      if (multi || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      const c = this.cellAt(e.clientX, e.clientY);
      if (c) this.onCellTap(c[0], c[1]);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => {
      pointers = Math.max(0, pointers - 1);
      this.down = null;
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const c = this.cellAt(e.clientX, e.clientY);
      if (c) this.onCellHover(c[0], c[1]);
    });
  }

  private cellAt(cx: number, cy: number): [number, number] | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.pickPlane, this.pickHit);
    if (!hit) return null;
    const x = Math.floor(hit.x + HALF);
    const y = Math.floor(hit.z + HALF);
    if (x < 0 || y < 0 || x >= GRID_SIZE || y >= GRID_SIZE) return null;
    return [x, y];
  }

  // ---------------------------------------------------------------- Ausgabe

  private resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    // Bildmitte neben ein offenes Panel rücken
    if (this.insetLeft > 0) this.camera.setViewOffset(w, h, -this.insetLeft / 2, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    if (!this.active) return;
    this.controls.update();
    // Kamera-Ziel im Bauplatz halten
    const t = this.controls.target;
    const lim = HALF + 4;
    const cx = THREE.MathUtils.clamp(t.x, -lim, lim);
    const cz = THREE.MathUtils.clamp(t.z, -lim, lim);
    if (cx !== t.x || cz !== t.z || t.y !== 0) {
      const d = new THREE.Vector3(cx - t.x, -t.y, cz - t.z);
      t.add(d);
      this.camera.position.add(d);
    }
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }
}

/** Billige Signatur der Stadt: Zonen und Gebäude */
function cityKey(city: CityState | undefined): string {
  if (!city) return '';
  let h = 0;
  let n = 0;
  for (const [k, z] of Object.entries(city.zones)) {
    n++;
    for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0;
    h = (h * 7 + z.length * 131 + z.charCodeAt(0)) | 0;
  }
  return `${n}:${h}:${city.lots.map((l) => `${l.x},${l.y},${l.level}`).join(';')}`;
}

/** Prozedurales Regolith: Rauschen, Körnung und kleine Krater. */
function makeRegolithTexture(seed: number, base: THREE.Color): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = mulberry32(seed);
  const css = (col: THREE.Color, a = 1) => `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${a})`;
  ctx.fillStyle = css(base);
  ctx.fillRect(0, 0, size, size);
  // weiche Flecken
  for (let i = 0; i < 70; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 20 + rnd() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = base.clone().multiplyScalar(0.8 + rnd() * 0.4);
    g.addColorStop(0, css(tone, 0.35));
    g.addColorStop(1, css(tone, 0));
    for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
    }
  }
  // Körnung
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 26;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  // kleine Krater
  for (let i = 0; i < 26; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 3 + rnd() ** 2 * 22;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = css(base.clone().multiplyScalar(0.78), 0.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - r * 0.15, y - r * 0.15, r * 0.82, 0, Math.PI * 2);
    ctx.fillStyle = css(base.clone().multiplyScalar(0.9), 0.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI * 0.9, Math.PI * 1.7);
    ctx.strokeStyle = css(base.clone().multiplyScalar(1.25), 0.5);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
