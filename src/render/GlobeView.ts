import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { NATIONS } from '../data/nations';
import { latLonToVector, makeCountryPicker, makeEarthTexture } from './earthTexture';

const R = 10;

/** 3D-Erdglobus für die Nationswahl. Tippen auf ein Land oder einen Startplatz wählt die Nation. */
export class GlobeView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000);
  private controls: OrbitControls;
  private earth: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private markers = new Map<string, THREE.Group>();
  private picker = makeCountryPicker(NATIONS);
  private raycaster = new THREE.Raycaster();
  private flight: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  private selected: string | null = null;
  private raf = 0;
  private disposed = false;
  private last = performance.now();
  private onResize = () => this.resize();

  onPick: (nationId: string) => void = () => {};

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x050608);
    container.appendChild(this.renderer.domElement);

    this.camera.position.set(0, 12, 36);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 60;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.rotateSpeed = 0.6;

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(30, 20, 40);
    this.scene.add(sun);

    this.earth = new THREE.Mesh(
      new THREE.SphereGeometry(R, 96, 64),
      new THREE.MeshStandardMaterial({ map: this.texture(null), roughness: 0.85 }),
    );
    this.scene.add(this.earth);
    this.scene.add(this.makeAtmosphere());

    for (const n of NATIONS) {
      const g = new THREE.Group();
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      pin.position.y = 0.6;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshBasicMaterial({ color: 0x8a9099 }));
      head.position.y = 1.25;
      g.add(pin, head);
      g.position.copy(latLonToVector(n.site.lat, n.site.lon, R));
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), g.position.clone().normalize());
      this.earth.add(g);
      this.markers.set(n.id, g);
    }

    this.setupPicking();
    this.resize();
    window.addEventListener('resize', this.onResize);
    this.loop();
  }

  private texture(selected: string | null): THREE.CanvasTexture {
    // Monochrom: wählbare Nationen etwas heller, die gewählte fast weiß.
    const highlight = new Map<string, number>();
    for (const n of NATIONS) for (const c of n.countries) highlight.set(c, n.id === selected ? 0xd9d6cf : 0x3a3f47);
    const emphasize = new Set(selected ? NATIONS.find((n) => n.id === selected)!.countries : []);
    return makeEarthTexture({ width: 2048, highlight, emphasize });
  }

  private makeAtmosphere(): THREE.Mesh {
    return new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.04, 64, 48),
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec3 vN; varying vec3 vV;
          void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0);
          vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `varying vec3 vN; varying vec3 vV;
          void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0);
          gl_FragColor = vec4(0.75,0.8,0.88,1.0) * f * 0.9; }`,
      }),
    );
  }

  private setupPicking(): void {
    const el = this.renderer.domElement;
    let down = { x: 0, y: 0 };
    el.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY };
      this.controls.autoRotate = false;
    });
    el.addEventListener('pointerup', (e) => {
      const tol = e.pointerType === 'touch' ? 12 : 5;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > tol) return;
      const rect = el.getBoundingClientRect();
      const p = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(p, this.camera);
      const hit = this.raycaster.intersectObject(this.earth, true)[0];
      if (!hit) return;
      // Startplatz-Marker angetippt?
      let obj: THREE.Object3D | null = hit.object;
      while (obj && obj !== this.earth) {
        for (const [id, g] of this.markers) if (g === obj) return this.onPick(id);
        obj = obj.parent;
      }
      if (hit.uv) {
        const lon = hit.uv.x * 360 - 180;
        const lat = hit.uv.y * 180 - 90;
        const id = this.picker(lat, lon);
        if (id) this.onPick(id);
      }
    });
  }

  /** Nation hervorheben und Globus zum Startplatz drehen. */
  select(nationId: string): void {
    if (this.selected === nationId) return;
    this.selected = nationId;
    const old = this.earth.material.map;
    this.earth.material.map = this.texture(nationId);
    this.earth.material.needsUpdate = true;
    old?.dispose();
    for (const [id, g] of this.markers) {
      const on = id === nationId;
      g.scale.setScalar(on ? 1.5 : 1);
      ((g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(on ? 0xffffff : 0x8a9099);
    }

    const n = NATIONS.find((x) => x.id === nationId)!;
    const dist = this.camera.position.length();
    const to = latLonToVector(n.view.lat, n.view.lon, dist);
    this.flight = { from: this.camera.position.clone(), to, t: 0 };
    this.controls.autoRotate = false;
  }

  private resize(): void {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Im Hochformat weiter weg, damit der Globus ganz zu sehen ist.
    this.camera.fov = w < h ? 55 : 40;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt * 1.2);
      const k = 1 - Math.pow(1 - f.t, 3);
      // Auf der Kugeloberfläche interpolieren, nicht durch die Erde hindurch.
      const len = f.from.length() + (f.to.length() - f.from.length()) * k;
      this.camera.position.copy(f.from).normalize().lerp(f.to.clone().normalize(), k).setLength(len);
      if (f.t >= 1) this.flight = null;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.earth.material.map?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
