/** Assemble procedural art from the three art modules and prepare UI image URLs. */
import type { CharacterId, NpcId } from '../game/types';
import type { ArtCanvas, CreatureArt, EndingCards, ScreenArt, WorldArt } from './contract';
import { createCreatureArt } from './creatures';
import { createWorldArt } from './world';
import { createScreenArt } from './screens';
import { createEndingCards } from './endings';

export interface LoadedArt {
  creatures: CreatureArt;
  world: WorldArt;
  screens: ScreenArt;
  /** Data URLs for the UI (title/select/prologue/chapters/endings/portraits/icons/emblem/map). */
  images: Record<string, string>;
  icons: Record<string, ArtCanvas>;
  timing: Record<string, number>;
}

function toUrl(canvas: ArtCanvas | undefined, kind: 'photo' | 'icon' = 'photo'): string {
  if (!canvas) return '';
  try {
    return kind === 'icon' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return '';
  }
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function loadArtBundle(onProgress?: (label: string) => void): Promise<LoadedArt> {
  const timing: Record<string, number> = {};
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  onProgress?.('正在绘制雨林与围栏区…');
  await tick();
  let t = now();
  const world = createWorldArt();
  timing.world = Math.round(now() - t);
  await tick();
  onProgress?.('正在绘制六种恐龙与幸存者…');
  t = now();
  const creatures = createCreatureArt();
  timing.creatures = Math.round(now() - t);
  await tick();
  onProgress?.('正在绘制标题与章节主视觉…');
  t = now();
  const screenBase = createScreenArt();
  timing.screens = Math.round(now() - t);
  await tick();
  onProgress?.('正在绘制八张结局卡…');
  t = now();
  const endings: EndingCards = createEndingCards();
  timing.endings = Math.round(now() - t);
  await tick();
  const screens: ScreenArt = { ...screenBase, endings };
  onProgress?.('正在准备界面素材…');
  const images: Record<string, string> = {};
  images['title'] = toUrl(screens.title);
  images['select'] = toUrl(screens.select);
  images['prologue'] = toUrl(screens.prologue);
  for (const ch of [1, 2, 3] as const) images[`chapter:${ch}`] = toUrl(screens.chapters[ch]);
  for (const [key, canvas] of Object.entries(screens.endings)) images[`ending:${key}`] = toUrl(canvas);
  images['emblem'] = toUrl(screens.emblem, 'icon');
  for (const [id, art] of Object.entries(creatures.heroes)) images[`portrait:${id}`] = toUrl(art.portrait);
  for (const [id, art] of Object.entries(creatures.npcs)) images[`portrait:${id}`] = toUrl(art.portrait);
  for (const [key, canvas] of Object.entries(screens.icons)) images[`icon:${key}`] = toUrl(canvas, 'icon');
  if (screens.map) images['map'] = toUrl(screens.map);
  await tick();
  return { creatures, world, screens, images, icons: screens.icons, timing };
}

export type { CharacterId, NpcId };
