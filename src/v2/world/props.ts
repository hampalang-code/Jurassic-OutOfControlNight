/**
 * v2.0 world prop vocabulary — shared by level data (world/maps.ts) and art (art/world.ts).
 * Every key listed here MUST be produced by the art-world module. Levels may only use
 * these keys; size/flip/alpha/layer are supplied by the map placements.
 */
export const PROP_KEYS = [
  // --- vegetation & terrain (13) ---
  'tree_large', 'tree_canopy', 'palm', 'fern', 'bush', 'grass_clump', 'bamboo', 'vines',
  'dead_tree', 'fallen_log', 'boulder', 'rock_cluster', 'mud_pool',
  // --- jungle / paddock / ranger / maintenance (31) ---
  'jeep_wreck', 'paddock_sign', 'fence_post', 'electric_fence', 'fence_broken', 'paddock_gate',
  'trail_sign', 'lamppost', 'floodlight', 'generator', 'breaker_box', 'radio_tower',
  'ranger_station', 'maintenance_shed', 'observation_post', 'tunnel_entrance', 'truck',
  'fuel_drum', 'explosive_barrel', 'supply_crate', 'ammo_box', 'medkit_box', 'weapon_case',
  'tent', 'campfire', 'sandbag', 'barricade', 'nest_raptor', 'nest_dilo', 'nest_herbivore', 'bone_pile',
  // --- visitor center (interior + facade) (27) ---
  'vc_wall', 'vc_glass', 'vc_pillar', 'vc_banner', 'vc_desk', 'vc_sofa', 'vc_table', 'vc_chair',
  'vc_plant', 'vc_kitchen_island', 'vc_kitchen_counter', 'vc_freezer', 'vc_control_console',
  'vc_monitor_wall', 'vc_breaker_panel', 'vc_security_desk', 'vc_lab_bench', 'vc_lab_tank',
  'vc_skeleton', 'vc_door', 'vc_door_locked', 'vc_pantry', 'vc_computer', 'vc_radio_console',
  'vc_crate', 'vc_fuse_box', 'vc_emergency_light',
  // --- perimeter / lure / dock (13) ---
  'lure_tower', 'lure_console', 'dock_office', 'dock_pier', 'dock_boat', 'dock_crane', 'container',
  'rope_coil', 'life_ring', 'dock_gate', 'fence_gate', 'coast_rocks', 'driftwood',
] as const;

export type PropKey = (typeof PROP_KEYS)[number];

/** Canonical prop set (used by tests to ensure art + map agree). */
export const PROP_KEY_SET: ReadonlySet<string> = new Set(PROP_KEYS);

/**
 * Default display heights in world units. Levels may override per placement.
 * The art module preserves the painted aspect ratio; maps supply collision rects separately.
 */
export const PROP_DEFAULT_HEIGHTS: Record<PropKey, number> = {
  tree_large: 390, tree_canopy: 460, palm: 320, fern: 96, bush: 112, grass_clump: 58,
  bamboo: 300, vines: 280, dead_tree: 320, fallen_log: 130, boulder: 128, rock_cluster: 96, mud_pool: 46,
  jeep_wreck: 170, paddock_sign: 140, fence_post: 94, electric_fence: 128, fence_broken: 112,
  paddock_gate: 160, trail_sign: 96, lamppost: 210, floodlight: 220, generator: 130, breaker_box: 108,
  radio_tower: 360, ranger_station: 390, maintenance_shed: 350, observation_post: 300,
  tunnel_entrance: 260, truck: 190, fuel_drum: 108, explosive_barrel: 102, supply_crate: 84,
  ammo_box: 58, medkit_box: 58, weapon_case: 68, tent: 165, campfire: 78, sandbag: 70, barricade: 92,
  nest_raptor: 62, nest_dilo: 66, nest_herbivore: 78, bone_pile: 60,
  vc_wall: 300, vc_glass: 300, vc_pillar: 320, vc_banner: 220, vc_desk: 110, vc_sofa: 96,
  vc_table: 88, vc_chair: 78, vc_plant: 150, vc_kitchen_island: 120, vc_kitchen_counter: 112,
  vc_freezer: 180, vc_control_console: 120, vc_monitor_wall: 210, vc_breaker_panel: 140,
  vc_security_desk: 116, vc_lab_bench: 112, vc_lab_tank: 170, vc_skeleton: 330, vc_door: 200,
  vc_door_locked: 200, vc_pantry: 170, vc_computer: 96, vc_radio_console: 110, vc_crate: 80,
  vc_fuse_box: 120, vc_emergency_light: 80,
  lure_tower: 420, lure_console: 120, dock_office: 360, dock_pier: 150, dock_boat: 260,
  dock_crane: 440, container: 190, rope_coil: 56, life_ring: 60, dock_gate: 220, fence_gate: 180,
  coast_rocks: 130, driftwood: 80,
};

/** Props best rendered on the painted ground layer (under actors) by default. */
export const GROUND_LAYER_PROPS: ReadonlySet<PropKey> = new Set<PropKey>(['mud_pool', 'dock_pier', 'coast_rocks']);
