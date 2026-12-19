/**
 * Three.js 2.5D renderer: orthographic camera, layered paper-cut sprites,
 * y-sorted props/actors, dynamic lights/glows, hide-zone overlays, rain,
 * lightning/damage flash and camera shake.
 */
import * as THREE from 'three';
import type { CharacterId, DinoSpecies, GroundTheme } from './types';
import type { MapDef, PropPlacement } from './world-types';
import { createWorldArt, type ActorArt, type SpriteArt, type WorldArt } from '../art/world';
import * as worldArtModule from '../art/world';
import './game.css';

export const VIEW_HEIGHT = 600;
const DEPTH_MIN = 100;
const DEPTH_MAX = 1850;
const HIDE_LAYER = 2200;
const MARKER_LAYER = 2600;
const FOREGROUND_LAYER = 3000;
const WEATHER_LAYER = 4000;
const FLASH_LAYER = 5000;
const GROUND_TILE_WORLD = 520;

export const FALLBACK_ACTOR_HEIGHTS = {
  grant: 124,
  sattler: 122,
  malcolm: 126,
  muldoon: 130,
  trex: 392,
  raptor: 152,
  dilophosaurus: 158,
  gallimimus: 142,
  brachiosaurus: 360,
  triceratops: 188,
  tim: 82,
  lex: 86,
  guard: 118,
} as const;

export const FALLBACK_PROP_HEIGHTS: Record<string, number> = {
  tree_large: 320,
  palm: 290,
  fern: 92,
  bush: 78,
  rock_large: 118,
  rock_small: 62,
  log: 82,
  grass_tuft: 46,
  fence_post: 112,
  fence_segment: 96,
  fence_broken: 96,
  main_gate: 250,
  paddock_sign: 122,
  lamp_post: 260,
  crate: 74,
  barrel: 84,
  jeep_wreck: 162,
  maintenance_shed: 300,
  breaker_box: 104,
  lure_station: 190,
  dock_boat: 285,
  dock_plank: 54,
  searchlight: 210,
  generator: 120,
  wall_panel: 150,
  door_wood: 140,
  reception_desk: 108,
  table_round: 88,
  chair: 64,
  plant_indoor: 126,
  sofa: 92,
  counter_steel: 96,
  kitchen_island: 104,
  stove: 110,
  fridge: 160,
  pantry_door: 142,
  shelf: 140,
  console: 112,
  server_rack: 160,
  locker: 146,
  medical_cot: 92,
  medical_cabinet: 128,
  breaker_panel: 120,
  terminal: 112,
  floor_lamp: 140,
  rug: 26,
  trap: 44,
  decoy: 54,
  archive_pickup: 48,
  checkpoint_beacon: 70,
};

const PROP_SOURCE_MAP: Record<string, keyof WorldArt['props'] | string> = {};

export interface LoadedSprite {
  texture: THREE.Texture;
  w: number;
  h: number;
  ax: number;
  ay: number;
  canvas: HTMLCanvasElement;
}

export interface LoadedActor {
  idle: LoadedSprite;
  move?: LoadedSprite;
  attack?: LoadedSprite;
  hurt?: LoadedSprite;
}

export interface LoadedArt {
  characters: Record<CharacterId, LoadedActor>;
  dinos: Record<DinoSpecies, LoadedActor>;
  npcs: Record<'tim' | 'lex' | 'guard', LoadedSprite>;
  props: Record<string, LoadedSprite>;
  ground: Record<GroundTheme, LoadedSprite>;
  fx: Record<'shadow' | 'glow' | 'grassPatch' | 'shadowPatch', LoadedSprite>;
  propHeights: Record<string, number>;
  actorHeights: Record<string, number>;
}

function rasterizeSprite(art: SpriteArt): Promise<LoadedSprite> {
  return new Promise((resolve, reject) => {
    const finish = (canvas: HTMLCanvasElement) => {
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      resolve({ texture, w: art.w, h: art.h, ax: art.ax, ay: art.ay, canvas });
    };
    if (art.src instanceof HTMLCanvasElement) {
      finish(art.src);
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(art.w));
        canvas.height = Math.max(1, Math.round(art.h));
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        finish(canvas);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Failed to rasterize SVG sprite'));
    const source = art.src.trim();
    img.src = source.startsWith('data:') ? source : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  });
}

async function rasterizeActor(actor: ActorArt): Promise<LoadedActor> {
  const [idle, move, attack, hurt] = await Promise.all([
    rasterizeSprite(actor.idle),
    actor.move ? rasterizeSprite(actor.move) : Promise.resolve(undefined),
    actor.attack ? rasterizeSprite(actor.attack) : Promise.resolve(undefined),
    actor.hurt ? rasterizeSprite(actor.hurt) : Promise.resolve(undefined),
  ]);
  return { idle, move, attack, hurt };
}

export async function loadWorldArt(): Promise<LoadedArt> {
  const world = createWorldArt();
  const mod = worldArtModule as unknown as {
    ACTOR_DISPLAY_HEIGHTS?: Record<string, number>;
    PROP_DISPLAY_HEIGHTS?: Record<string, number>;
  };
  const nested = mod.ACTOR_DISPLAY_HEIGHTS as unknown as
    | { characters?: Record<string, number>; dinos?: Record<string, number>; npcs?: Record<string, number> }
    | Record<string, number>
    | undefined;
  const flatActor: Record<string, number> = {};
  if (nested) {
    if (typeof (nested as { characters?: unknown }).characters === 'object') {
      Object.assign(flatActor, (nested as { characters?: Record<string, number> }).characters ?? {});
      Object.assign(flatActor, (nested as { dinos?: Record<string, number> }).dinos ?? {});
      Object.assign(flatActor, (nested as { npcs?: Record<string, number> }).npcs ?? {});
    } else {
      Object.assign(flatActor, nested as Record<string, number>);
    }
  }
  const actorHeights = { ...FALLBACK_ACTOR_HEIGHTS, ...flatActor } as Record<string, number>;
  const propHeights = { ...FALLBACK_PROP_HEIGHTS, ...(mod.PROP_DISPLAY_HEIGHTS ?? {}) } as Record<string, number>;

  const [characters, dinos, npcs, props, ground, fx] = await Promise.all([
    Promise.all(
      (Object.keys(world.characters) as CharacterId[]).map(async (id) => [id, await rasterizeActor(world.characters[id])] as const),
    ).then((entries) => Object.fromEntries(entries) as Record<CharacterId, LoadedActor>),
    Promise.all(
      (Object.keys(world.dinos) as DinoSpecies[]).map(async (id) => [id, await rasterizeActor(world.dinos[id])] as const),
    ).then((entries) => Object.fromEntries(entries) as Record<DinoSpecies, LoadedActor>),
    Promise.all(
      (Object.keys(world.npcs) as Array<'tim' | 'lex' | 'guard'>).map(
        async (id) => [id, await rasterizeSprite(world.npcs[id])] as const,
      ),
    ).then((entries) => Object.fromEntries(entries) as Record<'tim' | 'lex' | 'guard', LoadedSprite>),
    Promise.all(
      Object.keys(world.props).map(async (key) => [key, await rasterizeSprite(world.props[key])] as const),
    ).then((entries) => Object.fromEntries(entries) as Record<string, LoadedSprite>),
    Promise.all(
      (Object.keys(world.ground) as GroundTheme[]).map(
        async (id) => [id, await rasterizeSprite(world.ground[id])] as const,
      ),
    ).then((entries) => Object.fromEntries(entries) as Record<GroundTheme, LoadedSprite>),
    Promise.all(
      (['shadow', 'glow', 'grassPatch', 'shadowPatch'] as const).map(
        async (id) => [id, await rasterizeSprite(world.fx[id])] as const,
      ),
    ).then((entries) => Object.fromEntries(entries) as LoadedArt['fx']),
  ]);

  return { characters, dinos, npcs, props, ground, fx, propHeights, actorHeights };
}

/* ------------------------------------------------------------------ */
/* Sprite view helper                                                  */
/* ------------------------------------------------------------------ */

export interface SpriteViewOptions {
  height?: number;
  width?: number;
  flip?: boolean;
  alpha?: number;
  color?: number;
  blending?: THREE.Blending;
  renderOrder?: number;
  z?: number;
  /** Override anchor from art. */
  ax?: number;
  ay?: number;
}

export class SpriteView {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  sprite: LoadedSprite;
  targetHeight: number;
  width: number;
  height: number;
  ax: number;
  ay: number;
  flip: boolean;
  alpha: number;
  baseColor: number;
  private posX = 0;
  private posY = 0;
  private z: number;
  private scaleMulX = 1;
  private scaleMulY = 1;

  constructor(sprite: LoadedSprite, opts: SpriteViewOptions = {}) {
    this.sprite = sprite;
    this.ax = opts.ax ?? sprite.ax;
    this.ay = opts.ay ?? sprite.ay;
    this.targetHeight = opts.height ?? 100;
    this.flip = opts.flip ?? false;
    this.alpha = opts.alpha ?? 1;
    this.baseColor = opts.color ?? 0xffffff;
    this.z = opts.z ?? 6;
    const aspect = sprite.h > 0 ? sprite.w / sprite.h : 1;
    this.height = this.targetHeight;
    this.width = opts.width ?? this.height * aspect;
    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({
      map: sprite.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: opts.blending ?? THREE.NormalBlending,
      opacity: this.alpha,
      color: this.baseColor,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = opts.renderOrder ?? 200;
    this.mesh.position.z = this.z;
    this.applyScale();
  }

  private applyScale(): void {
    const sx = this.width * this.scaleMulX * (this.flip ? -1 : 1);
    const sy = this.height * this.scaleMulY;
    this.mesh.scale.set(sx, sy, 1);
  }

  setPosition(x: number, y: number, z?: number): void {
    this.posX = x;
    this.posY = y;
    if (z !== undefined) this.z = z;
    const offsetX = (this.flip ? -(this.ax - 0.5) : this.ax - 0.5) * this.width;
    const centerX = x - offsetX;
    const centerY = y + (this.ay - 0.5) * this.height;
    this.mesh.position.set(centerX, centerY, this.z);
  }

  get positionX(): number {
    return this.posX;
  }

  get positionY(): number {
    return this.posY;
  }

  setFlip(flip: boolean): void {
    if (this.flip === flip) return;
    this.flip = flip;
    this.applyScale();
    this.setPosition(this.posX, this.posY);
  }

  setAlpha(alpha: number): void {
    this.alpha = Math.max(0, Math.min(1, alpha));
    this.mesh.material.opacity = this.alpha;
  }

  setColor(color: number): void {
    this.baseColor = color;
    this.mesh.material.color.setHex(color);
  }

  setRenderOrder(order: number): void {
    this.mesh.renderOrder = order;
  }

  setScaleMul(sx: number, sy: number): void {
    this.scaleMulX = sx;
    this.scaleMulY = sy;
    this.applyScale();
  }

  setSize(height: number, width?: number): void {
    this.targetHeight = height;
    this.height = height;
    const aspect = this.sprite.h > 0 ? this.sprite.w / this.sprite.h : 1;
    this.width = width ?? height * aspect;
    this.applyScale();
    this.setPosition(this.posX, this.posY);
  }

  setFrame(sprite: LoadedSprite, keepSize = true): void {
    this.sprite = sprite;
    this.mesh.material.map = sprite.texture;
    this.mesh.material.needsUpdate = true;
    if (!keepSize) {
      this.setSize(this.targetHeight);
    } else {
      this.setPosition(this.posX, this.posY);
    }
  }

  setDepthTest(enabled: boolean): void {
    this.mesh.material.depthTest = enabled;
    this.mesh.material.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* Glyph sprites for world markers / enemy awareness                   */
/* ------------------------------------------------------------------ */

export type GlyphKind = 'alert' | 'question' | 'archive' | 'node' | 'objective' | 'checkpoint' | 'interact' | 'trap' | 'medkit';

const glyphCache = new Map<GlyphKind, THREE.Texture>();

function drawGlyph(ctx: CanvasRenderingContext2D, kind: GlyphKind): void {
  const S = 96;
  ctx.clearRect(0, 0, S, S);
  const ink = '#08130f';
  const amber = '#f2b33d';
  const gold = '#ffd166';
  const red = '#e24a32';
  const cream = '#f4e9cf';
  const circle = (fill: string, stroke: string, r = 34) => {
    ctx.beginPath();
    ctx.arc(48, 48, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (kind === 'alert') {
    circle(red, cream);
    ctx.fillStyle = cream;
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText('!', 48, 52);
  } else if (kind === 'question') {
    circle(amber, ink);
    ctx.fillStyle = ink;
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText('?', 48, 52);
  } else if (kind === 'archive') {
    ctx.save();
    ctx.translate(48, 48);
    ctx.rotate(-0.18);
    ctx.fillStyle = amber;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-30, -22, 60, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(-13, 0, 8, 0, Math.PI * 2);
    ctx.arc(13, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = amber;
    ctx.beginPath();
    ctx.arc(-13, 0, 3, 0, Math.PI * 2);
    ctx.arc(13, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#f2b33d';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText('ARCHIVE', 48, 86);
  } else if (kind === 'node') {
    ctx.save();
    ctx.translate(48, 48);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = gold;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-26, -26, 52, 52, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(48, 48, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'objective') {
    ctx.strokeStyle = gold;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(48, 48, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,209,102,0.35)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(48, 48, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(48, 30);
    ctx.lineTo(62, 48);
    ctx.lineTo(48, 66);
    ctx.lineTo(34, 48);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'checkpoint') {
    circle('#102b29', amber, 30);
    ctx.fillStyle = amber;
    ctx.beginPath();
    ctx.moveTo(48, 28);
    ctx.lineTo(62, 48);
    ctx.lineTo(48, 68);
    ctx.lineTo(34, 48);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'interact') {
    circle(cream, ink);
    ctx.fillStyle = ink;
    ctx.font = 'bold 48px "PingFang SC", sans-serif';
    ctx.fillText('E', 48, 52);
  } else if (kind === 'trap') {
    circle('#1c3f3e', amber, 28);
    ctx.strokeStyle = amber;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(48, 48, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(48, 30);
    ctx.lineTo(48, 66);
    ctx.moveTo(30, 48);
    ctx.lineTo(66, 48);
    ctx.stroke();
  } else if (kind === 'medkit') {
    circle('#102b29', cream, 30);
    ctx.fillStyle = amber;
    ctx.fillRect(40, 30, 16, 36);
    ctx.fillRect(30, 40, 36, 16);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(40, 30, 16, 36);
    ctx.strokeRect(30, 40, 36, 16);
  }
}

export function makeGlyphTexture(kind: GlyphKind): THREE.Texture {
  const existing = glyphCache.get(kind);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  drawGlyph(ctx, kind);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  glyphCache.set(kind, texture);
  return texture;
}

export function makeGlyphSprite(kind: GlyphKind, worldSize = 38): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: makeGlyphTexture(kind),
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(worldSize, worldSize, 1);
  sprite.renderOrder = MARKER_LAYER + 20;
  return sprite;
}

/* ------------------------------------------------------------------ */
/* Game renderer                                                       */
/* ------------------------------------------------------------------ */

interface FlickerLight {
  sprite: THREE.Sprite;
  baseOpacity: number;
  phase: number;
  speed: number;
  amp: number;
  ground?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

interface RainState {
  positions: Float32Array;
  count: number;
  line: THREE.LineSegments;
}

export class GameRenderer {
  readonly container: HTMLElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly art: LoadedArt;
  readonly canvas: HTMLCanvasElement;

  map: MapDef | null = null;
  theme: GroundTheme = 'jungle';
  private mapGroup: THREE.Group | null = null;
  private atmosphere: HTMLDivElement;
  private flashMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private flashState = { color: new THREE.Color(0xffffff), opacity: 0, timer: 0, duration: 0.2, peak: 0 };
  private rain: RainState | null = null;
  private rainIntensity = 0;
  private rainTarget = 0;
  private flickerLights: FlickerLight[] = [];
  private hideOverlays: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];

  private viewHeight = VIEW_HEIGHT;
  private targetViewHeight = VIEW_HEIGHT;
  private viewW = 900;
  private viewH = VIEW_HEIGHT;
  private camX = 0;
  private camY = 0;
  private targetX = 0;
  private targetY = 0;
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeAmp = 0;

  private resizeObserver: ResizeObserver | null = null;
  private rafFrames = 0;
  private frameAccum = 0;
  private pixelRatio: number;
  private disposed = false;
  private time = 0;

  constructor(container: HTMLElement, art: LoadedArt) {
    this.container = container;
    this.art = art;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x050c0a, 1);
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'game-canvas';
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.isTouch() ? 1.75 : 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    container.appendChild(this.canvas);

    this.atmosphere = document.createElement('div');
    this.atmosphere.className = 'game-atmosphere';
    container.appendChild(this.atmosphere);

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-500, 500, 300, -300, 0.1, 220);
    this.camera.position.set(0, 0, 60);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(this.camera);

    // Lightning / damage flash overlay (rendered in world over everything).
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.flashMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat);
    this.flashMesh.renderOrder = FLASH_LAYER;
    this.flashMesh.frustumCulled = false;
    this.scene.add(this.flashMesh);

    this.setupRain();
    this.resize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(container);
    }
  }

  private isTouch(): boolean {
    return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }

  private onResize = (): void => {
    this.resize();
  };

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth || 1280);
    const height = Math.max(200, this.container.clientHeight || window.innerHeight || 720);
    this.renderer.setSize(width, height, false);
    this.viewW = width;
    this.viewH = height;
    this.applyCamera();
  }

  private applyCamera(): void {
    const aspect = this.viewW / this.viewH;
    const h = this.targetViewHeight;
    const w = h * aspect;
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.updateProjectionMatrix();
  }

  private setupRain(): void {
    const count = 220;
    const positions = new Float32Array(count * 6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({
      color: 0xb7d7df,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const line = new THREE.LineSegments(geometry, material);
    line.renderOrder = WEATHER_LAYER;
    line.frustumCulled = false;
    this.scene.add(line);
    this.rain = { positions, count, line };
    this.resetRain();
  }

  private resetRain(): void {
    if (!this.rain) return;
    const { positions, count } = this.rain;
    for (let i = 0; i < count; i += 1) {
      this.seedDrop(positions, i, true);
    }
    (this.rain.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private seedDrop(positions: Float32Array, i: number, randomY: boolean): void {
    const halfW = this.viewW * 0.62;
    const halfH = this.viewH * 0.62;
    const x = this.camX + (Math.random() * 2 - 1) * halfW * 1.1;
    const y = randomY ? this.camY + (Math.random() * 2 - 1) * halfH * 1.1 : this.camY + halfH + 30;
    const len = 16 + Math.random() * 26;
    const speed = 640 + Math.random() * 540;
    const idx = i * 6;
    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = 30;
    positions[idx + 3] = x - len * 0.34;
    positions[idx + 4] = y - len;
    positions[idx + 5] = 30;
    // Stash speed in an auxiliary property list on first use.
    if (!this.rainSpeeds) this.rainSpeeds = new Float32Array(this.rain?.count ?? 220);
    this.rainSpeeds[i] = speed;
  }

  private rainSpeeds: Float32Array | null = null;

  private updateRain(dt: number): void {
    if (!this.rain) return;
    this.rainIntensity += (this.rainTarget - this.rainIntensity) * Math.min(1, dt * 2.2);
    const material = this.rain.line.material as THREE.LineBasicMaterial;
    material.opacity = this.rainIntensity * 0.5;
    const visible = this.rainIntensity > 0.015;
    this.rain.line.visible = visible;
    if (!visible) return;
    if (!this.rainSpeeds) this.rainSpeeds = new Float32Array(this.rain.count);
    const { positions, count } = this.rain;
    const halfW = this.viewW * 0.68;
    const halfH = this.viewH * 0.68;
    const wind = 150;
    for (let i = 0; i < count; i += 1) {
      const idx = i * 6;
      const speed = this.rainSpeeds[i] || 800;
      let x1 = positions[idx] - wind * dt;
      let y1 = positions[idx + 1] - speed * dt;
      const len = 16 + ((i * 37) % 24);
      // Wrap when below/outside camera view.
      if (y1 < this.camY - halfH || x1 < this.camX - halfW) {
        x1 = this.camX + (Math.random() * 2 - 1) * halfW + halfW * 0.35;
        y1 = this.camY + halfH + Math.random() * 60;
      }
      positions[idx] = x1;
      positions[idx + 1] = y1;
      positions[idx + 3] = x1 - len * 0.34;
      positions[idx + 4] = y1 - len;
    }
    (this.rain.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  setRain(intensity: number): void {
    this.rainTarget = Math.max(0, Math.min(1, intensity));
  }

  buildMap(map: MapDef): void {
    this.map = map;
    this.theme = map.theme;
    this.atmosphere.dataset.theme = map.theme;
    this.setRain(map.rain ?? (map.interior ? 0 : 0.7));
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.disposeGroup(this.mapGroup);
    }
    const group = new THREE.Group();
    this.mapGroup = group;
    this.scene.add(group);
    this.flickerLights = [];
    this.hideOverlays = [];

    // Ground plane with repeating theme texture.
    const groundArt = this.art.ground[map.theme];
    const groundTex = groundArt.texture.clone();
    groundTex.wrapS = THREE.RepeatWrapping;
    groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(Math.max(1, map.width / GROUND_TILE_WORLD), Math.max(1, map.height / GROUND_TILE_WORLD));
    groundTex.needsUpdate = true;
    const groundMat = new THREE.MeshBasicMaterial({
      map: groundTex,
      transparent: false,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      color: map.theme === 'visitor' ? 0xe6dcc8 : map.theme === 'perimeter' ? 0xcdd6d2 : 0xd2d9c8,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), groundMat);
    ground.position.set(map.width / 2, map.height / 2, 0);
    ground.renderOrder = 0;
    group.add(ground);

    // Props.
    for (const placement of map.props) {
      const loaded = this.art.props[placement.key];
      if (!loaded) continue;
      const height = placement.height ?? this.art.propHeights[placement.key] ?? FALLBACK_PROP_HEIGHTS[placement.key] ?? 100;
      const width = placement.width;
      // Large canopies are painted behind actors so they never hide the player
      // or path. This keeps the top-down read clear while preserving depth for
      // fences, rocks, furniture and smaller props.
      const autoBackdrop = placement.layer === undefined && (placement.key === 'tree_large' || placement.key === 'palm');
      const isBackdrop = placement.layer === 'backdrop' || autoBackdrop;
      const view = new SpriteView(loaded, {
        height,
        width,
        flip: placement.flip,
        alpha: placement.alpha ?? 1,
        color: placement.tint ?? 0xffffff,
        z: placement.layer === 'foreground' ? 20 : isBackdrop ? 3 : placement.layer === 'ground' ? 1 : 5,
      });
      if (placement.rotation) {
        view.mesh.rotation.z = placement.rotation;
      }
      if (placement.layer === 'foreground') {
        view.setRenderOrder(FOREGROUND_LAYER + Math.round((map.height - placement.y) * 0.1));
      } else if (placement.layer === 'ground') {
        view.setRenderOrder(8 + ((placement.sortBias ?? 0) | 0));
      } else if (isBackdrop) {
        view.setRenderOrder(70 + Math.round((map.height - placement.y) * 0.02) + (placement.sortBias ?? 0));
      } else {
        view.setRenderOrder(this.depthForY(placement.y) + (placement.sortBias ?? 0));
      }
      view.setPosition(placement.x, placement.y);
      group.add(view.mesh);
      if (placement.glow) {
        this.addGlow(group, placement.x, placement.y + height * 0.58, {
          color: placement.glowColor ?? 0xffb45a,
          size: placement.glowScale ?? height * 0.95,
          opacity: 0.62,
          flicker: 0.12,
        });
      }
    }

    // Hide-zone overlays (drawn above actors; player fades underneath).
    for (const zone of map.hideZones) {
      const fx = zone.kind === 'grass' ? this.art.fx.grassPatch : this.art.fx.shadowPatch;
      const tex = fx.texture.clone();
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      const tileW = zone.kind === 'grass' ? 340 : 420;
      const tileH = zone.kind === 'grass' ? 190 : 240;
      tex.repeat.set(Math.max(1, zone.w / tileW), Math.max(1, zone.h / tileH));
      tex.needsUpdate = true;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: zone.alpha ?? (zone.kind === 'grass' ? 0.7 : 0.42),
        depthTest: false,
        depthWrite: false,
        color: zone.kind === 'grass' ? 0x9cba76 : 0x000000,
        toneMapped: false,
      });
      const overlay = new THREE.Mesh(new THREE.PlaneGeometry(zone.w, zone.h), mat);
      overlay.position.set(zone.x, zone.y, 13);
      overlay.renderOrder = HIDE_LAYER;
      group.add(overlay);
      this.hideOverlays.push(overlay);
    }

    // Explicit scene lights (ground light pools + air glows).
    for (const light of map.lights ?? []) {
      const color = light.color ?? 0xffb45a;
      const size = light.size ?? 300;
      const opacity = light.opacity ?? 0.5;
      if ((light.layer ?? 'ground') === 'ground') {
        this.addGroundPool(group, light.x, light.y, color, size, opacity, light.flicker ?? 0.08);
      } else {
        this.addGlow(group, light.x, light.y + (light.offsetY ?? 40), {
          color,
          size,
          opacity,
          flicker: light.flicker ?? 0.12,
        });
      }
    }

    this.camX = map.width / 2;
    this.camY = map.height / 2;
    this.targetX = this.camX;
    this.targetY = this.camY;
    this.applyCamera();
  }

  private addGlow(
    group: THREE.Group,
    x: number,
    y: number,
    opts: { color: number; size: number; opacity: number; flicker?: number },
  ): void {
    const mat = new THREE.SpriteMaterial({
      map: this.art.fx.glow.texture,
      transparent: true,
      opacity: opts.opacity,
      color: opts.color,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, 12);
    sprite.scale.set(opts.size, opts.size, 1);
    sprite.renderOrder = 2000;
    group.add(sprite);
    const flicker = opts.flicker ?? 0;
    if (flicker > 0) {
      this.flickerLights.push({
        sprite,
        baseOpacity: opts.opacity,
        phase: Math.random() * Math.PI * 2,
        speed: 5 + Math.random() * 6,
        amp: flicker,
      });
    }
  }

  private addGroundPool(
    group: THREE.Group,
    x: number,
    y: number,
    color: number,
    size: number,
    opacity: number,
    flicker: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      map: this.art.fx.glow.texture,
      transparent: true,
      opacity,
      color,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.55, size), mat);
    mesh.position.set(x, y, 2);
    mesh.renderOrder = 60;
    group.add(mesh);
    if (flicker > 0) {
      this.flickerLights.push({
        sprite: mesh as unknown as THREE.Sprite,
        baseOpacity: opacity,
        phase: Math.random() * Math.PI * 2,
        speed: 3 + Math.random() * 4,
        amp: flicker,
        ground: mesh,
      });
    }
  }

  private disposeGroup(group: THREE.Object3D): void {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  }

  depthForY(y: number, bias = 0): number {
    const h = this.map?.height ?? 1600;
    const t = Math.max(0, Math.min(1, 1 - y / h));
    return DEPTH_MIN + Math.round(t * (DEPTH_MAX - DEPTH_MIN)) + bias;
  }

  get layers(): { hide: number; marker: number; foreground: number; weather: number; flash: number } {
    return {
      hide: HIDE_LAYER,
      marker: MARKER_LAYER,
      foreground: FOREGROUND_LAYER,
      weather: WEATHER_LAYER,
      flash: FLASH_LAYER,
    };
  }

  addToScene(obj: THREE.Object3D): void {
    this.scene.add(obj);
  }

  removeFromScene(obj: THREE.Object3D): void {
    this.scene.remove(obj);
  }

  setCameraFollow(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
  }

  snapCamera(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
    this.camX = x;
    this.camY = y;
    this.clampCamera();
  }

  setZoom(height: number): void {
    this.targetViewHeight = Math.max(430, Math.min(820, height));
    this.applyCamera();
  }

  shake(amount: number, duration: number): void {
    if (amount > this.shakeAmp || this.shakeTime <= 0) this.shakeAmp = amount;
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
  }

  flashScreen(color: number, opacity: number, duration = 0.22): void {
    this.flashState.color.setHex(color);
    this.flashState.peak = opacity;
    this.flashState.opacity = opacity;
    this.flashState.timer = duration;
    this.flashState.duration = duration;
    this.flashMesh.material.color.copy(this.flashState.color);
    this.flashMesh.material.opacity = opacity;
    this.flashMesh.material.blending = color === 0x000000 ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.flashMesh.material.needsUpdate = true;
  }

  private clampCamera(): void {
    if (!this.map) return;
    const halfW = this.viewHeight * (this.viewW / this.viewH) * 0.5;
    const halfH = this.viewHeight * 0.5;
    const margin = this.map.margin ?? 40;
    if (this.map.width <= halfW * 2) this.camX = this.map.width / 2;
    else this.camX = Math.max(halfW - margin * 0.3, Math.min(this.map.width - halfW + margin * 0.3, this.camX));
    if (this.map.height <= halfH * 2) this.camY = this.map.height / 2;
    else this.camY = Math.max(halfH - margin * 0.2, Math.min(this.map.height - halfH + margin * 0.2, this.camY));
  }

  getView(): { x: number; y: number; w: number; h: number } {
    const halfW = this.viewHeight * (this.viewW / this.viewH) * 0.5;
    const halfH = this.viewHeight * 0.5;
    return { x: this.camX, y: this.camY, w: halfW * 2, h: halfH * 2 };
  }

  isInView(x: number, y: number, margin = 50): boolean {
    const halfW = this.viewHeight * (this.viewW / this.viewH) * 0.5 + margin;
    const halfH = this.viewHeight * 0.5 + margin;
    return Math.abs(x - this.camX) <= halfW && Math.abs(y - this.camY) <= halfH;
  }

  update(dt: number): void {
    if (this.disposed) return;
    this.time += dt;
    // Smooth zoom.
    const zoomDiff = this.targetViewHeight - this.viewHeight;
    if (Math.abs(zoomDiff) > 0.01) {
      this.viewHeight += zoomDiff * Math.min(1, dt * 4.2);
      this.applyCamera();
    }
    // Follow camera.
    const k = 1 - Math.exp(-dt * 5.2);
    this.camX += (this.targetX - this.camX) * k;
    this.camY += (this.targetY - this.camY) * k;
    this.clampCamera();
    // Shake.
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const f = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
      const amp = this.shakeAmp * f * f;
      sx = (Math.random() * 2 - 1) * amp;
      sy = (Math.random() * 2 - 1) * amp;
      if (this.shakeTime <= 0) this.shakeAmp = 0;
    }
    this.camera.position.set(this.camX + sx, this.camY + sy, 60);
    this.camera.lookAt(this.camX + sx, this.camY + sy, 0);

    // Rain.
    this.updateRain(dt);

    // Flicker lights.
    for (const l of this.flickerLights) {
      const wobble = 1 - l.amp * 0.5 + Math.sin(this.time * l.speed + l.phase) * l.amp * 0.5;
      const mat = l.ground ? l.ground.material : (l.sprite.material as THREE.SpriteMaterial);
      mat.opacity = l.baseOpacity * wobble;
    }

    // Flash overlay.
    if (this.flashState.timer > 0) {
      this.flashState.timer = Math.max(0, this.flashState.timer - dt);
      const f = this.flashState.duration > 0 ? this.flashState.timer / this.flashState.duration : 0;
      this.flashMesh.material.opacity = this.flashState.peak * f * f;
    } else if (this.flashMesh.material.opacity !== 0) {
      this.flashMesh.material.opacity = 0;
    }
    const halfW = this.viewHeight * (this.viewW / this.viewH) * 0.5;
    const halfH = this.viewHeight * 0.5;
    this.flashMesh.position.set(this.camX, this.camY, 42);
    this.flashMesh.scale.set(halfW * 2.4, halfH * 2.4, 1);
  }

  render(dt: number): void {
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
    // Basic adaptive quality: drop pixel ratio if consistently slow.
    this.rafFrames += 1;
    this.frameAccum += dt;
    if (this.rafFrames >= 120) {
      const avg = this.frameAccum / this.rafFrames;
      this.rafFrames = 0;
      this.frameAccum = 0;
      if (avg > 0.03 && this.pixelRatio > 1) {
        this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.resize();
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    this.resizeObserver?.disconnect();
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.disposeGroup(this.mapGroup);
      this.mapGroup = null;
    }
    this.flashMesh.geometry.dispose();
    this.flashMesh.material.dispose();
    if (this.rain) {
      this.scene.remove(this.rain.line);
      this.rain.line.geometry.dispose();
      (this.rain.line.material as THREE.Material).dispose();
    }
    this.renderer.dispose();
    this.canvas.remove();
    this.atmosphere.remove();
    this.scene.clear();
  }
}
