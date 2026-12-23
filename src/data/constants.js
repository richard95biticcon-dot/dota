// Global tunables. Every formula in the simulation reads from here so the game can be balanced from one place.
export const C = {
  TICK: 1 / 30,                 // simulation step (s)
  MAP: 14400,                   // map edge length (game units). 100 units = 1 metre in the renderer
  CELL: 120,                    // navigation grid cell size

  // --- attributes -----------------------------------------------------------
  HP_BASE: 160, HP_PER_STR: 21, HP_REGEN_PER_STR: 0.09,
  MANA_BASE: 80, MANA_PER_INT: 12, MANA_REGEN_PER_INT: 0.05,
  ARMOR_PER_AGI: 1 / 6, IAS_PER_AGI: 1,
  DMG_PER_PRIMARY: 1,
  MAGIC_RESIST_BASE: 0.25, MAGIC_RESIST_PER_INT: 0.001,
  SPELL_AMP_PER_INT: 0.0007,
  ATTR_BONUS_PER_SPARE_LEVEL: 2, // +all attributes for every skill point that cannot be spent

  // --- combat ---------------------------------------------------------------
  ARMOR_K: 0.06,                // physical multiplier = 1 - K*armor / (1 + K*|armor|)
  IAS_BASE: 100, IAS_MIN: 20, IAS_MAX: 700,
  MS_MIN: 100, MS_MAX: 550,
  MOVE_ANGLE: 0.2,              // rad: a unit must face within this angle before it moves forward
  ATTACK_ANGLE: 0.2,            // rad: ... before it can start an attack / cast
  ATTACK_RANGE_BUFFER: 30,
  MELEE_PROJECTILE: 0,
  CLEAVE_RADIUS: 300,
  HERO_BUILDING_DMG: 0.5,       // heroes deal reduced attack damage to structures
  DEFAULT_CAST_POINT: 0.3,
  UPHILL_MISS: 0.25,            // ranged attacks aimed at a unit on higher ground miss this often
  CAST_BACKSWING: 0.35,         // default recovery after a spell; a new order cancels it
  STATUS_RES_MAX: 0.8,

  // --- economy --------------------------------------------------------------
  START_GOLD: 600,
  PASSIVE_GOLD_PER_SEC: 1.7,
  HERO_KILL_GOLD_BASE: 180, HERO_KILL_GOLD_PER_LEVEL: 9, HERO_KILL_STREAK_GOLD: 60,
  ASSIST_GOLD_BASE: 60, ASSIST_GOLD_PER_LEVEL: 6,
  HERO_KILL_XP_BASE: 100, HERO_KILL_XP_PER_LEVEL: 22,
  XP_RANGE: 1500,
  ASSIST_WINDOW: 14,            // seconds a hit counts toward an assist
  SELL_REFUND: 0.5,
  SHOP_RANGE: 1500,             // distance from own fountain within which purchases are allowed
  MAX_LEVEL: 25,
  // XP required to go from level L to L+1 (index L-1)
  XP_TABLE: Array.from({ length: 24 }, (_, i) => 140 + 55 * i + 2 * i * i),
  RESPAWN_BASE: 5, RESPAWN_PER_LEVEL: 2.3,

  // --- waves / world --------------------------------------------------------
  FIRST_WAVE: 15, WAVE_INTERVAL: 30,
  WAVE_MELEE: 3, WAVE_RANGED: 1, SIEGE_EVERY: 6,
  CREEP_UPGRADE_INTERVAL: 450,  // every 7.5 min creeps gain stats
  CREEP_UPGRADE_HP: 0.12, CREEP_UPGRADE_DMG: 0.10, CREEP_UPGRADE_GOLD: 0.06,
  NEUTRAL_FIRST: 60, NEUTRAL_INTERVAL: 60,   // camps spawn on every minute mark if their box is empty (so they can be stacked)
  CAMP_BOX: 520, CAMP_MAX_UNITS: 12, NEUTRAL_LEASH_TIME: 6, NEUTRAL_LEASH_DIST: 1800,
  RUNE_INTERVAL: 120, RUNE_FIRST: 60, RUNE_DURATION: 35,
  BOSS_FIRST: 300, BOSS_RESPAWN: 360,
  DAY_LENGTH: 300,              // seconds of day, then the same of night
  VISION_DAY: 1800, VISION_NIGHT: 800,
  FOUNTAIN_HEAL_PCT: 0.08, FOUNTAIN_MANA_PCT: 0.08, FOUNTAIN_RANGE: 1000,
  TOWER_GOLD: [0, 150, 190, 230, 270], // team gold per hero by tower tier
  BARRACKS_GOLD: 180,

  // --- laning rules ---------------------------------------------------------
  DENY_HP_PCT: 0.5,             // allied creeps below this health fraction can be attacked by their own heroes
  DENY_XP_FACTOR: 0.5,          // share of the normal XP enemies get from a denied creep
  DENY_GOLD_FACTOR: 0,          // share of the bounty paid to the denier
  TOWER_DENY_HP_PCT: 0.1,
  CREEP_AGGRO_RANGE: 500, CREEP_AGGRO_DURATION: 2.3, CREEP_AGGRO_COOLDOWN: 3,
  BACKDOOR_RANGE: 900, BACKDOOR_REDUCTION: 0.5,   // tier 2+ structures take reduced damage with no enemy creeps nearby
  GLYPH_DURATION: 7, GLYPH_COOLDOWN: 300,
  BUYBACK_BASE: 200, BUYBACK_NETWORTH_DIV: 13, BUYBACK_COOLDOWN: 480,
  COURIER_RESPAWN: 60, COURIER_KILL_GOLD: 30, STASH_SIZE: 12,
  AEGIS_REVIVE: 5, AEGIS_DURATION: 300,
};

export const TEAM = { DAWN: 0, DUSK: 1, NEUTRAL: 2 };
export const TEAM_NAME = ['Dawn Covenant', 'Dusk Legion', 'Wilds'];
export const TEAM_COLOR = [0xffc24a, 0x8d5bff, 0xb0b0b0];
export const TEAM_CSS = ['#ffc24a', '#a47bff', '#b0b0b0'];

export const armorMult = a => 1 - (C.ARMOR_K * a) / (1 + C.ARMOR_K * Math.abs(a));
export const respawnTime = lvl => C.RESPAWN_BASE + C.RESPAWN_PER_LEVEL * lvl;

// small deterministic RNG (mulberry32) so matches are reproducible from a seed
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist2 = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function angDiff(a, b) { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
