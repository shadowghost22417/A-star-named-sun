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

interface MissionVisual {
  sprite: THREE.Sprite;
  label: CSS2DObject;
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
const ASCENT_MS = 2600;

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
  private flight: { from: THREE.Vector3; dist: number; t: number; dir?: THREE.Vector3 } | null = null;
  private siteMarker: THREE.Group | null = null;
  private missionVis = new Map<number, MissionVisual>();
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
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x050608);
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.className = 'label-layer';
    container.appendChild(this.labelRenderer.domElement);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 20000);
    this.camera.position.set(0, 140, 220);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 2500;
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
    this.scene.add(this.makeStarfield());

    for (const def of BODIES) this.addBody(def);
    for (const def of BODIES) if (def.elements) this.scene.add(this.makeOrbitLine(def));
  }

  private addBody(def: BodyDef): void {
    const r = displayRadius(def);
    const group = new THREE.Group();
    group.name = def.id;

    const material =
      def.kind === 'star'
        ? new THREE.MeshBasicMaterial({ color: def.color })
        : new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.9, metalness: 0 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), material);
    group.add(mesh);

    if (def.kind === 'star') group.add(this.makeGlow(r));
    if (def.hasRing) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r * 1.3, r * 2.2, 96),
        new THREE.MeshBasicMaterial({ color: 0xd8c79a, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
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

  private makeStarfield(): THREE.Points {
    const N = 6000;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < N; k++) {
      const u = rnd() * 2 - 1;
      const t = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const R = 6000 + rnd() * 2000;
      pos.set([R * s * Math.cos(t), R * u, R * s * Math.sin(t)], k * 3);
      const b = 0.5 + rnd() * 0.5;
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
    const pin = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.35, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    pin.position.y = 0.17;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    head.position.y = 0.38;
    g.add(pin, head);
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
    const dist = getBody(id).kind === 'star' ? 220 : close ? Math.max(r * 4.6, 3) : Math.max(r * 10, 8);
    this.flight = { from: this.controls.target.clone(), dist, t: 0, dir: close ? this.siteDirection(id) : undefined };
  }

  /** Kamera folgt einem Raumfahrzeug. */
  followCraft(id: number): void {
    this.followMission = id;
    this.followId = null;
    // weit genug weg, um Start- und Zielkörper samt Flugbahn zu sehen
    this.flight = { from: this.controls.target.clone(), dist: 45, t: 0 };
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
    this.updateMissions(jd, performance.now());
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
      if (!v || !v.sprite.visible) {
        this.followMission = null;
        return;
      }
      target = this.tmp.copy(v.sprite.position);
    } else if (this.followId) {
      target = displayPosition(this.followId, jd, this.tmp);
    } else return;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt * 1.6);
      const k = 1 - Math.pow(1 - f.t, 3);
      const newTarget = f.from.clone().lerp(target, k);
      // Kamera-Offset beibehalten, aber Abstand zum Ziel angleichen.
      const offset = this.camera.position.clone().sub(this.controls.target);
      const len = offset.length();
      // Beim Planen einer Landung zu den Landestellen herumschwenken
      if (f.dir) offset.normalize().lerp(f.dir, Math.min(1, dt * 3)).normalize().multiplyScalar(len);
      offset.setLength(len + (f.dist - len) * Math.min(1, dt * 4));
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
        const near = this.camera.position.distanceTo(parent.group.position) < 70;
        v.label.visible = near;
        if (v.moonOrbit) v.moonOrbit.visible = near || camDist < 60;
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
        v.phase = m.phase;
        this.updateTransferLine(m, v);
      }
      if (v.ascentStart !== undefined && this.nationId) {
        const k = (now - v.ascentStart) / ASCENT_MS;
        if (k >= 1) v.ascentStart = undefined;
        else {
          const site = launchSitePosition(this.nationId, jd, new THREE.Vector3());
          const center = displayPosition('earth', jd, new THREE.Vector3());
          const normal = site.clone().sub(center).normalize();
          const r = displayRadius(getBody('earth'));
          const up = site.addScaledVector(normal, r * 1.6 * k * k);
          pos.copy(up.lerp(pos, Math.max(0, (k - 0.6) / 0.4)));
        }
      }
      v.sprite.position.copy(pos);
      v.sprite.visible = true;
      v.label.visible = true;
    }
    for (const [id, v] of this.missionVis) {
      if (seen.has(id)) continue;
      this.scene.remove(v.sprite);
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
    sprite.add(label);
    this.scene.add(sprite);
    return { sprite, label, phase: '' };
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
      new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, dashSize: 0.8, gapSize: 0.6 }),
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
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    pin.position.y = 0.11;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    flag.position.set(0.05, 0.19, 0);
    g.add(pin, flag);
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
