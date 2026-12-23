// Non-hero unit definitions. All numbers are live balance values.
// dmg: [min,max] | bat: base attack time (s) | attackPoint: wind-up before damage (s) | range: attack range
// projSpeed: 0 = melee | ms: move speed (units/s) | turnRate: rad/s | gold: [min,max] bounty | xp: experience bounty
const base = { hpRegen: 0, mana: 0, armor: 0, mr: 0, turnRate: 9, attackPoint: 0.45, backswing: 0.4, projSpeed: 0, vision: 850, acquire: 520, radius: 30 };
const U = o => ({ ...base, ...o });

export const UNITS = {
  // --- lane creeps ---
  creep_melee: U({ kind: 'creep', name: 'Footman', hp: 550, hpRegen: 0.5, armor: 2, dmg: [19, 23], bat: 1.0, attackPoint: 0.47, range: 100, ms: 325, gold: [34, 40], xp: 57, model: 'melee' }),
  creep_ranged: U({ kind: 'creep', name: 'Acolyte', hp: 300, hpRegen: 2, armor: 0, dmg: [21, 26], bat: 1.0, attackPoint: 0.5, range: 500, projSpeed: 900, ms: 325, gold: [41, 49], xp: 69, model: 'ranged' }),
  creep_siege: U({ kind: 'creep', name: 'War Wagon', hp: 800, armor: 0, mr: 0.8, dmg: [36, 46], vsBuildings: 2.5, bat: 2.7, attackPoint: 0.7, range: 690, projSpeed: 1100, ms: 325, gold: [66, 80], xp: 88, radius: 44, model: 'siege' }),
  creep_super_melee: U({ kind: 'creep', name: 'Champion', hp: 1150, hpRegen: 1, armor: 4, dmg: [38, 46], bat: 1.0, attackPoint: 0.47, range: 100, ms: 325, gold: [22, 26], xp: 30, radius: 36, model: 'melee', big: true }),
  creep_super_ranged: U({ kind: 'creep', name: 'High Acolyte', hp: 620, hpRegen: 2, armor: 1, dmg: [42, 48], bat: 1.0, attackPoint: 0.5, range: 500, projSpeed: 900, ms: 325, gold: [24, 28], xp: 30, model: 'ranged', big: true }),

  // --- structures ---
  tower1: U({ kind: 'tower', name: 'Outer Spire', tier: 1, hp: 2000, armor: 14, dmg: [100, 120], bat: 0.95, attackPoint: 0.3, range: 700, projSpeed: 800, ms: 0, vision: 1900, acquire: 700, radius: 110, truesight: 800 }),
  tower2: U({ kind: 'tower', name: 'Inner Spire', tier: 2, hp: 2800, armor: 17, dmg: [130, 150], bat: 0.95, attackPoint: 0.3, range: 700, projSpeed: 800, ms: 0, vision: 1900, acquire: 700, radius: 110, truesight: 800 }),
  tower3: U({ kind: 'tower', name: 'Gate Spire', tier: 3, hp: 3000, armor: 18, dmg: [150, 175], bat: 0.95, attackPoint: 0.3, range: 700, projSpeed: 800, ms: 0, vision: 1900, acquire: 700, radius: 110, truesight: 800 }),
  tower4: U({ kind: 'tower', name: 'Heart Spire', tier: 4, hp: 3000, armor: 22, dmg: [160, 185], bat: 0.95, attackPoint: 0.3, range: 700, projSpeed: 800, ms: 0, vision: 1900, acquire: 700, radius: 110, truesight: 800 }),
  barracks: U({ kind: 'barracks', name: 'Warhall', hp: 2600, hpRegen: 5, armor: 15, dmg: [0, 0], bat: 1, range: 0, ms: 0, vision: 900, radius: 190 }),
  core: U({ kind: 'core', name: 'Heartstone', hp: 5500, hpRegen: 12, armor: 18, dmg: [0, 0], bat: 1, range: 0, ms: 0, vision: 2200, radius: 280 }),
  fountain: U({ kind: 'fountain', name: 'Wellspring', hp: 9999, armor: 99, dmg: [260, 300], bat: 0.15, attackPoint: 0.05, range: 1100, projSpeed: 1600, ms: 0, vision: 1900, acquire: 1100, radius: 150, truesight: 1200, invulnerable: true }),

  // --- neutrals ---
  n_mossling: U({ kind: 'neutral', name: 'Mossling', hp: 350, hpRegen: 1, armor: 1, dmg: [14, 18], bat: 1.35, range: 100, ms: 300, gold: [18, 24], xp: 30, radius: 28, model: 'mossling' }),
  n_wolf: U({ kind: 'neutral', name: 'Thornback Wolf', hp: 600, hpRegen: 1, armor: 2, dmg: [28, 34], bat: 1.25, range: 110, ms: 330, gold: [32, 40], xp: 62, radius: 34, model: 'wolf' }),
  n_shardling: U({ kind: 'neutral', name: 'Shardling', hp: 400, hpRegen: 1, armor: 2, dmg: [20, 24], bat: 1.3, range: 450, projSpeed: 900, ms: 300, gold: [20, 26], xp: 40, radius: 28, model: 'shardling' }),
  n_sentinel: U({ kind: 'neutral', name: 'Stone Sentinel', hp: 1100, hpRegen: 2, armor: 5, mr: 0.2, dmg: [45, 55], bat: 1.5, range: 120, ms: 290, gold: [60, 75], xp: 120, radius: 46, model: 'sentinel' }),
  boss: U({ kind: 'boss', name: "Vael'thar, the Riftmaw", hp: 6000, hpRegen: 20, armor: 18, mr: 0.55, dmg: [105, 125], bat: 1.6, attackPoint: 0.5, range: 190, ms: 280, gold: [220, 220], xp: 380, radius: 110, acquire: 450, model: 'boss', hpPerSpawn: 900, dmgPerSpawn: 12 }),

  // --- summons ---
  s_skeleton: U({ kind: 'summon', name: 'Buried Legionnaire', hp: 420, armor: 2, dmg: [30, 36], bat: 1.25, range: 110, ms: 340, gold: [14, 18], xp: 18, radius: 28, model: 'skeleton' }),
  s_treant: U({ kind: 'summon', name: 'Sproutling', hp: 480, armor: 3, dmg: [24, 30], bat: 1.4, range: 110, ms: 310, gold: [16, 20], xp: 20, radius: 30, model: 'treant' }),
  ward_observer: U({ kind: 'ward', name: 'Watcher Totem', hp: 100, dmg: [0, 0], bat: 1, range: 0, ms: 0, vision: 1600, acquire: 0, radius: 18, gold: [80, 80], xp: 0, model: 'ward_obs', invisible: true }),
  ward_sentry: U({ kind: 'ward', name: 'Seer Totem', hp: 100, dmg: [0, 0], bat: 1, range: 0, ms: 0, vision: 200, truesight: 950, acquire: 0, radius: 18, gold: [30, 30], xp: 0, model: 'ward_sentry', invisible: true }),
  courier: U({ kind: 'courier', name: 'Courier', hp: 90, dmg: [0, 0], bat: 1, range: 0, ms: 400, turnRate: 14, vision: 350, acquire: 0, radius: 20, gold: [0, 0], xp: 0, model: 'courier', flying: true }),
  s_turret: U({ kind: 'summon', name: 'Sentry Turret', hp: 350, armor: 6, mr: 0.3, dmg: [34, 40], bat: 0.9, attackPoint: 0.2, range: 650, projSpeed: 1300, ms: 0, gold: [24, 30], xp: 24, radius: 36, acquire: 650, model: 'turret' }),
};
for (const k in UNITS) UNITS[k].id = k;

export const CAMPS = {
  small: ['n_mossling', 'n_mossling', 'n_mossling'],
  medium: ['n_wolf', 'n_wolf'],
  large: ['n_sentinel', 'n_shardling', 'n_shardling'],
};

export const RUNES = {
  haste: { name: 'Rune of Haste', color: 0xff5544, mod: { id: 'rune_haste', stats: { ms: 150 }, duration: 25 } },
  might: { name: 'Rune of Might', color: 0x66aaff, mod: { id: 'rune_might', stats: { dmg_pct: 0.8 }, duration: 35 } },
  renewal: { name: 'Rune of Renewal', color: 0x66ff88, mod: { id: 'rune_renewal', stats: { hp_regen_pct: 0.06, mana_regen_pct: 0.06 }, duration: 20 } },
  arcane: { name: 'Rune of the Arcane', color: 0xdd66ff, mod: { id: 'rune_arcane', stats: { cdr: 0.3, spell_amp: 0.15 }, duration: 45 } },
  shroud: { name: 'Rune of the Shroud', color: 0x9999cc, mod: { id: 'rune_shroud', flags: ['invis'], stats: { ms_pct: 0.1 }, duration: 35 } },
};
// the hero who lands the killing blow on the river boss gets one extra life
export const BOSS_REWARD = { id: 'second_life', name: "Riftmaw's Heart", flags: ['aegis'], dispel: 'none' };
