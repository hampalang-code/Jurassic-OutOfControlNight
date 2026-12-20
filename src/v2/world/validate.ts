import { PROP_KEY_SET } from './props';
import type { V2MapDef, MapValidationResult } from './types';

/** Validate structural/art constraints for a v2 map. */
export function validateMap(map: V2MapDef): MapValidationResult {
  const issues: MapValidationResult['issues'] = [];
  const err = (message: string) => issues.push({ level: 'error', message });
  const warn = (message: string) => issues.push({ level: 'warn', message });
  if (map.width < 4600 || map.width > 5200) warn(`width ${map.width} outside 4600–5200 target`);
  if (map.height < 2500 || map.height > 2900) warn(`height ${map.height} outside 2500–2900 target`);
  if (map.props.length < 200) err(`props ${map.props.length} < 200`);
  if (map.obstacles.length < 80) err(`obstacles ${map.obstacles.length} < 80`);
  {
    const entry = map.entry;
    if (!entry || entry.x < 40 || entry.y < 40 || entry.x > map.width - 40 || entry.y > map.height - 40) {
      err('entry out of bounds');
    }
  }
  for (const p of map.props) {
    if (!PROP_KEY_SET.has(p.key)) err(`unknown prop key ${p.key}`);
    if (p.x < -100 || p.y < -100 || p.x > map.width + 100 || p.y > map.height + 100) warn(`prop ${p.key} out of bounds at ${p.x},${p.y}`);
  }
  for (const o of map.obstacles) {
    if (o.w <= 0 || o.h <= 0) err(`obstacle invalid size at ${o.x},${o.y}`);
    if (o.x < 0 || o.y < 0 || o.x + o.w > map.width || o.y + o.h > map.height) warn(`obstacle out of bounds at ${o.x},${o.y}`);
  }
  const ids = new Set<string>();
  for (const it of map.interactables) {
    if (ids.has(it.id)) err(`duplicate interactable id ${it.id}`);
    ids.add(it.id);
    if (it.x < 0 || it.y < 0 || it.x > map.width || it.y > map.height) err(`interactable ${it.id} out of bounds`);
  }
  for (const s of map.safehouses) {
    if (s.x < 0 || s.y < 0 || s.x > map.width || s.y > map.height) err(`safehouse ${s.id} out of bounds`);
  }
  for (const c of map.caches) {
    if (c.x < 0 || c.y < 0 || c.x > map.width || c.y > map.height) err(`cache ${c.id} out of bounds`);
  }
  for (const s of map.spawns) {
    if (s.x < 0 || s.y < 0 || s.x > map.width || s.y > map.height) err(`spawn ${s.id} out of bounds`);
  }
  // Buildings/prop base anchors should not strand the entry in collision.
  for (const o of map.obstacles) {
    if (o.x <= map.entry.x && map.entry.x <= o.x + o.w && o.y <= map.entry.y && map.entry.y <= o.y + o.h) {
      err('entry point inside an obstacle');
    }
  }
  return {
    ok: !issues.some((i) => i.level === 'error'),
    issues,
    stats: {
      area: map.width * map.height,
      props: map.props.length,
      obstacles: map.obstacles.length,
      interactables: map.interactables.length,
      caches: map.caches.length,
      spawns: map.spawns.length,
      safehouses: map.safehouses.length,
      npcs: map.npcs.length,
    },
  };
}
