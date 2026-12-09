import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getBody } from '../data/bodies';
import { GRID_SIZE, type ModuleId } from '../data/modules';
import type { OutpostState, RoverState, TileState } from '../core/state';
import { connectedTiles, roverPosition, tileDays } from '../sim/outpost';
import { mulberry32 } from '../sim/random';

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
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  private controls: OrbitControls;
  private ground: THREE.Mesh;
  private tilesGroup = new THREE.Group();
  private depositGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private rocks: THREE.InstancedMesh | null = null;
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
    done: new THREE.MeshStandardMaterial({ color: COLOR_DONE, roughness: 0.7, metalness: 0.15 }),
    core: new THREE.MeshStandardMaterial({ color: COLOR_CORE, roughness: 0.5, metalness: 0.2 }),
    dark: new THREE.MeshStandardMaterial({ color: COLOR_DARK, roughness: 0.8 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.3, metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfd2c4, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 }),
    build: new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.35 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x6d7076, roughness: 0.95 }),
    rover: new THREE.MeshStandardMaterial({ color: 0xe8e6e1, roughness: 0.6, metalness: 0.2 }),
  };
  private active = false;

  /** Tipp auf ein Rasterfeld */
  onCellTap: (x: number, y: number) => void = () => {};
  /** Zeiger über einem Feld (nur mit Maus) */
  onCellHover: (x: number, y: number) => void = () => {};

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x050608);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    this.controls.maxDistance = 70;
    this.controls.maxPolarAngle = 1.25;
    this.controls.minPolarAngle = 0.15;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-30, 22, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -32;
    sc.right = sc.top = 32;
    sc.far = 120;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);
    this.scene.fog = new THREE.Fog(0x050608, 60, 140);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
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

    this.scene.add(this.tilesGroup, this.depositGroup, this.ghostGroup, this.highlight);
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
      this.signature = this.depositSig = '';
      this.buildTerrain(o);
      for (const v of this.rovers.values()) this.scene.remove(v.group, v.line);
      this.rovers.clear();
      this.camera.position.set(-6, 26, 24);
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
    const base = new THREE.Color(getBody(o.body).color);
    // Fast farblos: nur ein Hauch der Körperfarbe
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    base.setHSL(hsl.h, Math.min(hsl.s, 0.18), 0.42);
    const mat = this.ground.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.map = makeRegolithTexture(o.id * 977 + o.site.length, base);
    mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
    mat.map.repeat.set(6, 6);
    mat.needsUpdate = true;

    if (this.rocks) {
      this.scene.remove(this.rocks);
      this.rocks.geometry.dispose();
    }
    const rnd = mulberry32(o.id * 7919 + 3);
    const n = 260;
    const rocks = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.3, 0),
      new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.8), roughness: 1, flatShading: true }),
      n,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let i = 0;
    while (i < n) {
      const x = (rnd() - 0.5) * 150;
      const z = (rnd() - 0.5) * 150;
      // Bauplatz bleibt frei
      if (Math.abs(x) < HALF + 1 && Math.abs(z) < HALF + 1) continue;
      const s = 0.4 + rnd() ** 3 * 4;
      e.set(rnd() * 6, rnd() * 6, rnd() * 6);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, s * 0.08, z), q, new THREE.Vector3(s, s * (0.5 + rnd() * 0.4), s));
      rocks.setMatrixAt(i++, m);
    }
    rocks.castShadow = rocks.receiveShadow = true;
    this.rocks = rocks;
    this.scene.add(rocks);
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
    this.syncRovers(o.rovers, jd);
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
      const g = t.kind === 'corridor' ? this.corridorMesh(t, occ) : this.moduleMesh(t.kind, t.w, t.h);
      const lit = t.done && connected.has(t.id);
      g.traverse((x) => {
        if (!(x instanceof THREE.Mesh)) return;
        x.castShadow = true;
        x.receiveShadow = true;
        if (!t.done) x.material = this.mats.build;
        else if (!lit && x.material !== this.mats.panel && x.material !== this.mats.pad) x.material = this.mats.dark;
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
      if (!n || n.kind === 'solar' || n.kind === 'landing_pad') continue;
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
            add(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 8), M.panel, ox, 0.45, oz);
          }
        }
        if (kind === 'quarters') {
          for (const s of [-0.4, 0, 0.4]) {
            add(new THREE.BoxGeometry(alongX ? 0.18 : 0.04, 0.12, alongX ? 0.04 : 0.18), M.panel, alongX ? s : r, r + 0.15, alongX ? r : s);
          }
        }
        break;
      }
      case 'solar': {
        for (const [ox, oz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
          add(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 4), M.done, ox, 0.4, oz);
          const p = add(new THREE.BoxGeometry(1.35, 0.04, 1.35), M.panel, ox, 0.82, oz);
          p.rotation.x = -0.35;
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
        add(new THREE.BoxGeometry(alongX ? long - 0.6 : r * 1.2, 0.25, alongX ? r * 1.2 : long - 0.6), new THREE.MeshStandardMaterial({ color: 0x6f8a6a, roughness: 1 }), 0, 0.2);
        break;
      }
      case 'storage': {
        add(new THREE.BoxGeometry(w - 0.3, 0.9, h - 0.3), M.done, 0, 0.45);
        for (const s of [-0.35, 0, 0.35]) add(new THREE.BoxGeometry(w - 0.24, 0.05, 0.06), M.panel, 0, 0.45 + s, h / 2 - 0.15);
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
      case 'landing_pad': {
        add(new THREE.CylinderGeometry(1.4, 1.45, 0.08, 24), M.pad, 0, 0.04);
        const ring = add(new THREE.TorusGeometry(1.05, 0.03, 4, 32), M.done, 0, 0.09);
        ring.rotation.x = Math.PI / 2;
        add(new THREE.BoxGeometry(0.08, 0.02, 0.8), M.done, -0.25, 0.09);
        add(new THREE.BoxGeometry(0.08, 0.02, 0.8), M.done, 0.25, 0.09);
        add(new THREE.BoxGeometry(0.5, 0.02, 0.08), M.done, 0, 0.09);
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
    const hit = this.raycaster.intersectObject(this.ground)[0];
    if (!hit) return null;
    const x = Math.floor(hit.point.x + HALF);
    const y = Math.floor(hit.point.z + HALF);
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
