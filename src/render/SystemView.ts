import { onQualityChange, pixelRatio } from './quality';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { BODIES, getBody, type BodyDef } from '../data/bodies';
import { orbitalPeriodDays, positionFromElements } from '../sim/orbits';
import { getNation } from '../data/nations';
import { latLonToVector, makeEarthTexture } from './earthTexture';
import { bodyRotationY, compressAu, displayPosition, displayRadius, eclipticToThree, moonDisplayDistance } from './scale';
import type { GameState, MissionState } from '../core/state';
import { getMissionType, landsOnSurface } from '../data/missions';
import { getSite } from '../data/sites';
import { hasTransferLine, launchSitePosition, missionPosition, transferLine } from './missionPath';
import { CRAFT_SCALE, craftKind, makeCraft, setFlame } from './craft';
import { ATMOSPHERE, makeAtmosphere, makeLumpyGeometry, makePlanetTexture, makeRingTexture } from './planetTextures';
import { mulberry32 } from '../sim/random';

interface MissionVisual {
  sprite: THREE.Sprite;
  label: CSS2DObject;
  /** Träger der Beschriftung (bleibt auch nah sichtbar) */
  anchor: THREE.Object3D;
  /** 3D-Modell für den Nahzoom */
  model: THREE.Group;
  /** Trägerrakete während des Aufstiegs */
  rocket: THREE.Group;
  /** letzte Position (Ausrichtung entlang der Bewegung) */
  prev?: THREE.Vector3;
  /** Echtzeit-Start der Landeanimation */
  landStart?: number;
  visible: boolean;
  line?: THREE.Line;
  /** Echtzeit-Start der Aufstiegsanimation */
  ascentStart?: number;
  phase: string;
}

export interface SiteMarker {
  id: string;
  name: string;
  lat: number;
  lon: number;
  selected: boolean;
}

/** Dauer der Aufstiegsanimation in Echtzeit (ms) */
const ASCENT_MS = 6000;
/** Dauer der Landeanimation in Echtzeit (ms) */
const LANDING_MS = 4000;
/** Ab diesem Kameraabstand zeigt die Karte statt des Modells nur ein Symbol */
const CRAFT_NEAR = 1.6;
const UP = new THREE.Vector3(0, 1, 0);

interface BodyVisual {
  def: BodyDef;
  group: THREE.Group;
  mesh: THREE.Mesh;
  hit: THREE.Mesh;
  label: CSS2DObject;
  /** Bahnlinie des Mondes, sitzt am Mutterkörper */
  moonOrbit?: THREE.LineLoop;
}

/** 3D-Ansicht des gesamten Sonnensystems. */
export class SystemView {
  readonly renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private visuals = new Map<string, BodyVisual>();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private followId: string | null = null;
  private selectionRing: THREE.Mesh;
  private tmp = new THREE.Vector3();
  private lastTarget = new THREE.Vector3();
  private flight: { from: THREE.Vector3; dist: number; t: number; dir?: THREE.Vector3; startLen?: number } | null = null;
  private siteMarker: THREE.Group | null = null;
  private missionVis = new Map<number, MissionVisual>();
  /** Asteroidengürtel zwischen Mars und Jupiter */
  private belt!: THREE.InstancedMesh;
  private landed = new Map<number, THREE.Object3D>();
  private missionTex = makeCraftTexture();
  private followMission: number | null = null;
  private missions: MissionState[] = [];
  private nationId: string | null = null;
  private sites: { body: string; objs: CSS2DObject[] } | null = null;
  private insetLeft = 0;

  /** Wird bei Klick auf einen Körper aufgerufen. */
  onSelect: (id: string | null) => void = () => {};
  /** Klick auf ein Raumfahrzeug */
  onMissionPick: (id: number) => void = () => {};

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(pixelRatio());
    onQualityChange(() => this.renderer.setPixelRatio(pixelRatio()));
    this.renderer.setClearColor(0x050608);
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.className = 'label-layer';
    container.appendChild(this.labelRenderer.domElement);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.002, 120000);
    this.camera.position.set(0, 520, 820);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.02;
    this.controls.maxDistance = 9000;
    this.controls.zoomSpeed = 1.4;

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.025, 128),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
    );
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.buildScene();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.setupPicking();
  }

  private buildScene(): void {
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.12));
    const sunLight = new THREE.PointLight(0xfff2dd, 3, 0, 0);
    this.scene.add(sunLight);
    const stars = this.makeStarfield();
    stars.rotation.set(1.05, 0.3, 0.2);
    this.scene.add(stars);
    this.scene.add(new THREE.HemisphereLight(0x8090a0, 0x000000, 0.08));

    for (const def of BODIES) this.addBody(def);
    this.belt = this.makeBelt();
    this.scene.add(this.belt);
    for (const def of BODIES) if (def.elements) this.scene.add(this.makeOrbitLine(def));
  }

  private addBody(def: BodyDef): void {
    const r = displayRadius(def);
    const group = new THREE.Group();
    group.name = def.id;

    const map = def.id === 'earth' ? null : makePlanetTexture(def.id);
    const material =
      def.kind === 'star'
        ? new THREE.MeshBasicMaterial({ color: 0xffffff, map })
        : new THREE.MeshStandardMaterial({ color: map ? 0xffffff : def.color, map, roughness: 0.92, metalness: 0 });
    // Kleine Körper sind unregelmäßige Brocken
    const lumpy = def.kind === 'asteroid' || def.id === 'phobos' || def.id === 'deimos';
    const seed = [...def.id].reduce((s, c) => s * 31 + c.charCodeAt(0), 3) >>> 0;
    const geo = lumpy
      ? makeLumpyGeometry(r, seed, def.id === 'eros' ? 1.8 : def.id === 'phobos' ? 1.25 : 1.1)
      : new THREE.SphereGeometry(r, 96, 64);
    const mesh = new THREE.Mesh(geo, material);
    group.add(mesh);

    if (def.kind === 'star') {
      group.add(this.makeGlow(r));
      const corona = this.makeGlow(r);
      corona.scale.setScalar(r * 16);
      (corona.material as THREE.SpriteMaterial).opacity = 0.35;
      group.add(corona);
    }
    const atmo = ATMOSPHERE[def.id];
    if (atmo) group.add(makeAtmosphere(r, atmo, def.id === 'earth' ? 1.1 : 0.9));
    if (def.hasRing) {
      const geoRing = new THREE.RingGeometry(r * 1.25, r * 2.3, 128, 1);
      // UV radial: u von innen nach außen
      const pos = geoRing.attributes.position as THREE.BufferAttribute;
      const uv = geoRing.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const d = Math.hypot(pos.getX(i), pos.getY(i));
        uv.setXY(i, (d - r * 1.25) / (r * 1.05), 0.5);
      }
      const ring = new THREE.Mesh(
        geoRing,
        new THREE.MeshStandardMaterial({ map: makeRingTexture(), side: THREE.DoubleSide, transparent: true, roughness: 1, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2 + 0.47;
      group.add(ring);
    }

    // Unsichtbare, größere Trefferkugel erleichtert das Anklicken kleiner Körper.
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(r * 1.6, def.kind === 'moon' ? 0.5 : 1.5), 12, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.userData.bodyId = def.id;
    group.add(hit);

    const el = document.createElement('div');
    el.className = `body-label kind-${def.kind}`;
    el.textContent = def.name;
    el.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      this.onSelect(def.id);
    });
    const label = new CSS2DObject(el);
    label.position.set(0, r + 0.6, 0);
    label.center.set(0.5, 1);
    group.add(label);

    let moonOrbit: THREE.LineLoop | undefined;
    if (def.kind === 'moon') {
      const d = moonDisplayDistance(def);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < 96; k++) {
        const a = (k / 96) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d));
      }
      moonOrbit = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x8a9099, transparent: true, opacity: 0.25 }),
      );
      this.scene.add(moonOrbit);
    }

    this.scene.add(group);
    this.visuals.set(def.id, { def, group, mesh, hit, label, moonOrbit });
  }

  private makeOrbitLine(def: BodyDef): THREE.LineLoop {
    const period = orbitalPeriodDays(def)!;
    const pts: THREE.Vector3[] = [];
    const N = 360;
    // Bahnform zur Epoche J2000 – die Elemente ändern sich im Spielzeitraum kaum sichtbar.
    for (let k = 0; k < N; k++) {
      const p = positionFromElements(def.elements!, 2451545 + (k / N) * period);
      pts.push(eclipticToThree(compressAu(p)));
    }
    const color = def.kind === 'dwarf' ? 0x2c3036 : 0x3d424a;
    return new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }),
    );
  }

  private makeGlow(r: number): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,236,180,1)');
    g.addColorStop(0.25, 'rgba(255,200,110,0.55)');
    g.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(c),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    sprite.scale.setScalar(r * 6);
    return sprite;
  }

  /** Tausende Brocken in einem Draw-Call; der Gürtel dreht sich mit der Spielzeit. */
  private makeBelt(): THREE.InstancedMesh {
    const N = 2400;
    const rnd = mulberry32(2024);
    const mesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0x8a847a, roughness: 1, flatShading: true }),
      N,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      // Dichte nach innen und außen ausdünnen
      const au = 2.1 + (rnd() + rnd() + rnd()) / 3 * 1.2;
      const a = rnd() * Math.PI * 2;
      const p = compressAu({ x: Math.cos(a) * au, y: Math.sin(a) * au, z: (rnd() - 0.5) * 0.25 * au });
      eclipticToThree(p, v);
      const s = 0.04 + rnd() ** 4 * 0.35;
      e.set(rnd() * 6, rnd() * 6, rnd() * 6);
      q.setFromEuler(e);
      sc.set(s * (0.7 + rnd() * 0.6), s * (0.6 + rnd() * 0.5), s);
      m.compose(v, q, sc);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, col.setScalar(0.6 + rnd() * 0.5));
    }
    mesh.frustumCulled = false;
    return mesh;
  }

  private makeStarfield(): THREE.Points {
    const N = 14000;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < N; k++) {
      // Gut die Hälfte der Sterne liegt im Band der Milchstraße
      const band = k > N * 0.45;
      const u = band ? (rnd() + rnd() + rnd() - 1.5) * 0.16 : rnd() * 2 - 1;
      const t = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const R = 40000 + rnd() * 15000;
      pos.set([R * s * Math.cos(t), R * u, R * s * Math.sin(t)], k * 3);
      const b = band ? 0.25 + rnd() ** 2 * 0.6 : 0.35 + rnd() ** 3 * 0.65;
      const warm = rnd();
      col.set([b, b * (0.9 + warm * 0.1), b * (1.1 - warm * 0.3)], k * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true }),
    );
  }

  private setupPicking(): void {
    const el = this.renderer.domElement;
    let down = { x: 0, y: 0 };
    el.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    el.addEventListener('pointerup', (e) => {
      // Nur echte Klicks/Taps, kein Ziehen der Kamera. Finger zittern mehr als Mäuse.
      const tol = e.pointerType === 'touch' ? 12 : 5;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > tol) return;
      const rect = el.getBoundingClientRect();
      this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects([...this.visuals.values()].map((v) => v.hit), false);
      this.onSelect(hits.length ? (hits[0].object.userData.bodyId as string) : null);
    });
  }

  /** Erde mit Ländern der Spielernation einfärben und den Startplatz markieren. */
  setPlayerNation(nationId: string | null): void {
    const earth = this.visuals.get('earth')!;
    const mat = earth.mesh.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    const nation = nationId ? getNation(nationId) : null;
    this.nationId = nationId;
    const highlight = new Map<string, number>();
    if (nation) for (const c of nation.countries) highlight.set(c, 0xd8d4ca);
    mat.map = makeEarthTexture({ width: 1024, highlight, palette: 'natural' });
    mat.color.set(0xffffff);
    mat.needsUpdate = true;

    if (this.siteMarker) earth.group.remove(this.siteMarker);
    this.siteMarker = null;
    if (!nation) return;
    const r = displayRadius(earth.def);
    const g = new THREE.Group();
    // Markierung: aus der Ferne gut sichtbar, schrumpft beim Heranzoomen
    const marker = new THREE.Group();
    marker.name = 'marker';
    const pin = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.35, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    pin.position.y = 0.17;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    head.position.y = 0.38;
    marker.add(pin, head);
    g.add(marker, makeLaunchPad());
    g.position.copy(latLonToVector(nation.site.lat, nation.site.lon, r));
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), g.position.clone().normalize());
    earth.group.add(g);
    this.siteMarker = g;
  }

  /** Kamera folgt einem Körper und fliegt sanft heran. */
  focus(id: string | null, close = false): void {
    this.followId = id;
    this.followMission = null;
    if (!id) return;
    const r = displayRadius(getBody(id));
    const dist = getBody(id).kind === 'star' ? 900 : close ? Math.max(r * 4.6, 3) : Math.max(r * 10, 8);
    this.flight = { from: this.controls.target.clone(), dist, t: 0, dir: close ? this.siteDirection(id) : undefined };
  }

  /** Kamera folgt einem Raumfahrzeug. */
  followCraft(id: number): void {
    this.followMission = id;
    this.followId = null;
    // nah heran: Das Fahrzeug selbst ist zu sehen, Aufziehen zeigt die Flugbahn
    this.flight = { from: this.controls.target.clone(), dist: 0.45, t: 0 };
  }

  /** Linker Bildschirmbereich ist vom Panel verdeckt: Bildmitte in den freien Bereich schieben. */
  /** Systemkarte ein-/ausblenden (z. B. während der Außenposten-Ansicht). */
  setActive(on: boolean): void {
    this.renderer.domElement.style.display = on ? '' : 'none';
    this.labelRenderer.domElement.style.display = on ? '' : 'none';
    if (on) this.resize();
  }

  setInsetLeft(px: number): void {
    if (px === this.insetLeft) return;
    this.insetLeft = px;
    this.resize();
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
    this.camera.aspect = w / h;
    if (this.insetLeft > 0) this.camera.setViewOffset(w, h, -this.insetLeft / 2, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  /** Positionen aktualisieren und rendern. */
  render(jd: number, dtSeconds: number): void {
    for (const v of this.visuals.values()) {
      displayPosition(v.def.id, jd, v.group.position);
      v.group.rotation.y = bodyRotationY(v.def.id, jd);
      if (v.moonOrbit) displayPosition(v.def.parent!, jd, v.moonOrbit.position);
    }
    // Mittlere Umlaufzeit im Gürtel ~4,6 Jahre
    this.belt.rotation.y = ((jd - 2451545) / (4.6 * 365.25)) * Math.PI * 2;
    this.updateMissions(jd, performance.now());
    if (this.siteMarker) {
      const d = this.camera.position.distanceTo(this.visuals.get('earth')!.group.position);
      const k = Math.min(1, Math.max(0, (d - 3) / 25));
      const marker = this.siteMarker.getObjectByName('marker')!;
      marker.visible = k > 0.02;
      marker.scale.setScalar(Math.max(0.02, k));
    }
    this.updateCamera(jd, dtSeconds);
    this.updateLabelsAndRing();
    this.updateSiteVisibility();
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  private updateCamera(jd: number, dt: number): void {
    let target: THREE.Vector3;
    if (this.followMission !== null) {
      const v = this.missionVis.get(this.followMission);
      if (!v || !v.visible) {
        this.followMission = null;
        return;
      }
      target = this.tmp.copy(v.sprite.position);
    } else if (this.followId) {
      target = displayPosition(this.followId, jd, this.tmp);
    } else return;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt * 0.9);
      const k = 1 - Math.pow(1 - f.t, 3);
      const newTarget = f.from.clone().lerp(target, k);
      // Kamera-Offset beibehalten, aber Abstand zum Ziel angleichen.
      const offset = this.camera.position.clone().sub(this.controls.target);
      const len = offset.length();
      f.startLen ??= len;
      // Beim Planen einer Landung zu den Landestellen herumschwenken
      if (f.dir) offset.normalize().lerp(f.dir, Math.min(1, dt * 3)).normalize().multiplyScalar(len);
      // logarithmisch: auch große Abstandssprünge wirken gleichmäßig
      offset.setLength(Math.exp(Math.log(f.startLen) + (Math.log(f.dist) - Math.log(f.startLen)) * k));
      this.controls.target.copy(newTarget);
      this.camera.position.copy(newTarget).add(offset);
      if (f.t >= 1) this.flight = null;
    } else {
      // Mitbewegen: Verschiebung des Ziels seit dem letzten Frame auf die Kamera übertragen.
      const delta = target.clone().sub(this.lastTarget);
      this.controls.target.add(delta);
      this.camera.position.add(delta);
    }
    this.lastTarget.copy(target);
  }

  private updateLabelsAndRing(): void {
    const camDist = this.camera.position.distanceTo(this.controls.target);
    for (const v of this.visuals.values()) {
      if (v.def.kind === 'moon') {
        // Mondnamen nur zeigen, wenn man nah genug am Mutterplaneten ist.
        const parent = this.visuals.get(v.def.parent!)!;
        const near = this.camera.position.distanceTo(parent.group.position) < 120;
        v.label.visible = near;
        if (v.moonOrbit) v.moonOrbit.visible = near || camDist < 100;
      }
    }
    const sel = this.followId ? this.visuals.get(this.followId) : undefined;
    this.selectionRing.visible = !!sel && sel.def.kind !== 'star';
    if (sel) {
      const r = displayRadius(sel.def) * 1.35 + 0.15;
      this.selectionRing.position.copy(sel.group.position);
      this.selectionRing.scale.setScalar(r);
      this.selectionRing.quaternion.copy(this.camera.quaternion);
    }
  }
  // ------------------------------------------------------------------ Raumfahrzeuge

  /** Missionen aus dem Spielstand übernehmen (pro Frame, billig). */
  syncMissions(state: GameState): void {
    this.missions = state.missions;
  }

  private updateMissions(jd: number, now: number): void {
    const seen = new Set<number>();
    for (const m of this.missions) {
      const def = getMissionType(m.type);
      // Gelandete Sonden/Crews hinterlassen eine Markierung
      if (m.phase === 'done' && m.site && landsOnSurface(def)) {
        this.ensureLanded(m);
      }
      const pos = new THREE.Vector3();
      const at = missionPosition(m, jd, now, pos);
      if (!at) continue;
      seen.add(m.id);
      let v = this.missionVis.get(m.id);
      if (!v) {
        v = this.createMissionVisual(m);
        // Frisch gestartet: Aufstieg vom Startplatz zeigen
        if (m.phase === 'transfer' && jd - m.launchJd < 3) v.ascentStart = now;
        this.missionVis.set(m.id, v);
      }
      if (v.phase !== m.phase) {
        // Gerade gelandet: Abstieg zeigen
        if (v.phase === 'transfer' && m.phase === 'operating' && landsOnSurface(def) && m.site) v.landStart = now;
        v.phase = m.phase;
        this.updateTransferLine(m, v);
      }
      let rocketUp: THREE.Vector3 | null = null;
      let landing = false;
      if (v.ascentStart !== undefined && this.nationId) {
        const k = (now - v.ascentStart) / ASCENT_MS;
        if (k >= 1) v.ascentStart = undefined;
        else {
          const site = launchSitePosition(this.nationId, jd, new THREE.Vector3());
          const center = displayPosition('earth', jd, new THREE.Vector3());
          const normal = site.clone().sub(center).normalize();
          const r = displayRadius(getBody('earth'));
          // langsam abheben, dann beschleunigen und in die Bahn kippen
          const h = r * 1.6 * Math.pow(k, 2.2);
          const up = site.addScaledVector(normal, h);
          const blend = Math.max(0, (k - 0.55) / 0.45);
          pos.copy(up.lerp(pos, blend * blend));
          rocketUp = normal;
        }
      }
      if (v.landStart !== undefined && m.site) {
        const k = (now - v.landStart) / LANDING_MS;
        if (k >= 1) v.landStart = undefined;
        else {
          const center = displayPosition(m.target, jd, new THREE.Vector3());
          const normal = pos.clone().sub(center).normalize();
          pos.addScaledVector(normal, displayRadius(getBody(m.target)) * 0.5 * Math.pow(1 - k, 2));
          landing = true;
        }
      }
      const onSurface = m.phase === 'operating' && landsOnSurface(def) && !!m.site;
      v.sprite.position.copy(pos);
      v.model.position.copy(pos);
      v.rocket.position.copy(pos);
      v.anchor.position.copy(pos);
      v.visible = true;
      v.label.visible = true;
      // Ausrichtung
      if (rocketUp) v.rocket.quaternion.setFromUnitVectors(UP, rocketUp);
      else if (onSurface) {
        const center = displayPosition(m.target, jd, new THREE.Vector3());
        v.model.quaternion.setFromUnitVectors(UP, pos.clone().sub(center).normalize());
      } else if (v.prev) {
        const dir = pos.clone().sub(v.prev);
        if (dir.lengthSq() > 1e-12) v.model.lookAt(pos.clone().add(dir));
      }
      v.prev = (v.prev ?? new THREE.Vector3()).copy(pos);
      v.rocket.visible = !!rocketUp;
      v.model.visible = !rocketUp;
      setFlame(v.rocket, !!rocketUp, now);
      setFlame(v.model, landing, now);
      // Nah: Modell statt Symbol
      const d = this.camera.position.distanceTo(pos);
      const fade = Math.min(1, Math.max(0, (d - CRAFT_NEAR * 0.4) / CRAFT_NEAR));
      (v.sprite.material as THREE.SpriteMaterial).opacity = fade;
      v.sprite.visible = fade > 0.02;
    }
    for (const [id, v] of this.missionVis) {
      if (seen.has(id)) continue;
      this.scene.remove(v.sprite, v.model, v.rocket, v.anchor);
      v.label.element.remove();
      if (v.line) {
        this.scene.remove(v.line);
        v.line.geometry.dispose();
      }
      this.missionVis.delete(id);
    }
    // Markierungen gelöschter Missionen (neues Spiel) entfernen
    for (const [id, obj] of this.landed) {
      if (!this.missions.some((m) => m.id === id)) {
        obj.parent?.remove(obj);
        this.landed.delete(id);
      }
    }
  }

  private createMissionVisual(m: MissionState): MissionVisual {
    const def = getMissionType(m.type);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.missionTex, depthTest: false, transparent: true, sizeAttenuation: false }),
    );
    sprite.scale.setScalar(def.crewed ? 0.026 : 0.02);
    sprite.renderOrder = 10;
    const el = document.createElement('div');
    el.className = `craft-label${def.crewed ? ' crewed' : ''}`;
    el.textContent = m.name;
    el.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      this.onMissionPick(m.id);
    });
    const label = new CSS2DObject(el);
    label.center.set(-0.15, 0.5);
    // Beschriftung hängt am Modell, damit sie auch nah sichtbar bleibt
    const model = makeCraft(craftKind(m.type));
    const rocket = makeCraft('rocket', def.crewed);
    rocket.visible = false;
    const anchor = new THREE.Object3D();
    anchor.add(label);
    this.scene.add(sprite, model, rocket, anchor);
    return { sprite, label, anchor, model, rocket, phase: '', visible: true };
  }

  private updateTransferLine(m: MissionState, v: MissionVisual): void {
    if (v.line) {
      this.scene.remove(v.line);
      v.line.geometry.dispose();
      v.line = undefined;
    }
    if (!hasTransferLine(m)) return;
    const geo = new THREE.BufferGeometry().setFromPoints(transferLine(m));
    const line = new THREE.Line(
      geo,
      new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, dashSize: 2.4, gapSize: 1.8 }),
    );
    line.computeLineDistances();
    this.scene.add(line);
    v.line = line;
  }

  private ensureLanded(m: MissionState): void {
    if (this.landed.has(m.id) || !m.site) return;
    const body = this.visuals.get(m.target);
    if (!body) return;
    const s = getSite(m.site);
    const r = displayRadius(body.def);
    const g = new THREE.Group();
    // Gelandetes Fahrzeug bleibt stehen; daneben eine kleine Fahne
    const def = getMissionType(m.type);
    const craft = makeCraft(def.profile === 'outpost' ? 'lander' : craftKind(m.type));
    if (craftKind(m.type) !== 'lander') craft.scale.setScalar(CRAFT_SCALE * 0.8);
    g.add(craft);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.05, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    pole.position.set(0.03, 0.025, 0.02);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.012), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    flag.position.set(0.04, 0.044, 0.02);
    g.add(pole, flag);
    g.position.copy(latLonToVector(s.lat, s.lon, r));
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), g.position.clone().normalize());
    body.group.add(g);
    this.landed.set(m.id, g);
  }

  // ------------------------------------------------------------------ Landestellen

  /** Landestellen auf einem Körper anzeigen; Tippen wählt eine Stelle. */
  showSites(bodyId: string, markers: SiteMarker[], onPick: (id: string) => void): void {
    this.clearSites();
    const body = this.visuals.get(bodyId);
    if (!body) return;
    const r = displayRadius(body.def);
    const objs: CSS2DObject[] = [];
    for (const mk of markers) {
      const el = document.createElement('div');
      el.className = `site-marker${mk.selected ? ' selected' : ''}`;
      el.append(document.createElement('i'));
      const name = document.createElement('span');
      name.textContent = mk.name;
      el.append(name);
      el.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        onPick(mk.id);
      });
      const obj = new CSS2DObject(el);
      obj.position.copy(latLonToVector(mk.lat, mk.lon, r));
      obj.center.set(0.5, 0.5);
      body.group.add(obj);
      objs.push(obj);
    }
    this.sites = { body: bodyId, objs };
  }

  /** Mittlere Blickrichtung auf die angezeigten Landestellen (Weltkoordinaten). */
  private siteDirection(bodyId: string): THREE.Vector3 | undefined {
    if (!this.sites || this.sites.body !== bodyId || !this.sites.objs.length) return undefined;
    const body = this.visuals.get(bodyId)!;
    const sum = new THREE.Vector3();
    for (const o of this.sites.objs) sum.add(o.position.clone().normalize());
    if (sum.lengthSq() < 1e-6) return undefined;
    sum.normalize().applyQuaternion(body.group.quaternion);
    // etwas von oben, damit die Stellen nicht am Rand kleben
    return sum.add(new THREE.Vector3(0, 0.1, 0)).normalize();
  }

  clearSites(): void {
    if (!this.sites) return;
    for (const o of this.sites.objs) {
      o.parent?.remove(o);
      o.element.remove();
    }
    this.sites = null;
  }

  /** Stellen auf der Rückseite des Körpers ausblenden. */
  private updateSiteVisibility(): void {
    if (!this.sites) return;
    const body = this.visuals.get(this.sites.body)!;
    const w = new THREE.Vector3();
    for (const o of this.sites.objs) {
      o.getWorldPosition(w);
      const normal = o.position.clone().normalize().applyQuaternion(body.group.quaternion);
      o.visible = normal.dot(this.camera.position.clone().sub(w)) > 0;
    }
  }
}

/** Kleines Raute-Symbol für Raumfahrzeuge. */
function makeCraftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(32, 6);
  ctx.lineTo(58, 32);
  ctx.lineTo(32, 58);
  ctx.lineTo(6, 32);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(32, 32, 7, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Startrampe mit Turm – im Maßstab der Raketenmodelle. */
function makeLaunchPad(): THREE.Group {
  const g = new THREE.Group();
  const conc = new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x5e6168, roughness: 0.5, metalness: 0.6 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.004, 20), conc);
  pad.position.y = 0.002;
  g.add(pad);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.06, 0.008), steel);
  tower.position.set(0.014, 0.03, 0);
  g.add(tower);
  for (const y of [0.02, 0.04]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.002, 0.003), steel);
    arm.position.set(0.008, y, 0);
    g.add(arm);
  }
  return g;
}
