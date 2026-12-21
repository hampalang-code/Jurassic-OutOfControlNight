/**
 * v2.0 renderer: 2.5D realistic Three.js scene.
 * - Orthographic top-down camera (world y increases DOWN; Three y = -world y).
 * - Painted full-map ground + prop planes + animated actor planes.
 * - Day/night darkness + radial visibility + flashlight cone shader, additive light glows.
 * - Weather/rain/vignette/flash DOM atmosphere layer; particles/tracers/decals/pickups/markers.
 * All art comes from art/contract (procedural canvases); no external images.
 */
import * as THREE from 'three';
import type { CharacterId, DinoSpecies, NpcId, TimePhase, WeaponId } from './types';
import type { V2MapDef } from '../world/types';
import type {
  ActorArt, AnimName, ArtCanvas, CreatureArt, DinoArt, HumanArt, WorldArt,
} from '../art/contract';

export interface RendererArt {
  creatures: CreatureArt;
  world: WorldArt;
  icons?: Record<string, ArtCanvas>;
}

export interface RenderActor {
  id: string;
  kind: 'dino' | 'hero' | 'npc';
  species?: DinoSpecies;
  charId?: CharacterId;
  npcId?: NpcId;
  x: number;
  y: number;
  facing: number;
  anim: AnimName;
  /** Seconds since animation started (loops; death holds last frame). */
  animT: number;
  aiming?: boolean;
  weaponId?: WeaponId;
  scale?: number;
  alpha?: number;
  dead?: boolean;
  hitFlash?: number;
  sedated?: boolean;
  /** Hide shadow (e.g. hidden player). */
  noShadow?: boolean;
  /** Presentation-only motion offsets (never affect gameplay or hit tests). */
  lean?: number;
  bob?: number;
  squash?: number;
  ghost?: boolean;
}

export interface RenderPickup {
  id: string;
  x: number;
  y: number;
  kind: 'weapon' | 'ammo' | 'supplies' | 'material' | 'archive' | 'log' | 'quest' | 'cache';
  icon?: string;
  label?: string;
  highlight?: boolean;
}

export interface RenderMarker {
  id: string;
  x: number;
  y: number;
  kind: 'objective' | 'safehouse' | 'quest' | 'cache' | 'nest' | 'npc' | 'trex' | 'archive' | 'log' | 'node';
  label?: string;
  dim?: boolean;
  pulsing?: boolean;
}

export interface RenderDynamicLight {
  x: number;
  y: number;
  radius: number;
  /** CSS hex color. */
  color?: string;
  intensity?: number;
  flicker?: number;
}

export interface RenderDecal {
  id: string;
  x: number;
  y: number;
  r: number;
  kind: 'blood' | 'scorch' | 'water';
  alpha?: number;
}

export interface RenderEffect {
  id?: string;
  kind: 'tracer' | 'muzzle' | 'blood' | 'explosion' | 'ring' | 'spark' | 'smoke' | 'shock' | 'dust' | 'shell';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  radius?: number;
  color?: string;
  age: number;
  ttl: number;
}

export interface RenderEnv {
  phase: TimePhase;
  /** 0 = full daylight (no darkness overlay), 1 = pitch black. */
  darkness: number;
  rain: number;
  storm: number;
  interior?: boolean;
  /** Radial visibility radius at night (world units). */
  visibility: number;
  flashlightOn: boolean;
  flashlightRange?: number;
  /** Screen lightning flash 0..1. */
  flash?: number;
  hurt?: number;
  danger?: number;
  /** Power outage: static map lights go dark (upgraded safehouse lights remain). */
  powerOut?: boolean;
  /** Optional explicit camera target (boss framing); when absent the camera follows player + aim lead. */
  camX?: number;
  camY?: number;
  /** Camera view height (world units). */
  zoom?: number;
  /** Directional recoil kick in Three camera space (world units). */
  camKickX?: number;
  camKickY?: number;
}

export interface RenderScene {
  map: V2MapDef;
  dt: number;
  time: number;
  env: RenderEnv;
  player: {
    x: number;
    y: number;
    facing: number;
    aim: number;
    aiming: boolean;
    hidden: boolean;
    weaponId: WeaponId;
    moving: boolean;
    sprinting: boolean;
    anim: AnimName;
    animT: number;
  };
  actors: RenderActor[];
  pickups: RenderPickup[];
  markers: RenderMarker[];
  lights: RenderDynamicLight[];
  decals: RenderDecal[];
  effects: RenderEffect[];
  /** Indices into map.props to hide (e.g. exploded barrels). */
  hiddenProps?: number[];
}

const BASE_VIEW_HEIGHT = 650;
const VIEW_MARGIN = 90;

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

interface MeshEntry {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  w: number;
  h: number;
  ax: number;
  ay: number;
  flip: boolean;
}

const UNIT_GEO = new THREE.PlaneGeometry(1, 1);

function makeRadialTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, col] of stops) g.addColorStop(p, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const DARK_SHADER_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const DARK_SHADER_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uCam;      // world camera centre
  uniform vec2 uHalf;     // world half-extents of the overlay quad
  uniform vec2 uPlayer;
  uniform vec2 uAim;
  uniform float uNight;
  uniform float uVisible;
  uniform float uFlashOn;
  uniform float uFlashRange;
  uniform vec2 uFlashDir;
  uniform float uFlashCos;
  uniform int uLightCount;
  uniform vec4 uLights[14]; // x, y, radius, intensity
  void main() {
    vec2 world = vec2(uCam.x + (vUv.x - 0.5) * 2.0 * uHalf.x, uCam.y - (vUv.y - 0.5) * 2.0 * uHalf.y);
    float vis = 0.0;
    // radial ambient visibility around the player
    float dp = distance(world, uPlayer);
    vis = max(vis, 1.0 - smoothstep(uVisible * 0.35, uVisible, dp));
    // flashlight cone
    if (uFlashOn > 0.5) {
      vec2 d = world - uPlayer;
      float len = length(d);
      if (len > 0.001 && len < uFlashRange) {
        float c = dot(d / len, uFlashDir);
        float cone = smoothstep(uFlashCos, mix(uFlashCos, 1.0, 0.55), c);
        float fall = 1.0 - smoothstep(uFlashRange * 0.45, uFlashRange, len);
        vis = max(vis, cone * fall);
      }
    }
    // local lights
    for (int i = 0; i < 14; i++) {
      if (i >= uLightCount) break;
      vec4 l = uLights[i];
      float d = distance(world, l.xy);
      if (d < l.z) {
        float f = 1.0 - d / l.z;
        vis = max(vis, clamp(f * f * l.w, 0.0, 1.0));
      }
    }
    float alpha = uNight * (1.0 - clamp(vis, 0.0, 1.0));
    // subtle cool storm-night tint
    vec3 col = mix(vec3(0.018, 0.03, 0.034), vec3(0.05, 0.075, 0.09), uNight * 0.4);
    gl_FragColor = vec4(col, alpha);
  }
`;

export class V2Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly canvas: HTMLCanvasElement;
  readonly container: HTMLElement;
  private readonly art: RendererArt;
  private readonly texCache = new WeakMap<ArtCanvas, THREE.CanvasTexture>();
  private map: V2MapDef | null = null;
  private mapGroup: THREE.Group | null = null;
  private actorGroup: THREE.Group;
  private fxGroup: THREE.Group;
  private pickupGroup: THREE.Group;
  private markerGroup: THREE.Group;
  private decalGroup: THREE.Group;
  private lightGroup: THREE.Group;
  private shadowTex: THREE.CanvasTexture;
  private glowTex: THREE.CanvasTexture;
  private softTex: THREE.CanvasTexture;
  private ringTex: THREE.CanvasTexture;
  private tracerTex: THREE.CanvasTexture;
  private actors = new Map<string, { mesh: MeshEntry; shadow: THREE.Mesh; kind: RenderActor['kind']; framesKey: string }>();
  private pickups = new Map<string, MeshEntry & { glow: THREE.Mesh }>();
  private markers = new Map<string, MeshEntry & { glow: THREE.Mesh }>();
  private decals = new Map<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>();
  private lightMeshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private effects: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private overlayMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private underlayMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private flashDiv: HTMLDivElement;
  private weatherDiv: HTMLDivElement;
  private vignetteDiv: HTMLDivElement;
  private readonly darkUniforms: Record<string, THREE.IUniform>;
  private cameraX = 0;
  private cameraY = 0;
  private viewW = 1280;
  private viewH = 720;
  private viewHeight = BASE_VIEW_HEIGHT;
  private targetHeight = BASE_VIEW_HEIGHT;
  private shakeAmp = 0;
  private shakeT = 0;
  private shakeDur = 0;
  private flashValue = 0;
  private disposed = false;
  private resizeObs: ResizeObserver | null = null;
  private isTouch = false;
  private lastMapId = '';
  private markerTex: Record<string, THREE.CanvasTexture> = {};
  private mapPropMeshes: Array<{ mesh: THREE.Mesh; index: number }> = [];

  constructor(container: HTMLElement, art: RendererArt) {
    this.container = container;
    this.art = art;
    this.isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x050c0a, 1);
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'v2-canvas';
    this.container.appendChild(this.canvas);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isTouch ? 1.6 : 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-500, 500, 325, -325, 0.1, 200);
    this.camera.position.set(0, 0, 60);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(this.camera);

    this.actorGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.pickupGroup = new THREE.Group();
    this.markerGroup = new THREE.Group();
    this.decalGroup = new THREE.Group();
    this.lightGroup = new THREE.Group();
    this.scene.add(this.decalGroup, this.actorGroup, this.fxGroup, this.pickupGroup, this.markerGroup, this.lightGroup);

    this.shadowTex = makeRadialTexture([[0, 'rgba(0,0,0,0.62)'], [0.55, 'rgba(0,0,0,0.28)'], [1, 'rgba(0,0,0,0)']]);
    this.glowTex = makeRadialTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.72)'], [0.55, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]);
    this.softTex = makeRadialTexture([[0, 'rgba(255,255,255,0.85)'], [0.45, 'rgba(255,255,255,0.34)'], [1, 'rgba(255,255,255,0)']]);
    this.ringTex = this.makeRingTexture();
    this.tracerTex = this.makeTracerTexture();

    // Subtle darkening underlay for the map edge / mood (below everything, above ground not needed).
    this.darkUniforms = {
      uCam: { value: new THREE.Vector2() },
      uHalf: { value: new THREE.Vector2(500, 325) },
      uPlayer: { value: new THREE.Vector2() },
      uAim: { value: new THREE.Vector2(1, 0) },
      uNight: { value: 0 },
      uVisible: { value: 300 },
      uFlashOn: { value: 0 },
      uFlashRange: { value: 560 },
      uFlashDir: { value: new THREE.Vector2(1, 0) },
      uFlashCos: { value: Math.cos(0.46) },
      uLightCount: { value: 0 },
      uLights: { value: Array.from({ length: 14 }, () => new THREE.Vector4(0, 0, 1, 0)) },
    };
    this.overlayMesh = new THREE.Mesh(
      UNIT_GEO,
      new THREE.ShaderMaterial({
        uniforms: this.darkUniforms,
        vertexShader: DARK_SHADER_VERT,
        fragmentShader: DARK_SHADER_FRAG,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.overlayMesh.renderOrder = 9500;
    this.overlayMesh.frustumCulled = false;
    this.scene.add(this.overlayMesh);

    this.underlayMesh = new THREE.Mesh(
      UNIT_GEO,
      new THREE.MeshBasicMaterial({ map: this.softTex, color: 0x0a1416, transparent: true, opacity: 0.0, depthTest: false, depthWrite: false }),
    );
    this.underlayMesh.renderOrder = 1;
    this.underlayMesh.frustumCulled = false;
    this.underlayMesh.visible = false;
    this.scene.add(this.underlayMesh);

    // DOM atmosphere layers (above canvas, below UI root).
    this.weatherDiv = document.createElement('div');
    this.weatherDiv.className = 'v2-weather';
    this.vignetteDiv = document.createElement('div');
    this.vignetteDiv.className = 'v2-vignette';
    this.flashDiv = document.createElement('div');
    this.flashDiv.className = 'v2-flash';
    const stage = document.createElement('div');
    stage.className = 'v2-stage';
    stage.appendChild(this.weatherDiv);
    stage.appendChild(this.vignetteDiv);
    stage.appendChild(this.flashDiv);
    this.container.appendChild(stage);
    this.stageEl = stage;

    this.resize();
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(this.container);
    }
  }
  private stageEl: HTMLDivElement;

  private makeRingTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = 'rgba(255,255,255,1)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  private makeTracerTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.35, 'rgba(255,240,200,0.85)');
    g.addColorStop(0.7, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private getTexture(canvas: ArtCanvas): THREE.CanvasTexture {
    let t = this.texCache.get(canvas);
    if (!t) {
      t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      this.texCache.set(canvas, t);
    }
    return t;
  }

  private onResize = (): void => this.resize();
  private resize(): void {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(200, this.container.clientHeight || window.innerHeight || 720);
    this.viewW = w;
    this.viewH = h;
    this.renderer.setSize(w, h, false);
    this.applyCamera();
  }
  private applyCamera(): void {
    const aspect = this.viewW / this.viewH;
    const hh = this.viewHeight;
    const hw = hh * aspect;
    this.camera.left = -hw / 2;
    this.camera.right = hw / 2;
    this.camera.top = hh / 2;
    this.camera.bottom = -hh / 2;
    this.camera.updateProjectionMatrix();
  }

  private disposeGroup(group: THREE.Object3D): void {
    for (const child of [...group.children]) {
      group.remove(child);
      const m = child as THREE.Mesh;
      if (m.geometry && m.geometry !== UNIT_GEO) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    }
  }

  /** Build the static map layers (ground + props + static glows). Call on chapter/region entry. */
  setMap(map: V2MapDef): void {
    if (this.lastMapId === map.id && this.mapGroup) return;
    this.lastMapId = map.id;
    this.map = map;
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.disposeGroup(this.mapGroup);
    }
    const group = new THREE.Group();
    this.mapGroup = group;
    this.scene.add(group);

    // Painted ground plane.
    const groundCanvas = this.art.world.grounds[map.id as 'ch1' | 'ch2' | 'ch3'];
    if (groundCanvas) {
      const tex = this.getTexture(groundCanvas);
      tex.flipY = true;
      const mat = new THREE.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false, toneMapped: false });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), mat);
      ground.position.set(map.width / 2, -map.height / 2, 0);
      ground.renderOrder = 0;
      group.add(ground);
    } else {
      const mat = new THREE.MeshBasicMaterial({ color: 0x16231c, depthTest: false, depthWrite: false });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), mat);
      ground.position.set(map.width / 2, -map.height / 2, 0);
      ground.renderOrder = 0;
      group.add(ground);
    }

    // Props.
    this.mapPropMeshes = [];
    for (let pi = 0; pi < map.props.length; pi += 1) {
      const p = map.props[pi];
      const canvas = this.art.world.props[p.key];
      if (!canvas) continue;
      const tex = this.getTexture(canvas);
      const height = p.height ?? 100;
      const aspect = canvas.height > 0 ? canvas.width / canvas.height : 1;
      const width = height * aspect;
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        toneMapped: false, opacity: p.alpha ?? 1,
      });
      const mesh = new THREE.Mesh(UNIT_GEO, mat);
      mesh.frustumCulled = false;
      const layer = p.layer ?? (p.key === 'mud_pool' || p.key === 'dock_pier' ? 'ground' : 'normal');
      const base = layer === 'foreground' ? 8000 : layer === 'ground' ? 4 : 100;
      const ax = 0.5;
      const ay = 0.92;
      const flip = !!p.flip;
      mesh.scale.set(width * (flip ? -1 : 1), height, 1);
      const offsetX = (flip ? -(ax - 0.5) : ax - 0.5) * width;
      mesh.position.set(p.x - offsetX, -(p.y - (ay - 0.5) * height), 0);
      mesh.renderOrder = base + Math.round(p.y) + (p.sortBias ?? 0);
      mesh.userData.propIndex = pi;
      group.add(mesh);
      this.mapPropMeshes.push({ mesh, index: pi });
    }
    // Static map lights → additive glows (rebuilt per frame for nearby/flicker; handled in render()).
    this.lightMeshes = [];
    this.disposeGroup(this.lightGroup);
    this.decals.clear();
    this.disposeGroup(this.decalGroup);
    this.clearActors();
    this.clearPickups();
    this.clearMarkers();
  }

  private clearActors(): void {
    for (const a of this.actors.values()) {
      this.actorGroup.remove(a.mesh.mesh);
      a.mesh.mesh.material.dispose();
      this.actorGroup.remove(a.shadow);
      (a.shadow.material as THREE.Material).dispose();
    }
    this.actors.clear();
  }
  private clearPickups(): void {
    for (const p of this.pickups.values()) {
      this.pickupGroup.remove(p.mesh);
      p.mesh.material.dispose();
      this.pickupGroup.remove(p.glow);
      (p.glow.material as THREE.Material).dispose();
    }
    this.pickups.clear();
  }
  private clearMarkers(): void {
    for (const m of this.markers.values()) {
      this.markerGroup.remove(m.mesh);
      m.mesh.material.dispose();
      this.markerGroup.remove(m.glow);
      (m.glow.material as THREE.Material).dispose();
    }
    this.markers.clear();
  }

  private actorFrames(actor: RenderActor): { frames: ArtCanvas[]; height: number; ax: number; ay: number; key: string } | null {
    if (actor.kind === 'dino' && actor.species) {
      const d: DinoArt | undefined = this.art.creatures.dinos[actor.species];
      if (!d) return null;
      let frames: ArtCanvas[] | undefined;
      if (actor.dead || actor.anim === 'death') frames = d.frames.death;
      else if (actor.sedated) frames = d.frames.idle;
      else if (actor.anim === 'attack') frames = d.frames.attack;
      else if (actor.anim === 'hurt') frames = d.frames.hurt;
      else if (actor.anim === 'roar') frames = d.frames.roar;
      else if (actor.anim === 'limp') frames = d.frames.limp;
      else if (actor.anim === 'run') frames = d.frames.run;
      else if (actor.anim === 'walk') frames = d.frames.walk;
      else frames = d.frames.idle;
      frames = frames && frames.length ? frames : d.frames.idle;
      return { frames, height: d.height, ax: d.anchorX ?? 0.5, ay: d.anchorY ?? 0.9, key: `${actor.species}:${actor.dead ? 'death' : actor.anim}` };
    }
    const human: HumanArt | undefined =
      actor.kind === 'hero' && actor.charId ? this.art.creatures.heroes[actor.charId]
        : actor.kind === 'npc' && actor.npcId ? this.art.creatures.npcs[actor.npcId] : undefined;
    if (!human) return null;
    let frames: ArtCanvas[] | undefined;
    if (actor.dead || actor.anim === 'dead') frames = human.frames.dead;
    else if (actor.anim === 'dodge') frames = human.frames.dodge;
    else if (actor.anim === 'melee') frames = human.frames.melee;
    else if (actor.anim === 'hurt') frames = human.frames.hurt;
    else if (actor.anim === 'run' || actor.anim === 'walk') frames = human.frames.run;
    else if (actor.anim === 'attack') frames = human.frames.melee ?? human.frames.run;
    else frames = human.frames.idle;
    if (actor.aiming && actor.kind === 'hero' && human.aim) {
      const wf = (actor.weaponId && human.aim[actor.weaponId]) || human.aim.pistol || human.aim.rifle;
      if (wf && wf.length) frames = wf;
    }
    frames = frames && frames.length ? frames : human.frames.idle;
    return { frames, height: human.height, ax: human.anchorX ?? 0.5, ay: human.anchorY ?? 0.9, key: `${actor.id}:${actor.dead ? 'dead' : actor.anim}:${actor.aiming ? actor.weaponId : ''}` };
  }

  private animFrameIndex(actor: RenderActor, len: number): number {
    if (len <= 1) return 0;
    if (actor.dead || actor.anim === 'death' || actor.anim === 'dead') return len - 1;
    let fps = 8;
    if (actor.anim === 'idle') fps = 3;
    else if (actor.anim === 'walk') fps = 6;
    else if (actor.anim === 'run') fps = 10;
    else if (actor.anim === 'attack') fps = 10;
    else if (actor.anim === 'roar') fps = 5;
    else if (actor.anim === 'limp') fps = 5;
    else if (actor.anim === 'hurt') fps = 8;
    else if (actor.anim === 'melee') fps = 10;
    else if (actor.anim === 'dodge') fps = 10;
    if (actor.aiming && actor.kind === 'hero') return Math.min(len - 1, Math.floor(actor.animT * 3) % len);
    if (actor.anim === 'attack' || actor.anim === 'hurt' || actor.anim === 'roar' || actor.anim === 'melee' || actor.anim === 'dodge') {
      return Math.min(len - 1, Math.floor(actor.animT * fps));
    }
    return Math.floor(actor.animT * fps) % len;
  }

  private syncActors(scene: RenderScene): void {
    const seen = new Set<string>();
    for (const a of scene.actors) {
      seen.add(a.id);
      const fa = this.actorFrames(a);
      if (!fa) continue;
      const fi = this.animFrameIndex(a, fa.frames.length);
      const canvas = fa.frames[Math.max(0, Math.min(fa.frames.length - 1, fi))];
      const tex = this.getTexture(canvas);
      const h = fa.height * (a.scale ?? 1);
      const aspect = canvas.height > 0 ? canvas.width / canvas.height : 1;
      const w = h * aspect;
      const flip = Math.cos(a.facing) < 0;
      let entry = this.actors.get(a.id);
      if (!entry) {
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
        const mesh = new THREE.Mesh(UNIT_GEO, mat);
        mesh.frustumCulled = false;
        const shadowMat = new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthTest: false, depthWrite: false, opacity: 0.85 });
        const shadow = new THREE.Mesh(UNIT_GEO, shadowMat);
        shadow.frustumCulled = false;
        this.actorGroup.add(shadow, mesh);
        entry = { mesh: { mesh, w, h, ax: fa.ax, ay: fa.ay, flip }, shadow, kind: a.kind, framesKey: fa.key };
        this.actors.set(a.id, entry);
      }
      const e = entry.mesh;
      const set = (e.mesh.material as THREE.MeshBasicMaterial);
      if (set.map !== tex) {
        set.map = tex;
        set.needsUpdate = true;
      }
      const alpha = a.alpha ?? 1;
      set.opacity = alpha;
      set.color.setHex(0xffffff);
      // Presentation-only squash/stretch (anchored at the feet), lean and bob.
      const sy = Math.max(0.78, Math.min(1.22, a.squash ?? 1));
      const sx = 1 + (1 - sy) * 0.62;
      const wEff = w * sx;
      const hEff = h * sy;
      e.w = wEff;
      e.h = hEff;
      e.ax = fa.ax;
      e.ay = fa.ay;
      e.flip = flip;
      e.mesh.scale.set(wEff * (flip ? -1 : 1), hEff, 1);
      const offsetX = (flip ? -(fa.ax - 0.5) : fa.ax - 0.5) * wEff;
      const relX = -offsetX;
      const relYUp = (fa.ay - 0.5) * hEff;
      const lean = a.lean ?? 0;
      const cl = Math.cos(lean);
      const sl = Math.sin(lean);
      const rx = cl * relX - sl * relYUp;
      const ry = sl * relX + cl * relYUp;
      const bob = a.bob ?? 0;
      e.mesh.position.set(a.x + rx, -a.y + bob + ry, 0);
      e.mesh.rotation.z = lean;
      const order = 110 + Math.round(a.y);
      e.mesh.renderOrder = order;
      const sh = entry.shadow;
      const sw = Math.max(28, h * 0.55);
      const sh2 = Math.max(12, h * 0.14);
      sh.scale.set(sw, sh2, 1);
      sh.position.set(a.x, -a.y + 2, 0);
      sh.renderOrder = order - 1;
      sh.visible = !a.noShadow && !a.ghost && alpha > 0.2;
      (sh.material as THREE.MeshBasicMaterial).opacity = 0.62 * alpha;
      // Hit flash: additive red/white overlay could be a separate glow; use color tint.
      if (a.hitFlash && a.hitFlash > 0) {
        set.color.setHex(0xffd9c2);
      }
      if (a.ghost) {
        set.color.setHex(0xcfeade);
      }
    }
    for (const [id, e] of this.actors) {
      if (seen.has(id)) continue;
      this.actorGroup.remove(e.mesh.mesh);
      e.mesh.mesh.material.dispose();
      this.actorGroup.remove(e.shadow);
      (e.shadow.material as THREE.Material).dispose();
      this.actors.delete(id);
    }
  }

  private markerIconKey(kind: RenderMarker['kind']): string {
    switch (kind) {
      case 'objective': return 'ui:objective';
      case 'safehouse': return 'ui:save';
      case 'quest': return 'ui:quest';
      case 'cache': return 'ui:map';
      case 'nest': return 'ui:danger';
      case 'npc': return 'ui:objective';
      case 'trex': return 'ui:danger';
      case 'archive': return 'ui:archive';
      case 'log': return 'ui:archive';
      default: return 'ui:objective';
    }
  }

  private getMarkerTex(kind: RenderMarker['kind']): THREE.CanvasTexture {
    const key = this.markerIconKey(kind);
    const icon = this.art.icons?.[key];
    if (icon) {
      const t = new THREE.CanvasTexture(icon);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    let t = this.markerTex[kind];
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const ctx = c.getContext('2d')!;
    const col =
      kind === 'objective' ? '#ffcf6e' : kind === 'safehouse' ? '#8fe3b0' : kind === 'quest' ? '#7fc9ff'
        : kind === 'nest' || kind === 'trex' ? '#ff6a52' : '#e8d8b0';
    ctx.translate(48, 48);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(8,14,12,0.85)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.rect(-24, -24, 48, 48);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.markerTex[kind] = t;
    return t;
  }

  private syncMarkers(scene: RenderScene): void {
    const seen = new Set<string>();
    for (const m of scene.markers) {
      seen.add(m.id);
      let entry = this.markers.get(m.id);
      const tex = this.getMarkerTex(m.kind);
      if (!entry) {
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
        const mesh = new THREE.Mesh(UNIT_GEO, mat);
        mesh.frustumCulled = false;
        const gmat = new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, color: m.kind === 'nest' || m.kind === 'trex' ? 0xff5030 : 0xffc46a, toneMapped: false });
        const glow = new THREE.Mesh(UNIT_GEO, gmat);
        glow.frustumCulled = false;
        this.markerGroup.add(glow, mesh);
        entry = { mesh, w: 44, h: 44, ax: 0.5, ay: 0.5, flip: false, glow };
        this.markers.set(m.id, entry);
      }
      const size = m.kind === 'objective' ? 54 : m.kind === 'trex' || m.kind === 'nest' ? 42 : 38;
      entry.mesh.scale.set(size, size, 1);
      const bob = Math.sin(scene.time * 2.4 + m.x * 0.01) * 6;
      entry.mesh.position.set(m.x, -(m.y - 34 + bob), 0);
      entry.mesh.renderOrder = 9000;
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = m.dim ? 0.65 : 1;
      entry.glow.scale.set(size * 2.3, size * 2.3, 1);
      entry.glow.position.set(m.x, -(m.y - 34 + bob), 0);
      entry.glow.renderOrder = 8999;
      (entry.glow.material as THREE.MeshBasicMaterial).opacity = m.dim ? 0.22 : 0.5;
    }
    for (const [id, m] of this.markers) {
      if (seen.has(id)) continue;
      this.markerGroup.remove(m.mesh);
      m.mesh.material.dispose();
      this.markerGroup.remove(m.glow);
      (m.glow.material as THREE.Material).dispose();
      this.markers.delete(id);
    }
  }

  private syncPickups(scene: RenderScene): void {
    const seen = new Set<string>();
    for (const p of scene.pickups) {
      seen.add(p.id);
      let entry = this.pickups.get(p.id);
      if (!entry) {
        const icon = p.icon ? this.art.icons?.[p.icon] : undefined;
        let tex: THREE.CanvasTexture;
        if (icon) {
          const t = this.getTexture(icon);
          t.colorSpace = THREE.SRGBColorSpace;
          tex = t;
        } else {
          tex = this.getMarkerTex(p.kind === 'archive' || p.kind === 'log' ? 'archive' : p.kind === 'quest' ? 'quest' : 'cache');
        }
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
        const mesh = new THREE.Mesh(UNIT_GEO, mat);
        mesh.frustumCulled = false;
        const gmat = new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, color: 0xffc46a, toneMapped: false });
        const glow = new THREE.Mesh(UNIT_GEO, gmat);
        glow.frustumCulled = false;
        this.pickupGroup.add(glow, mesh);
        entry = { mesh, w: 38, h: 38, ax: 0.5, ay: 0.5, flip: false, glow };
        this.pickups.set(p.id, entry);
      }
      const bob = Math.sin(scene.time * 2.8 + p.x * 0.02) * 4;
      const size = p.highlight ? 46 : 36;
      entry.mesh.scale.set(size, size, 1);
      entry.mesh.position.set(p.x, -(p.y - 26 + bob), 0);
      entry.mesh.renderOrder = 2100;
      entry.glow.scale.set(size * 2.6, size * 2.6, 1);
      entry.glow.position.set(p.x, -(p.y - 26 + bob), 0);
      entry.glow.renderOrder = 2099;
      (entry.glow.material as THREE.MeshBasicMaterial).opacity = p.highlight ? 0.7 : 0.42;
    }
    for (const [id, p] of this.pickups) {
      if (seen.has(id)) continue;
      this.pickupGroup.remove(p.mesh);
      p.mesh.material.dispose();
      this.pickupGroup.remove(p.glow);
      (p.glow.material as THREE.Material).dispose();
      this.pickups.delete(id);
    }
  }

  private syncDecals(scene: RenderScene): void {
    const seen = new Set<string>();
    for (const d of scene.decals) {
      seen.add(d.id);
      let mesh = this.decals.get(d.id);
      if (!mesh) {
        const mat = new THREE.MeshBasicMaterial({
          map: this.softTex,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          color: d.kind === 'blood' ? 0x4a0b08 : d.kind === 'scorch' ? 0x100d0a : 0x2f4a52,
          opacity: 0.72,
        });
        mesh = new THREE.Mesh(UNIT_GEO, mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        this.decalGroup.add(mesh);
        this.decals.set(d.id, mesh);
      }
      mesh.scale.set(d.r * 2.2, d.r * 1.5, 1);
      mesh.position.set(d.x, -d.y, 0);
      (mesh.material as THREE.MeshBasicMaterial).opacity = d.alpha ?? 0.7;
    }
    for (const [id, m] of this.decals) {
      if (seen.has(id)) continue;
      this.decalGroup.remove(m);
      (m.material as THREE.Material).dispose();
      this.decals.delete(id);
    }
  }

  private syncLights(scene: RenderScene): void {
    const entries: Array<{ x: number; y: number; radius: number; color: [number, number, number]; intensity: number; flicker: number; dynamic?: boolean }> = [];
    if (!scene.env.powerOut) {
      for (const l of scene.map.lights) {
        entries.push({
          x: l.x, y: l.y, radius: l.radius ?? 260,
          color: hexToRgb(l.color ?? '#ffb35c'), intensity: l.intensity ?? 0.85, flicker: l.flicker ?? 0.08,
        });
      }
    }
    for (const l of scene.lights) {
      entries.push({ x: l.x, y: l.y, radius: l.radius, color: hexToRgb(l.color ?? '#ffb35c'), intensity: l.intensity ?? 1, flicker: l.flicker ?? 0.05, dynamic: true });
    }
    // Static lamp bloom only belongs to the night; in daylight it would wash out actors
    // and props under the additive glow quads. Dynamic lights (flare/decoy) stay visible.
    const nightGlow = Math.max(0, Math.min(1, (scene.env.darkness - 0.06) / 0.5));
    // shader: nearest 14 lights to player
    const near = entries
      .map((e) => ({ e, d: Math.hypot(e.x - scene.player.x, e.y - scene.player.y) }))
      .filter((x) => x.d < 1500)
      .sort((a, b) => a.d - b.d)
      .slice(0, 14);
    this.darkUniforms.uLightCount.value = near.length;
    for (let i = 0; i < 14; i += 1) {
      const u = this.darkUniforms.uLights.value[i] as THREE.Vector4;
      if (i < near.length) {
        const e = near[i].e;
        u.set(e.x, e.y, e.radius * 1.15, Math.min(1, e.intensity));
      } else {
        u.set(0, 0, 1, 0);
      }
    }
    // Additive glow meshes (only near camera).
    const visible = entries.filter((e) => Math.abs(e.x - scene.player.x) < 1300 && Math.abs(e.y - scene.player.y) < 900).slice(0, 24);
    while (this.lightMeshes.length < visible.length) {
      const mat = new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const m = new THREE.Mesh(UNIT_GEO, mat);
      m.frustumCulled = false;
      m.renderOrder = 9200;
      this.lightGroup.add(m);
      this.lightMeshes.push(m);
    }
    for (let i = 0; i < this.lightMeshes.length; i += 1) {
      const m = this.lightMeshes[i];
      if (i >= visible.length) {
        m.visible = false;
        continue;
      }
      const l = visible[i];
      const glowMul = l.dynamic ? Math.max(nightGlow, 0.55) : nightGlow;
      if (glowMul <= 0.02) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const fl = 1 - l.flicker * (0.5 + 0.5 * Math.sin(scene.time * 13 + l.x * 0.05) * Math.sin(scene.time * 7.1 + l.y * 0.03));
      const r = l.radius * (l.dynamic ? 1.8 : 1.45);
      m.scale.set(r, r, 1);
      m.position.set(l.x, -l.y, 0);
      m.renderOrder = 9200 + Math.round(l.y);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setRGB(l.color[0], l.color[1], l.color[2]);
      mat.opacity = Math.min(0.46, (l.dynamic ? 0.36 : 0.34) * Math.max(0.35, l.intensity) * fl * glowMul);
    }
  }

  private syncEffects(scene: RenderScene): void {
    while (this.effects.length < scene.effects.length) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
      const m = new THREE.Mesh(UNIT_GEO, mat);
      m.frustumCulled = false;
      m.renderOrder = 9400;
      this.fxGroup.add(m);
      this.effects.push(m);
    }
    for (let i = 0; i < this.effects.length; i += 1) {
      const m = this.effects[i];
      const fx = scene.effects[i];
      if (!fx) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const t = Math.max(0, Math.min(1, fx.age / Math.max(0.001, fx.ttl)));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map = this.softTex;
      mat.blending = THREE.AdditiveBlending;
      mat.needsUpdate = true;
      if (fx.kind === 'tracer' && fx.x2 !== undefined && fx.y2 !== undefined) {
        mat.map = this.tracerTex;
        mat.color.set(fx.color ?? '#ffe4a8');
        mat.opacity = 1 - t;
        const dx = fx.x2 - fx.x;
        const dy = fx.y2 - fx.y;
        const len = Math.hypot(dx, dy);
        m.scale.set(7, len, 1);
        m.position.set((fx.x + fx.x2) / 2, -((fx.y + fx.y2) / 2), 0);
        m.rotation.z = -Math.atan2(-dy, dx) + Math.PI / 2;
        m.renderOrder = 9400 + Math.round(fx.y);
      } else if (fx.kind === 'muzzle') {
        const r = (fx.radius ?? 44) * (1 + t * 0.7);
        m.scale.set(r * 2, r * 2, 1);
        m.position.set(fx.x, -fx.y, 0);
        mat.map = this.glowTex;
        mat.color.set(fx.color ?? '#ffd27a');
        mat.opacity = (1 - t) * 0.95;
      } else if (fx.kind === 'blood') {
        const r = (fx.radius ?? 18) * (0.6 + t);
        m.scale.set(r * 2, r * 2, 1);
        m.position.set(fx.x, -fx.y, 0);
        mat.map = this.softTex;
        mat.blending = THREE.NormalBlending;
        mat.color.set(fx.color ?? '#8a1512');
        mat.opacity = (1 - t) * 0.9;
      } else if (fx.kind === 'explosion') {
        const r = (fx.radius ?? 140) * (0.35 + t * 1.1);
        m.scale.set(r * 2, r * 2, 1);
        m.position.set(fx.x, -fx.y, 0);
        mat.map = this.glowTex;
        mat.color.set(fx.color ?? '#ffb15a');
        mat.opacity = (1 - t) * 0.95;
      } else if (fx.kind === 'dust') {
        const r = (fx.radius ?? 14) * (0.55 + t * 1.25);
        m.scale.set(r * 2, r * 1.5, 1);
        m.position.set(fx.x, -(fx.y - t * 7), 0);
        mat.map = this.softTex;
        mat.blending = THREE.NormalBlending;
        mat.color.set(fx.color ?? '#b9ac92');
        mat.opacity = (1 - t) * 0.42;
      } else if (fx.kind === 'shell') {
        const r = fx.radius ?? 4;
        m.scale.set(r * 2, r * 2, 1);
        m.position.set(fx.x + t * 18, -(fx.y - t * 10 + t * t * 16), 0);
        mat.map = this.softTex;
        mat.blending = THREE.NormalBlending;
        mat.color.set(fx.color ?? '#e6b45a');
        mat.opacity = (1 - t) * 0.85;
      } else if (fx.kind === 'ring' || fx.kind === 'shock') {
        const r = (fx.radius ?? 80) * (0.3 + t);
        m.scale.set(r * 2, r * 2, 1);
        m.position.set(fx.x, -fx.y, 0);
        mat.map = this.ringTex;
        mat.color.set(fx.color ?? (fx.kind === 'shock' ? '#9fe8ff' : '#ffd27a'));
        mat.opacity = (1 - t) * 0.9;
      } else {
        // spark / smoke generic soft dot
        const r = (fx.radius ?? 22) * (0.6 + t * 0.8);
        m.scale.set(r * 2, r * 2, 1);
        m.position.set(fx.x, -(fx.y - t * 14), 0);
        mat.map = this.softTex;
        mat.color.set(fx.color ?? (fx.kind === 'smoke' ? '#8b918c' : '#ffe1a0'));
        mat.opacity = (1 - t) * (fx.kind === 'smoke' ? 0.5 : 0.85);
        mat.blending = fx.kind === 'smoke' ? THREE.NormalBlending : THREE.AdditiveBlending;
      }
      m.renderOrder = 9400 + Math.round(fx.y);
    }
  }

  private clampCamera(): void {
    if (!this.map) return;
    const aspect = this.viewW / this.viewH;
    const halfW = (this.viewHeight * aspect) / 2;
    const halfH = this.viewHeight / 2;
    const m = 60;
    this.cameraX = this.map.width <= halfW * 2 + m ? this.map.width / 2 : Math.max(halfW - m, Math.min(this.map.width - halfW + m, this.cameraX));
    this.cameraY = this.map.height <= halfH * 2 + m ? this.map.height / 2 : Math.max(halfH - m, Math.min(this.map.height - halfH + m, this.cameraY));
  }

  /** Render one frame from the engine's scene snapshot. */
  render(scene: RenderScene): void {
    if (this.disposed) return;
    if (scene.map.id !== this.lastMapId) this.setMap(scene.map);
    const dt = Math.max(0, Math.min(0.05, scene.dt));
    this.targetHeight = scene.env.zoom ?? BASE_VIEW_HEIGHT;
    // Smooth zoom so day→night and boss framing don't pop.
    this.viewHeight += (this.targetHeight - this.viewHeight) * (1 - Math.exp(-dt * 3.4));
    this.applyCamera();

    // Camera follow + look-ahead (or explicit boss framing target).
    const lead = 46;
    const tx = scene.env.camX ?? (scene.player.x + Math.cos(scene.player.aim) * lead);
    const ty = scene.env.camY ?? (scene.player.y + Math.sin(scene.player.aim) * lead);
    const k = 1 - Math.exp(-dt * 7.5);
    this.cameraX += (tx - this.cameraX) * k;
    this.cameraY += (ty - this.cameraY) * k;
    this.clampCamera();
    let sx = 0;
    let sy = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const f = this.shakeDur > 0 ? this.shakeT / this.shakeDur : 0;
      const amp = this.shakeAmp * f * f;
      sx = (Math.random() * 2 - 1) * amp;
      sy = (Math.random() * 2 - 1) * amp;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }
    const kickX = scene.env.camKickX ?? 0;
    const kickY = scene.env.camKickY ?? 0;
    this.camera.position.set(this.cameraX + sx + kickX, -this.cameraY + sy + kickY, 60);
    this.camera.lookAt(this.cameraX + sx + kickX, -this.cameraY + sy + kickY, 0);
    // Standard camera up (+y) with world y negated; lookAt at negative y; camera should not roll.
    this.camera.up.set(0, 1, 0);

    // Darkness overlay uniforms.
    const aspect = this.viewW / this.viewH;
    const halfW = (this.viewHeight * aspect) / 2 + VIEW_MARGIN;
    const halfH = this.viewHeight / 2 + VIEW_MARGIN;
    this.darkUniforms.uCam.value.set(this.cameraX + kickX, this.cameraY - kickY);
    this.darkUniforms.uHalf.value.set(halfW, halfH);
    this.darkUniforms.uPlayer.value.set(scene.player.x, scene.player.y);
    this.darkUniforms.uAim.value.set(Math.cos(scene.player.aim), Math.sin(scene.player.aim));
    this.darkUniforms.uNight.value = scene.env.darkness;
    this.darkUniforms.uVisible.value = scene.env.visibility;
    this.darkUniforms.uFlashOn.value = scene.env.flashlightOn ? 1 : 0;
    this.darkUniforms.uFlashRange.value = scene.env.flashlightRange ?? 580;
    this.darkUniforms.uFlashDir.value.set(Math.cos(scene.player.aim), Math.sin(scene.player.aim));
    this.overlayMesh.position.set(this.cameraX + kickX, -(this.cameraY - kickY), 40);
    this.overlayMesh.scale.set(halfW * 2, halfH * 2, 1);
    this.overlayMesh.visible = scene.env.darkness > 0.015;

    const hidden = new Set(scene.hiddenProps ?? []);
    for (const pm of this.mapPropMeshes) pm.mesh.visible = !hidden.has(pm.index);
    this.syncDecals(scene);
    this.syncActors(scene);
    this.syncPickups(scene);
    this.syncMarkers(scene);
    this.syncLights(scene);
    this.syncEffects(scene);

    // DOM weather / vignette.
    const rain = Math.max(0, Math.min(1, scene.env.rain));
    this.weatherDiv.dataset.phase = scene.env.phase;
    this.weatherDiv.style.setProperty('--rain', rain.toFixed(2));
    this.weatherDiv.style.setProperty('--storm', scene.env.storm.toFixed(2));
    this.weatherDiv.classList.toggle('is-interior', !!scene.env.interior);
    this.vignetteDiv.style.setProperty('--hurt', Math.max(0, Math.min(1, scene.env.hurt ?? 0)).toFixed(2));
    this.vignetteDiv.style.setProperty('--danger', Math.max(0, Math.min(1, scene.env.danger ?? 0)).toFixed(2));
    const fl = Math.max(0, Math.min(1, scene.env.flash ?? 0));
    this.flashDiv.style.opacity = fl.toFixed(2);
    this.renderer.render(this.scene, this.camera);
  }

  /** Convert client pixel position to world coordinates (for mouse aiming). */
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    const aspect = rect.width / Math.max(1, rect.height);
    return { x: this.cameraX + nx * this.viewHeight * aspect, y: this.cameraY + ny * this.viewHeight };
  }

  /** Pixels per world unit + current view height (for sprite hit tests). */
  getViewMetrics(): { scale: number; viewHeight: number; viewWidth: number } {
    const rect = this.canvas.getBoundingClientRect();
    const aspect = rect.width / Math.max(1, rect.height);
    return { scale: rect.height / Math.max(1, this.viewHeight), viewHeight: this.viewHeight, viewWidth: this.viewHeight * aspect };
  }

  /** Screen position for HUD markers / debug. */
  worldToScreen(x: number, y: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const aspect = rect.width / Math.max(1, rect.height);
    const nx = (x - this.cameraX) / (this.viewHeight * aspect) + 0.5;
    const ny = (y - this.cameraY) / this.viewHeight + 0.5;
    return { x: rect.left + nx * rect.width, y: rect.top + ny * rect.height };
  }

  shake(amount: number, duration: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
    this.shakeT = Math.max(this.shakeT, duration);
    this.shakeDur = Math.max(this.shakeDur, duration);
  }
  flashScreen(color: string, strength: number, duration: number): void {
    this.flashDiv.style.background = color;
    this.flashDiv.style.opacity = String(strength);
    this.flashValue = strength;
    window.setTimeout(() => {
      if (this.flashValue === strength) {
        this.flashDiv.style.opacity = '0';
        this.flashValue = 0;
      }
    }, duration * 1000);
  }
  /** Freeze frame (used when paused) — just stop rendering; no-op, retained for API symmetry. */
  dispose(): void {
    this.disposed = true;
    window.removeEventListener('resize', this.onResize);
    this.resizeObs?.disconnect();
    if (this.mapGroup) this.disposeGroup(this.mapGroup);
    this.disposeGroup(this.actorGroup);
    this.disposeGroup(this.fxGroup);
    this.disposeGroup(this.pickupGroup);
    this.disposeGroup(this.markerGroup);
    this.disposeGroup(this.decalGroup);
    this.disposeGroup(this.lightGroup);
    this.overlayMesh.material.dispose();
    this.underlayMesh.material.dispose();
    this.renderer.dispose();
    this.canvas.remove();
    this.stageEl.remove();
  }
}
