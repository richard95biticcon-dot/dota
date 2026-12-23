// 20 original heroes. Every number here is a live balance value read by the simulation.
//
// Hero fields
//   str/agi/int (+Gain per level) · dmg [min,max] base damage before the primary attribute is added
//   armor (base, before agility) · ms move speed (units/s) · turnRate (rad/s; 180° turn takes PI/turnRate s)
//   bat base attack time (s per attack at 100 attack speed) · attackPoint wind-up (s) · backswing (s, cosmetic/cancelable)
//   range attack range · projSpeed projectile speed (0 = melee) · hpRegen / manaRegen base regen per second
// Ability fields
//   type: unit | point | none | passive · castRange · castPoint (s) · cooldown · manaCost · values{} per level
//   effects: list of ops interpreted by sim/abilities.js ('$name' reads values[name] at the current level)
let _m = 0;
const D = (amount, type = 'magic') => ({ op: 'damage', amount, type });
const MOD = (duration, mod) => ({ op: 'mod', duration, mod: { id: 'h' + (++_m), ...mod } });
const STUN = d => MOD(d, { flags: ['stun'], debuff: true, name: 'Stunned' });
const ROOT = d => MOD(d, { flags: ['root'], debuff: true, name: 'Rooted' });
const SILENCE = d => MOD(d, { flags: ['silence'], debuff: true, name: 'Silenced' });
const SLOW = (pct, d, extra = {}) => MOD(d, { stats: { ms_pct: '-' + pct, ...extra }, debuff: true, name: 'Slowed' });
const AREA = (radius, effects, o = {}) => ({ op: 'area', radius, effects, ...o });
const SELF = effects => ({ op: 'self', effects });

const baseHero = { armor: 1, ms: 300, turnRate: 11, bat: 1.7, attackPoint: 0.4, backswing: 0.5, range: 150, projSpeed: 0, hpRegen: 1.5, manaRegen: 0.6, radius: 34, vision: 1700, acquire: 650, kind: 'hero' };

const TANK = ['boots', 'vest', 'striders', 'bastion', 'thornmail', 'bulwark', 'heart', 'ember'];
const BRUISER = ['boots', 'blade', 'striders', 'maul', 'bulwark', 'leech', 'heart', 'keen'];
const AGI_MELEE = ['boots', 'slippers', 'striders', 'veil', 'keen', 'bulwark', 'mirage', 'leech'];
const AGI_RANGED = ['boots', 'slippers', 'striders', 'longbow', 'stormmaul', 'keen', 'mirage', 'sunder'];
const NUKER = ['boots', 'cap', 'mystic', 'conduit', 'scorch', 'riftstep', 'hexwand', 'glacial'];
const SUPPORT = ['boots', 'charm', 'mystic', 'chalice', 'gale', 'conduit', 'hexwand', 'glacial'];

export const HEROES = [
  // ============================== STRENGTH ==============================
  {
    id: 'brannoch', name: 'Brannoch', title: 'the Iron Warden', primary: 'str', role: 'Tank · Initiator', color: 0x8fb4d9,
    str: 25, strGain: 3.4, agi: 14, agiGain: 1.5, int: 16, intGain: 1.6, dmg: [30, 34], armor: 2, ms: 295, turnRate: 10, attackPoint: 0.42, build: TANK,
    look: { body: 'bulky', h: 1.15, c1: 0x6d7f93, c2: 0x2c3e55, skin: 0xd9a47a, glow: 0x8fd0ff, weapon: 'shield', head: 'helm', extras: ['pauldrons', 'cape'] },
    abilities: [
      { id: 'shield_slam', name: 'Shield Slam', icon: '🛡️', type: 'unit', team: 'enemy', castRange: 200, cooldown: [11, 10, 9, 8], manaCost: [80, 90, 100, 110],
        values: { damage: [80, 140, 200, 260], stun: [1.3, 1.6, 1.9, 2.2] }, desc: 'Bashes an enemy for {damage} magic damage and stuns it for {stun}s.',
        effects: [D('$damage'), STUN('$stun')] },
      { id: 'bulwark_stance', name: 'Bulwark Stance', icon: '🧱', type: 'none', instant: true, cooldown: 18, manaCost: 60, ai: 'fight',
        values: { armor: [6, 9, 12, 15], reflect: [0.15, 0.2, 0.25, 0.3], duration: 6 }, desc: 'For {duration}s gain {armor} armor and reflect {reflect%} of attack damage taken.',
        effects: [SELF([MOD('$duration', { stats: { armor: '$armor', reflect: '$reflect' }, name: 'Bulwark Stance' })])] },
      { id: 'unyielding', name: 'Unyielding', icon: '💪', type: 'passive', values: { hp: [100, 180, 260, 340], regen: [3, 5, 7, 9] },
        desc: 'Passively grants {hp} health and {regen} health regeneration.', passive: { stats: { hp: '$hp', hp_regen: '$regen' } } },
      { id: 'earthshatter', name: 'Earthshatter', icon: '🌋', type: 'point', ult: true, castRange: [700, 800, 900], radius: 450, cooldown: [110, 95, 80], manaCost: [150, 200, 250], ai: 'aoe',
        values: { damage: [200, 300, 400], stun: [1.6, 2.0, 2.4] }, desc: 'Leaps to the target point, dealing {damage} magic damage and stunning for {stun}s in a 450 radius.',
        effects: [{ op: 'dash', speed: 1500, toPoint: true, endEffects: [AREA(450, [D('$damage'), STUN('$stun')], { at: 'caster' })] }] },
    ],
  },
  {
    id: 'gorrak', name: 'Gorrak', title: 'Stonehide', primary: 'str', role: 'Tank · Disabler', color: 0xa58a6a,
    str: 24, strGain: 3.2, agi: 11, agiGain: 1.2, int: 17, intGain: 1.8, dmg: [32, 38], armor: 3, ms: 285, turnRate: 9, attackPoint: 0.5, bat: 1.8, build: TANK,
    look: { body: 'golem', h: 1.3, c1: 0x7b6a58, c2: 0x4a3f36, skin: 0x8a7a6a, glow: 0xffa040, weapon: 'fists', head: 'bare', extras: ['rocks'] },
    abilities: [
      { id: 'boulder_toss', name: 'Boulder Toss', icon: '🪨', type: 'point', castRange: 1100, cooldown: 12, manaCost: [90, 100, 110, 120],
        values: { damage: [90, 160, 230, 300], stun: [1.2, 1.5, 1.8, 2.1] }, desc: 'Hurls a boulder in a line. The first enemy hit takes {damage} magic damage and is stunned for {stun}s.',
        effects: [{ op: 'projectile', kind: 'linear', speed: 1000, range: 1100, width: 110, effects: [D('$damage'), STUN('$stun')] }] },
      { id: 'tremor', name: 'Tremor', icon: '💢', type: 'none', radius: 380, cooldown: 9, manaCost: 85, ai: 'aoe_self', farm: true,
        values: { damage: [70, 120, 170, 220], slow: [0.3, 0.35, 0.4, 0.45] }, desc: 'Slams the ground: {damage} magic damage and a {slow%} slow for 3s in a 380 radius.',
        effects: [AREA(380, [D('$damage'), SLOW('$slow', 3)], { at: 'caster' })] },
      { id: 'granite_skin', name: 'Granite Skin', icon: '⛰️', type: 'passive', values: { armor: [3, 5, 7, 9], reflect: [0.08, 0.12, 0.16, 0.2] },
        desc: 'Passively grants {armor} armor and reflects {reflect%} of attack damage taken.', passive: { stats: { armor: '$armor', reflect: '$reflect' } } },
      { id: 'avalanche', name: 'Avalanche', icon: '☄️', type: 'point', ult: true, castRange: 800, radius: 400, cooldown: [100, 90, 80], manaCost: [175, 225, 275], ai: 'aoe',
        values: { damage: [60, 90, 120], duration: 3 }, desc: 'Rocks rain on an area for {duration}s. Every 0.6s enemies take {damage} magic damage and are stunned briefly.',
        effects: [{ op: 'zone', at: 'point', radius: 400, duration: 3, interval: 0.6, effects: [D('$damage'), STUN(0.3)] }] },
    ],
  },
  {
    id: 'ysolde', name: 'Ysolde', title: 'Valkyr of Dawn', primary: 'str', role: 'Fighter · Support', color: 0xffe08a,
    str: 22, strGain: 2.9, agi: 17, agiGain: 1.8, int: 19, intGain: 2.0, dmg: [27, 33], armor: 2, ms: 305, turnRate: 12, attackPoint: 0.38, build: BRUISER,
    look: { body: 'slim', h: 1.08, c1: 0xf2e6c0, c2: 0xc79a3a, skin: 0xf0c8a0, glow: 0xfff0a0, weapon: 'spear', head: 'crown', extras: ['wings'] },
    abilities: [
      { id: 'radiant_lance', name: 'Radiant Lance', icon: '🔱', type: 'point', castRange: 800, cooldown: 8, manaCost: [90, 100, 110, 120], farm: true,
        values: { damage: [85, 150, 215, 280] }, desc: 'A lance of light pierces 800 units, dealing {damage} magic damage to every enemy in the line.',
        effects: [{ op: 'line', length: 800, width: 140, effects: [D('$damage')] }] },
      { id: 'guardians_grace', name: "Guardian's Grace", icon: '✨', type: 'unit', team: 'ally', castRange: 700, cooldown: [14, 12, 10, 8], manaCost: [70, 80, 90, 100], ai: 'protect',
        values: { shield: [120, 200, 280, 360], duration: 6 }, desc: 'Shields an ally, absorbing {shield} damage for {duration}s.',
        effects: [MOD('$duration', { shield: '$shield', name: "Guardian's Grace" })] },
      { id: 'banner_of_valor', name: 'Banner of Valor', icon: '🚩', type: 'passive', values: { dmg: [0.08, 0.12, 0.16, 0.2], armor: [1, 2, 3, 4] },
        desc: 'Aura (900): allies deal {dmg%} more attack damage and gain {armor} armor.',
        passive: { aura: { radius: 900, team: 'ally', mod: { id: 'aura_valor', name: 'Banner of Valor', stats: { dmg_pct: '$dmg', armor: '$armor' } } } } },
      { id: 'ascension', name: 'Ascension', icon: '🕊️', type: 'none', instant: true, ult: true, radius: 700, cooldown: [120, 105, 90], manaCost: [150, 175, 200], ai: 'fight',
        values: { dmg: [40, 70, 100], heal: [200, 300, 400], duration: 12 }, desc: 'Takes flight for {duration}s: +{dmg} damage, +40 move speed, unobstructed movement. Heals allies within 700 for {heal}.',
        effects: [SELF([MOD('$duration', { stats: { dmg: '$dmg', ms: 40 }, flags: ['phased'], name: 'Ascension' })]), AREA(700, [{ op: 'heal', amount: '$heal' }], { at: 'caster', team: 'ally' })] },
    ],
  },
  {
    id: 'krag', name: 'Krag', title: 'the Reaver', primary: 'str', role: 'Carry · Fighter', color: 0xd9534a,
    str: 23, strGain: 3.0, agi: 18, agiGain: 2.1, int: 13, intGain: 1.3, dmg: [28, 32], armor: 1, ms: 305, turnRate: 12, attackPoint: 0.36, bat: 1.65, build: BRUISER,
    look: { body: 'bulky', h: 1.12, c1: 0x7a2e2a, c2: 0x3a2a25, skin: 0xb9805a, glow: 0xff5030, weapon: 'axe', head: 'horns', extras: ['pauldrons'] },
    abilities: [
      { id: 'cleaving_whirl', name: 'Cleaving Whirl', icon: '🌀', type: 'none', radius: 330, cooldown: [9, 8, 7, 6], manaCost: [60, 65, 70, 75], ai: 'aoe_self', farm: true,
        values: { damage: [90, 140, 190, 240] }, desc: 'Spins his axe, dealing {damage} physical damage to enemies within 330.',
        effects: [AREA(330, [D('$damage', 'physical')], { at: 'caster' })] },
      { id: 'blood_frenzy', name: 'Blood Frenzy', icon: '🩸', type: 'none', instant: true, cooldown: 20, manaCost: 50, ai: 'fight',
        values: { ias: [40, 60, 80, 100], lifesteal: [0.1, 0.15, 0.2, 0.25], duration: 8 }, desc: 'For {duration}s gain {ias} attack speed and {lifesteal%} lifesteal.',
        effects: [SELF([MOD('$duration', { stats: { ias: '$ias', lifesteal: '$lifesteal' }, name: 'Blood Frenzy' })])] },
      { id: 'executioners_edge', name: "Executioner's Edge", icon: '🪓', type: 'passive', values: { chance: 0.2, mult: [1.5, 1.75, 2.0, 2.25] },
        desc: '{chance%} chance to critically strike for {mult}x damage.', passive: { crit: { chance: '$chance', mult: '$mult' } } },
      { id: 'reavers_verdict', name: "Reaver's Verdict", icon: '💀', type: 'unit', team: 'enemy', ult: true, castRange: 250, cooldown: [75, 65, 55], manaCost: [120, 160, 200], ai: 'execute',
        values: { threshold: [300, 450, 600], damage: [200, 275, 350] }, desc: 'Instantly slays an enemy hero below {threshold} health (cooldown resets). Otherwise deals {damage} pure damage.',
        effects: [{ op: 'execute', threshold: '$threshold', damage: '$damage' }] },
    ],
  },
  {
    id: 'thalgrim', name: 'Thalgrim', title: 'Tide Caller', primary: 'str', role: 'Initiator · Disabler', color: 0x4aa3c9,
    str: 24, strGain: 3.1, agi: 13, agiGain: 1.4, int: 18, intGain: 1.9, dmg: [29, 35], armor: 2, ms: 290, turnRate: 10, attackPoint: 0.45, build: TANK,
    look: { body: 'bulky', h: 1.18, c1: 0x2d6f8a, c2: 0x1d3f55, skin: 0x7fb7a8, glow: 0x60e0ff, weapon: 'anchor', head: 'hood', extras: ['fins'] },
    abilities: [
      { id: 'anchor_haul', name: 'Anchor Haul', icon: '⚓', type: 'point', castRange: [900, 1000, 1100, 1200], cooldown: [14, 13, 12, 11], manaCost: 110,
        values: { damage: [90, 160, 230, 300], range: [900, 1000, 1100, 1200] }, desc: 'Throws an anchor up to {range} units. The first enemy hit takes {damage} magic damage and is hauled to Thalgrim.',
        effects: [{ op: 'projectile', kind: 'linear', speed: 1450, range: '$range', width: 100, effects: [D('$damage'), { op: 'pull', speed: 1500, gap: 130 }, STUN(0.5)] }] },
      { id: 'riptide', name: 'Riptide', icon: '🌊', type: 'none', radius: 420, cooldown: 10, manaCost: [80, 90, 100, 110], ai: 'aoe_self', farm: true,
        values: { damage: [80, 130, 180, 230], armor: [3, 4, 5, 6] }, desc: 'A surge of water deals {damage} magic damage within 420 and reduces armor by {armor} for 5s.',
        effects: [AREA(420, [D('$damage'), MOD(5, { stats: { armor: '-$armor' }, debuff: true, name: 'Riptide' })], { at: 'caster' })] },
      { id: 'kraken_hide', name: 'Kraken Hide', icon: '🐙', type: 'passive', values: { mr: [0.1, 0.15, 0.2, 0.25], hp: [80, 160, 240, 320] },
        desc: 'Passively grants {mr%} magic resistance and {hp} health.', passive: { stats: { mr: '$mr', hp: '$hp' } } },
      { id: 'tsunami', name: 'Tsunami', icon: '🌪️', type: 'point', ult: true, castRange: 1600, cooldown: [120, 110, 100], manaCost: [200, 250, 300], ai: 'aoe',
        values: { damage: [200, 290, 380], stun: [1.2, 1.5, 1.8] }, desc: 'A 600-wide wave rolls 1600 units, dealing {damage} magic damage, knocking enemies back and stunning for {stun}s.',
        effects: [{ op: 'projectile', kind: 'linear', speed: 900, range: 1600, width: 300, pierce: true, shape: 'wave', effects: [D('$damage'), { op: 'knockback', distance: 250, duration: 0.35 }, STUN('$stun')] }] },
    ],
  },
  {
    id: 'morvane', name: 'Morvane', title: 'Grave Sovereign', primary: 'str', role: 'Fighter · Summoner', color: 0x7ad66a,
    str: 22, strGain: 2.9, agi: 15, agiGain: 1.6, int: 18, intGain: 1.8, dmg: [30, 34], armor: 2, ms: 295, turnRate: 11, attackPoint: 0.42, build: BRUISER,
    look: { body: 'bulky', h: 1.15, c1: 0x30463a, c2: 0x1a2420, skin: 0xc8d2c0, glow: 0x70ff70, weapon: 'greatsword', head: 'crown', extras: ['cape'] },
    abilities: [
      { id: 'soul_rend', name: 'Soul Rend', icon: '👻', type: 'unit', team: 'enemy', castRange: 550, cooldown: [8, 7, 6, 5], manaCost: [75, 85, 95, 105],
        values: { damage: [80, 140, 200, 260], heal: [50, 90, 130, 170] }, desc: 'Tears at an enemy soul for {damage} magic damage and heals Morvane for {heal}.',
        effects: [D('$damage'), SELF([{ op: 'heal', amount: '$heal' }])] },
      { id: 'grave_chill', name: 'Grave Chill', icon: '🥶', type: 'none', instant: true, radius: 350, cooldown: 16, manaCost: [80, 90, 100, 110], ai: 'fight', farm: true,
        values: { dps: [30, 44, 58, 72], slow: [0.12, 0.16, 0.2, 0.24], duration: 6 }, desc: 'For {duration}s a deathly chill follows Morvane: {dps} magic damage per second and a {slow%} slow within 350.',
        effects: [{ op: 'zone', follow: true, radius: 350, duration: 6, interval: 0.5, effects: [D(c => c.v.dps * 0.5), SLOW('$slow', 1)] }] },
      { id: 'deathless_hunger', name: 'Deathless Hunger', icon: '🧛', type: 'passive', values: { lifesteal: [0.1, 0.15, 0.2, 0.25] },
        desc: 'Attacks heal for {lifesteal%} of damage dealt.', passive: { stats: { lifesteal: '$lifesteal' } } },
      { id: 'army_of_the_buried', name: 'Army of the Buried', icon: '☠️', type: 'none', ult: true, cooldown: [110, 100, 90], manaCost: [150, 200, 250], ai: 'fight',
        values: { count: [3, 4, 5], duration: 35, scale: [1, 1.35, 1.7] }, desc: 'Raises {count} Buried Legionnaires that fight for {duration}s.',
        effects: [{ op: 'summon', unit: 's_skeleton', count: '$count', duration: '$duration', scale: '$scale' }] },
    ],
  },
  {
    id: 'pyrrhos', name: 'Pyrrhos', title: 'Ember Titan', primary: 'str', role: 'Initiator · Nuker', color: 0xff8a3a,
    str: 23, strGain: 3.0, agi: 14, agiGain: 1.5, int: 20, intGain: 2.1, dmg: [29, 35], armor: 2, ms: 300, turnRate: 10, attackPoint: 0.44, build: TANK,
    look: { body: 'golem', h: 1.25, c1: 0x3a2a26, c2: 0x8a3a1a, skin: 0x4a3530, glow: 0xff7020, weapon: 'fists', head: 'horns', extras: ['flames'] },
    abilities: [
      { id: 'magma_fist', name: 'Magma Fist', icon: '👊', type: 'unit', team: 'enemy', castRange: 650, cooldown: [13, 12, 11, 10], manaCost: [80, 90, 100, 110], ai: 'gapclose',
        values: { damage: [80, 140, 200, 260], stun: [0.8, 1.0, 1.2, 1.4] }, desc: 'Charges an enemy, dealing {damage} magic damage and stunning for {stun}s on impact.',
        effects: [{ op: 'dash', speed: 1500, toTarget: true, endEffects: [D('$damage'), STUN('$stun')] }] },
      { id: 'molten_armor', name: 'Molten Armor', icon: '🔥', type: 'none', instant: true, radius: 300, cooldown: 18, manaCost: [80, 90, 100, 110], ai: 'fight', farm: true,
        values: { shield: [100, 170, 240, 310], dps: [20, 30, 40, 50], duration: 8 }, desc: 'A molten shell absorbs {shield} damage for {duration}s and burns enemies within 300 for {dps} per second.',
        effects: [SELF([MOD('$duration', { shield: '$shield', name: 'Molten Armor' })]), { op: 'zone', follow: true, radius: 300, duration: 8, interval: 0.5, effects: [D(c => c.v.dps * 0.5)] }] },
      { id: 'cinder_strikes', name: 'Cinder Strikes', icon: '♨️', type: 'passive', values: { dps: [8, 14, 20, 26] },
        desc: 'Attacks ignite the target for {dps} magic damage per second for 3s.',
        passive: { onHit: { chance: 1, effects: [MOD(3, { dps: '$dps', debuff: true, name: 'Cinders' })] } } },
      { id: 'eruption', name: 'Eruption', icon: '🌋', type: 'point', ult: true, castRange: 900, radius: 425, cooldown: [110, 100, 90], manaCost: [200, 275, 350], ai: 'aoe',
        values: { damage: [250, 375, 500], stun: [1.5, 1.75, 2.0], burn: [40, 60, 80] }, desc: 'After 1.1s the ground erupts: {damage} magic damage and a {stun}s stun in 425 radius, then burns for {burn}/s for 4s.',
        effects: [{ op: 'delay', time: 1.1, radius: 425, effects: [AREA(425, [D('$damage'), STUN('$stun')], { at: 'point' }), { op: 'zone', at: 'point', radius: 425, duration: 4, interval: 0.5, effects: [D(c => c.v.burn * 0.5)] }] }] },
    ],
  },
  // ============================== AGILITY ==============================
  {
    id: 'sylvara', name: 'Sylvara', title: 'Swiftarrow', primary: 'agi', role: 'Carry · Ranged', color: 0x7fd67a,
    str: 17, strGain: 1.9, agi: 24, agiGain: 3.0, int: 16, intGain: 1.6, dmg: [22, 28], armor: 0, ms: 295, turnRate: 13, attackPoint: 0.4, range: 625, projSpeed: 1250, build: AGI_RANGED,
    look: { body: 'slim', h: 1.05, c1: 0x3f7a4a, c2: 0x6a4a2a, skin: 0xf0c8a0, glow: 0xa0ff80, weapon: 'bow', head: 'hood', extras: ['quiver', 'cape'] },
    abilities: [
      { id: 'piercing_shot', name: 'Piercing Shot', icon: '🏹', type: 'point', castRange: 1500, cooldown: [9, 8, 7, 6], manaCost: [80, 90, 100, 110], farm: true,
        values: { damage: [90, 160, 230, 300] }, desc: 'Looses an arrow that pierces 1500 units, dealing {damage} magic damage to every enemy in its path.',
        effects: [{ op: 'projectile', kind: 'linear', speed: 1800, range: 1500, width: 90, pierce: true, shape: 'arrow', effects: [D('$damage')] }] },
      { id: 'hunters_mark', name: "Hunter's Mark", icon: '🎯', type: 'unit', team: 'enemy', castRange: 900, castPoint: 0.15, cooldown: 14, manaCost: 50,
        values: { armor: [3, 5, 7, 9], duration: 8 }, desc: 'Marks an enemy for {duration}s: -{armor} armor and it is revealed even when invisible.',
        effects: [MOD('$duration', { stats: { armor: '-$armor' }, flags: ['revealed'], debuff: true, name: "Hunter's Mark" })] },
      { id: 'deadeye', name: 'Deadeye', icon: '👁️', type: 'passive', values: { range: [40, 80, 120, 160], dmg: [6, 12, 18, 24] },
        desc: 'Passively grants {range} attack range and {dmg} attack damage.', passive: { stats: { range: '$range', dmg: '$dmg' } } },
      { id: 'arrow_storm', name: 'Arrow Storm', icon: '🌧️', type: 'point', ult: true, castRange: 1100, radius: 450, cooldown: [90, 80, 70], manaCost: [150, 200, 250], ai: 'aoe',
        values: { damage: [35, 50, 65], slow: 0.3, duration: 4 }, desc: 'Arrows rain on a 450 radius for {duration}s: {damage} magic damage every 0.5s and a {slow%} slow.',
        effects: [{ op: 'zone', at: 'point', radius: 450, duration: 4, interval: 0.5, effects: [D('$damage'), SLOW('$slow', 1)] }] },
    ],
  },
  {
    id: 'kaelis', name: 'Kaelis', title: 'Shadow Dancer', primary: 'agi', role: 'Assassin · Carry', color: 0xb080ff,
    str: 18, strGain: 2.0, agi: 25, agiGain: 3.1, int: 15, intGain: 1.5, dmg: [25, 29], armor: 1, ms: 310, turnRate: 14, attackPoint: 0.3, bat: 1.6, build: AGI_MELEE,
    look: { body: 'slim', h: 1.02, c1: 0x2a2440, c2: 0x5a3a8a, skin: 0xd0b0a0, glow: 0xc080ff, weapon: 'daggers', head: 'mask', extras: ['scarf'] },
    abilities: [
      { id: 'shadow_step', name: 'Shadow Step', icon: '🌑', type: 'unit', team: 'enemy', castRange: [600, 700, 800, 900], castPoint: 0.15, cooldown: [12, 10, 8, 6], manaCost: 60, ai: 'gapclose',
        values: { damage: [60, 100, 140, 180], slow: 0.4 }, desc: 'Teleports behind an enemy, dealing {damage} magic damage and slowing by {slow%} for 2s.',
        effects: [{ op: 'blink', behindTarget: true }, D('$damage'), SLOW('$slow', 2)] },
      { id: 'smoke_veil', name: 'Smoke Veil', icon: '💨', type: 'none', instant: true, cooldown: [20, 18, 16, 14], manaCost: 70, ai: 'escape',
        values: { duration: [5, 6, 7, 8], ms: 0.2 }, desc: 'Vanish for {duration}s (invisible, +{ms%} move speed). Attacking or casting breaks the veil.',
        effects: [SELF([MOD('$duration', { flags: ['invis'], stats: { ms_pct: '$ms' }, name: 'Smoke Veil' })])] },
      { id: 'twin_fangs', name: 'Twin Fangs', icon: '🗡️', type: 'passive', values: { chance: [0.18, 0.22, 0.26, 0.3], mult: 2.0 },
        desc: '{chance%} chance to critically strike for {mult}x damage.', passive: { crit: { chance: '$chance', mult: '$mult' } } },
      { id: 'thousand_cuts', name: 'Thousand Cuts', icon: '⚔️', type: 'unit', team: 'enemy', ult: true, castRange: 400, cooldown: [110, 100, 90], manaCost: [150, 200, 250], ai: 'ult',
        values: { count: [5, 7, 9], bonus: [30, 40, 50] }, desc: 'Becomes untouchable and strikes {count} times among enemies within 450, each hit dealing attack damage +{bonus}.',
        effects: [{ op: 'multistrike', count: '$count', interval: 0.3, radius: 450, bonus: '$bonus' }] },
    ],
  },
  {
    id: 'rhazik', name: 'Rhazik', title: 'the Sandstrider', primary: 'agi', role: 'Initiator · Carry', color: 0xe0c070,
    str: 20, strGain: 2.4, agi: 22, agiGain: 2.7, int: 15, intGain: 1.5, dmg: [26, 30], armor: 2, ms: 300, turnRate: 12, attackPoint: 0.38, build: AGI_MELEE,
    look: { body: 'beast', h: 1.05, c1: 0x9a7a3a, c2: 0x5a4020, skin: 0xb89a5a, glow: 0xffe070, weapon: 'claws', head: 'horns', extras: ['tail'] },
    abilities: [
      { id: 'burrow_strike', name: 'Burrow Strike', icon: '🦂', type: 'point', castRange: [500, 600, 700, 800], castPoint: 0.2, cooldown: [13, 12, 11, 10], manaCost: [90, 95, 100, 105], ai: 'gapclose',
        values: { damage: [70, 120, 170, 220], stun: [1.0, 1.2, 1.4, 1.6], range: [500, 600, 700, 800] }, desc: 'Burrows up to {range} units, dealing {damage} magic damage and stunning enemies passed through for {stun}s.',
        effects: [{ op: 'dash', speed: 1800, toPoint: true, width: 130, effects: [D('$damage'), STUN('$stun')] }] },
      { id: 'sandstorm', name: 'Sandstorm', icon: '🏜️', type: 'none', instant: true, radius: 425, cooldown: [22, 20, 18, 16], manaCost: 70, ai: 'fight', farm: true,
        values: { dps: [24, 36, 48, 60], miss: [0.25, 0.35, 0.45, 0.55], duration: 6 }, desc: 'For {duration}s a sandstorm follows Rhazik: {dps} magic damage per second and enemies inside miss {miss%} of attacks.',
        effects: [{ op: 'zone', follow: true, radius: 425, duration: 6, interval: 0.5, effects: [D(c => c.v.dps * 0.5), MOD(1, { stats: { miss: '$miss' }, debuff: true, name: 'Blinded' })] }] },
      { id: 'venom_sting', name: 'Venom Sting', icon: '🧪', type: 'passive', values: { dps: [6, 10, 14, 18], slow: [0.08, 0.12, 0.16, 0.2] },
        desc: 'Attacks poison for {dps} magic damage per second and slow by {slow%} for 3s.',
        passive: { onHit: { chance: 1, effects: [MOD(3, { dps: '$dps', stats: { ms_pct: '-$slow' }, debuff: true, name: 'Venom' })] } } },
      { id: 'dune_tomb', name: 'Dune Tomb', icon: '⏳', type: 'unit', team: 'enemy', ult: true, castRange: 600, cooldown: [90, 80, 70], manaCost: [150, 175, 200], ai: 'ult',
        values: { root: [2.0, 2.5, 3.0], dps: [70, 100, 130], armor: [4, 6, 8] }, desc: 'Entombs an enemy for {root}s: rooted, {dps} magic damage per second and -{armor} armor.',
        effects: [MOD('$root', { flags: ['root'], dps: '$dps', stats: { armor: '-$armor' }, debuff: true, name: 'Dune Tomb' })] },
    ],
  },
  {
    id: 'vexa', name: 'Vexa', title: 'Storm Gunner', primary: 'agi', role: 'Carry · Nuker', color: 0x5ad0ff,
    str: 17, strGain: 1.8, agi: 23, agiGain: 2.9, int: 18, intGain: 1.9, dmg: [23, 29], armor: 0, ms: 295, turnRate: 12, attackPoint: 0.35, range: 575, projSpeed: 1600, build: AGI_RANGED,
    look: { body: 'slim', h: 1.0, c1: 0x35506a, c2: 0xc9a23a, skin: 0xe8b890, glow: 0x60d0ff, weapon: 'gun', head: 'hat', extras: ['backpack'] },
    abilities: [
      { id: 'scatter_blast', name: 'Scatter Blast', icon: '💥', type: 'point', castRange: 550, castPoint: 0.25, cooldown: [9, 8, 7, 6], manaCost: [75, 85, 95, 105], farm: true,
        values: { damage: [80, 135, 190, 245], slow: 0.35 }, desc: 'Fires a 50° cone (550 range): {damage} magic damage and a {slow%} slow for 2.5s.',
        effects: [{ op: 'cone', range: 550, angle: 50, effects: [D('$damage'), SLOW('$slow', 2.5)] }] },
      { id: 'rocket_jump', name: 'Rocket Jump', icon: '🚀', type: 'point', castRange: [500, 600, 700, 800], castPoint: 0.1, cooldown: [16, 14, 12, 10], manaCost: 70, ai: 'escape',
        values: { damage: [50, 90, 130, 170], range: [500, 600, 700, 800] }, desc: 'Blasts herself up to {range} units away, dealing {damage} magic damage within 250 of the launch point.',
        effects: [AREA(250, [D('$damage')], { at: 'caster' }), { op: 'dash', speed: 1700, toPoint: true, fly: true }] },
      { id: 'overcharge', name: 'Overcharge', icon: '⚡', type: 'passive', values: { chance: 0.25, damage: [40, 60, 80, 100] },
        desc: '{chance%} chance on attack to release chain lightning: {damage} magic damage bouncing to 3 enemies.',
        passive: { onHit: { chance: '$chance', effects: [{ op: 'chain', bounces: 3, range: 500, effects: [D('$damage')] }] } } },
      { id: 'orbital_lance', name: 'Orbital Lance', icon: '🛰️', type: 'point', ult: true, castRange: 2500, radius: 350, cooldown: [100, 85, 70], manaCost: [175, 250, 325], ai: 'aoe',
        values: { damage: [300, 450, 600], stun: 1.0 }, desc: 'Calls a strike from the sky up to 2500 units away. After 1.6s it deals {damage} magic damage and stuns for {stun}s in 350 radius.',
        effects: [{ op: 'delay', time: 1.6, radius: 350, effects: [AREA(350, [D('$damage'), STUN('$stun')], { at: 'point' })] }] },
    ],
  },
  {
    id: 'fenrik', name: 'Fenrik', title: 'Moonfang', primary: 'agi', role: 'Carry · Pusher', color: 0xa0b4d0,
    str: 21, strGain: 2.5, agi: 22, agiGain: 2.8, int: 14, intGain: 1.4, dmg: [27, 31], armor: 1, ms: 310, turnRate: 13, attackPoint: 0.33, bat: 1.65, build: AGI_MELEE,
    look: { body: 'beast', h: 1.12, c1: 0x5a6478, c2: 0x2a3040, skin: 0x8a94a8, glow: 0xa0c8ff, weapon: 'claws', head: 'wolf', extras: ['tail'] },
    abilities: [
      { id: 'pounce', name: 'Pounce', icon: '🐺', type: 'point', castRange: 700, castPoint: 0.15, cooldown: [11, 10, 9, 8], manaCost: 70, ai: 'gapclose',
        values: { damage: [70, 120, 170, 220], slow: 0.4 }, desc: 'Leaps up to 700 units. The first enemy struck takes {damage} physical damage and is slowed by {slow%} for 2.5s.',
        effects: [{ op: 'dash', speed: 1500, toPoint: true, width: 120, stopOnHit: true, effects: [D('$damage', 'physical'), SLOW('$slow', 2.5)] }] },
      { id: 'howl', name: 'Howl', icon: '🌕', type: 'none', instant: true, radius: 900, cooldown: [24, 22, 20, 18], manaCost: 60, ai: 'fight',
        values: { dmg: [0.1, 0.15, 0.2, 0.25], ms: 0.1, duration: 8 }, desc: 'Allies within 900 gain {dmg%} attack damage and {ms%} move speed for {duration}s.',
        effects: [AREA(900, [MOD('$duration', { stats: { dmg_pct: '$dmg', ms_pct: '$ms' }, name: 'Howl' })], { at: 'caster', team: 'ally' })] },
      { id: 'feral_instinct', name: 'Feral Instinct', icon: '🐾', type: 'passive', values: { ias: [10, 20, 30, 40], regen: [2, 3, 4, 5] },
        desc: 'Passively grants {ias} attack speed and {regen} health regeneration.', passive: { stats: { ias: '$ias', hp_regen: '$regen' } } },
      { id: 'lunar_frenzy', name: 'Lunar Frenzy', icon: '🌙', type: 'none', instant: true, ult: true, cooldown: [100, 90, 80], manaCost: [100, 125, 150], ai: 'fight',
        values: { ms: [60, 80, 100], ias: [50, 80, 110], lifesteal: [0.15, 0.2, 0.25], cleave: [0.3, 0.4, 0.5], duration: 15 }, desc: 'For {duration}s: +{ms} move speed, +{ias} attack speed, {lifesteal%} lifesteal and {cleave%} cleave.',
        effects: [SELF([MOD('$duration', { stats: { ms: '$ms', ias: '$ias', lifesteal: '$lifesteal', cleave: '$cleave' }, name: 'Lunar Frenzy' })])] },
    ],
  },
  {
    id: 'zephyra', name: 'Zephyra', title: 'Wind Duelist', primary: 'agi', role: 'Carry · Escape', color: 0x9af0e0,
    str: 19, strGain: 2.1, agi: 23, agiGain: 2.9, int: 17, intGain: 1.7, dmg: [25, 29], armor: 1, ms: 315, turnRate: 15, attackPoint: 0.3, bat: 1.6, build: AGI_MELEE,
    look: { body: 'slim', h: 1.04, c1: 0xd0f0e8, c2: 0x3a8a80, skin: 0xf0d0b0, glow: 0x90ffe8, weapon: 'sword', head: 'bare', extras: ['scarf', 'ponytail'] },
    abilities: [
      { id: 'gale_slash', name: 'Gale Slash', icon: '🍃', type: 'point', castRange: 900, castPoint: 0.2, cooldown: [8, 7, 6, 5], manaCost: [70, 75, 80, 85], farm: true,
        values: { damage: [80, 130, 180, 230] }, desc: 'Sends a blade of wind 900 units, dealing {damage} magic damage to all enemies it passes.',
        effects: [{ op: 'projectile', kind: 'linear', speed: 1300, range: 900, width: 130, pierce: true, shape: 'crescent', effects: [D('$damage')] }] },
      { id: 'updraft', name: 'Updraft', icon: '🌬️', type: 'point', castRange: 700, radius: 275, cooldown: [14, 13, 12, 11], manaCost: [90, 100, 110, 120], ai: 'aoe',
        values: { damage: [50, 90, 130, 170], stun: [1.0, 1.2, 1.4, 1.6] }, desc: 'After 0.4s a column of wind launches enemies in a 275 radius: {damage} magic damage, stunned for {stun}s.',
        effects: [{ op: 'delay', time: 0.4, radius: 275, effects: [AREA(275, [D('$damage'), STUN('$stun')], { at: 'point' })] }] },
      { id: 'featherstep', name: 'Featherstep', icon: '🪶', type: 'passive', values: { evasion: [0.12, 0.18, 0.24, 0.3], ms: [10, 15, 20, 25] },
        desc: 'Passively grants {evasion%} evasion and {ms} move speed.', passive: { stats: { evasion: '$evasion', ms: '$ms' } } },
      { id: 'eye_of_the_storm', name: 'Eye of the Storm', icon: '🌪️', type: 'none', instant: true, ult: true, radius: 500, cooldown: [100, 90, 80], manaCost: [150, 200, 250], ai: 'fight',
        values: { dps: [60, 90, 120], ias: [40, 70, 100], duration: 7 }, desc: 'For {duration}s a storm surrounds Zephyra: {dps} magic damage per second and a 25% slow within 500, and she gains {ias} attack speed.',
        effects: [SELF([MOD('$duration', { stats: { ias: '$ias' }, name: 'Eye of the Storm' })]), { op: 'zone', follow: true, radius: 500, duration: 7, interval: 0.5, effects: [D(c => c.v.dps * 0.5), SLOW(0.25, 1)] }] },
    ],
  },
  {
    id: 'ixchel', name: 'Ixchel', title: 'Jade Serpent', primary: 'agi', role: 'Carry · Disabler', color: 0x40d0a0,
    str: 18, strGain: 2.0, agi: 22, agiGain: 2.8, int: 18, intGain: 1.9, dmg: [22, 28], armor: 1, ms: 290, turnRate: 11, attackPoint: 0.42, range: 550, projSpeed: 1100, build: AGI_RANGED,
    look: { body: 'naga', h: 1.12, c1: 0x1f8a6a, c2: 0xd0b040, skin: 0x60c090, glow: 0x60ffb0, weapon: 'staff', head: 'crest', extras: ['tail'] },
    abilities: [
      { id: 'venom_spit', name: 'Venom Spit', icon: '🐍', type: 'unit', team: 'enemy', castRange: 700, cooldown: [9, 8, 7, 6], manaCost: [70, 80, 90, 100],
        values: { damage: [40, 60, 80, 100], dps: [15, 25, 35, 45], slow: [0.2, 0.25, 0.3, 0.35] }, desc: 'Spits venom: {damage} magic damage, then {dps} per second and a {slow%} slow for 5s.',
        effects: [{ op: 'projectile', kind: 'homing', speed: 1100, effects: [D('$damage'), MOD(5, { dps: '$dps', stats: { ms_pct: '-$slow' }, debuff: true, name: 'Venom Spit' })] }] },
      { id: 'coil', name: 'Coil', icon: '➰', type: 'unit', team: 'enemy', castRange: 600, cooldown: [14, 13, 12, 11], manaCost: [90, 100, 110, 120],
        values: { root: [1.5, 1.8, 2.1, 2.4], damage: [60, 100, 140, 180] }, desc: 'Constricts an enemy: rooted for {root}s and {damage} magic damage.',
        effects: [D('$damage'), ROOT('$root')] },
      { id: 'split_fangs', name: 'Split Fangs', icon: '🔀', type: 'passive', values: { shots: [1, 2, 2, 3], mult: [0.5, 0.5, 0.65, 0.65] },
        desc: 'Attacks also strike {shots} extra enemies in range for {mult%} damage.', passive: { stats: { multishot: '$shots', multishot_mult: '$mult' } } },
      { id: 'petrifying_gaze', name: 'Petrifying Gaze', icon: '🗿', type: 'point', ult: true, castRange: 600, cooldown: [110, 100, 90], manaCost: [150, 225, 300], ai: 'aoe',
        values: { damage: [100, 175, 250], stun: [1.8, 2.3, 2.8], amp: [0.15, 0.2, 0.25] }, desc: 'A 70° cone (650 range) turns enemies to stone: {damage} magic damage, stunned {stun}s and they take {amp%} more damage for 5s.',
        effects: [{ op: 'cone', range: 650, angle: 70, effects: [D('$damage'), STUN('$stun'), MOD(5, { stats: { dmg_taken: '$amp' }, debuff: true, name: 'Petrified' })] }] },
    ],
  },
  // ============================== INTELLIGENCE ==============================
  {
    id: 'lumen', name: 'Lumen', title: 'Arch-Solarist', primary: 'int', role: 'Nuker · Support', color: 0xffe060,
    str: 17, strGain: 1.8, agi: 15, agiGain: 1.5, int: 25, intGain: 3.2, dmg: [21, 27], armor: 0, ms: 295, turnRate: 11, attackPoint: 0.45, range: 600, projSpeed: 1100, build: NUKER,
    look: { body: 'robe', h: 1.06, c1: 0xf5f0dc, c2: 0xd9a520, skin: 0xe8c09a, glow: 0xffe060, weapon: 'staff', head: 'halo', extras: ['cape'] },
    abilities: [
      { id: 'sunflare', name: 'Sunflare', icon: '☀️', type: 'point', castRange: 850, radius: 250, cooldown: [7, 6.5, 6, 5.5], manaCost: [90, 105, 120, 135], ai: 'aoe', farm: true,
        values: { damage: [100, 170, 240, 310] }, desc: 'After 0.5s a flare detonates in a 250 radius for {damage} magic damage.',
        effects: [{ op: 'delay', time: 0.5, radius: 250, effects: [AREA(250, [D('$damage')], { at: 'point' })] }] },
      { id: 'blinding_light', name: 'Blinding Light', icon: '🔆', type: 'point', castRange: 600, castPoint: 0.2, cooldown: [16, 15, 14, 13], manaCost: [80, 90, 100, 110],
        values: { damage: [40, 70, 100, 130], miss: [0.4, 0.5, 0.6, 0.7] }, desc: 'A 60° cone (600 range) deals {damage} magic damage, knocks enemies back and makes them miss {miss%} of attacks for 4s.',
        effects: [{ op: 'cone', range: 600, angle: 60, effects: [D('$damage'), { op: 'knockback', distance: 300, duration: 0.3 }, MOD(4, { stats: { miss: '$miss' }, debuff: true, name: 'Blinded' })] }] },
      { id: 'radiant_ward', name: 'Radiant Ward', icon: '💛', type: 'unit', team: 'ally', castRange: 800, castPoint: 0.2, cooldown: [16, 14, 12, 10], manaCost: [80, 90, 100, 110], ai: 'heal',
        values: { hps: [20, 30, 40, 50], ms: 0.12, duration: 6 }, desc: 'Blesses an ally for {duration}s: {hps} health per second and {ms%} move speed.',
        effects: [MOD('$duration', { hps: '$hps', stats: { ms_pct: '$ms' }, name: 'Radiant Ward' })] },
      { id: 'solar_cataclysm', name: 'Solar Cataclysm', icon: '🌞', type: 'none', ult: true, radius: 900, cooldown: [120, 110, 100], manaCost: [200, 300, 400], ai: 'aoe_self',
        values: { damage: [70, 100, 130], duration: 4 }, desc: 'CHANNELED {duration}s. Every 0.4s two sunbeams strike random enemies within 900 for {damage} magic damage in a small area.',
        channel: { duration: 4, interval: 0.4, effects: [{ op: 'randomEnemies', radius: 900, count: 2, effects: [AREA(175, [D('$damage')], { at: 'target' })] }] }, effects: [] },
    ],
  },
  {
    id: 'morwen', name: 'Morwen', title: 'Frostweaver', primary: 'int', role: 'Nuker · Disabler', color: 0x9ad8ff,
    str: 16, strGain: 1.7, agi: 16, agiGain: 1.6, int: 24, intGain: 3.1, dmg: [20, 26], armor: 0, ms: 290, turnRate: 11, attackPoint: 0.45, range: 600, projSpeed: 1000, build: NUKER,
    look: { body: 'robe', h: 1.04, c1: 0x3a6a9a, c2: 0xd0eaff, skin: 0xe0d0d8, glow: 0x9ae0ff, weapon: 'staff', head: 'crown', extras: ['shards'] },
    abilities: [
      { id: 'frost_bolt', name: 'Frost Bolt', icon: '❄️', type: 'unit', team: 'enemy', castRange: 700, cooldown: [9, 8, 7, 6], manaCost: [85, 95, 105, 115],
        values: { damage: [90, 150, 210, 270], slow: 0.4 }, desc: 'A bolt of ice deals {damage} magic damage and slows move speed by {slow%} and attack speed by 30 for 3s.',
        effects: [{ op: 'projectile', kind: 'homing', speed: 1100, effects: [D('$damage'), SLOW('$slow', 3, { ias: -30 })] }] },
      { id: 'glacial_prison', name: 'Glacial Prison', icon: '🧊', type: 'point', castRange: 800, radius: 275, cooldown: [15, 14, 13, 12], manaCost: [100, 110, 120, 130], ai: 'aoe',
        values: { damage: [50, 80, 110, 140], root: [1.5, 2.0, 2.5, 3.0] }, desc: 'After 0.6s ice erupts in a 275 radius: {damage} magic damage and rooted for {root}s.',
        effects: [{ op: 'delay', time: 0.6, radius: 275, effects: [AREA(275, [D('$damage'), ROOT('$root')], { at: 'point' })] }] },
      { id: 'rime_aura', name: 'Rime Aura', icon: '💠', type: 'passive', values: { regen: [1, 1.5, 2, 2.5] },
        desc: 'Aura (1200): allies gain {regen} mana regeneration.', passive: { aura: { radius: 1200, team: 'ally', mod: { id: 'aura_rime', name: 'Rime Aura', stats: { mana_regen: '$regen' } } } } },
      { id: 'absolute_zero', name: 'Absolute Zero', icon: '🌨️', type: 'point', ult: true, castRange: 900, radius: 550, cooldown: [130, 115, 100], manaCost: [250, 350, 450], ai: 'aoe',
        values: { damage: [35, 50, 65], burst: [150, 225, 300], duration: 5 }, desc: 'A blizzard rages in a 550 radius for {duration}s: {damage} magic damage every 0.5s, 35% slow. It ends in a burst of {burst} damage and a 1.5s freeze.',
        effects: [{ op: 'zone', at: 'point', radius: 550, duration: 5, interval: 0.5, effects: [D('$damage'), SLOW(0.35, 1, { ias: -40 })], endEffects: [AREA(550, [D('$burst'), STUN(1.5)], { at: 'point' })] }] },
    ],
  },
  {
    id: 'zarok', name: 'Zarok', title: 'Void Warlock', primary: 'int', role: 'Initiator · Nuker', color: 0xc060ff,
    str: 18, strGain: 1.9, agi: 14, agiGain: 1.4, int: 24, intGain: 3.0, dmg: [22, 28], armor: 1, ms: 295, turnRate: 11, attackPoint: 0.42, range: 575, projSpeed: 1000, build: NUKER,
    look: { body: 'robe', h: 1.1, c1: 0x2a1a40, c2: 0x7a30c0, skin: 0x9080b0, glow: 0xc060ff, weapon: 'orb', head: 'horns', extras: ['cape'] },
    abilities: [
      { id: 'void_bolt', name: 'Void Bolt', icon: '🔮', type: 'point', castRange: 1100, cooldown: [12, 11, 10, 9], manaCost: [95, 105, 115, 125],
        values: { damage: [90, 150, 210, 270], stun: [1.2, 1.5, 1.8, 2.1] }, desc: 'Fires a bolt 1100 units. The first enemy hit takes {damage} magic damage and is stunned for {stun}s.',
        effects: [{ op: 'projectile', kind: 'linear', speed: 1200, range: 1100, width: 100, effects: [D('$damage'), STUN('$stun')] }] },
      { id: 'rift_walk', name: 'Rift Walk', icon: '🌀', type: 'point', castRange: [650, 800, 950, 1100], castPoint: 0.15, cooldown: [14, 12, 10, 8], manaCost: 50, ai: 'escape',
        values: { range: [650, 800, 950, 1100] }, desc: 'Teleports up to {range} units.', effects: [{ op: 'blink' }] },
      { id: 'mana_siphon', name: 'Mana Siphon', icon: '💧', type: 'passive', values: { burn: [16, 24, 32, 40], damage: [10, 16, 22, 28] },
        desc: 'Attacks burn {burn} mana, restore it to Zarok and deal {damage} bonus magic damage.',
        passive: { onHit: { chance: 1, effects: [{ op: 'mana', amount: '-$burn' }, D('$damage'), SELF([{ op: 'mana', amount: '$burn' }])] } } },
      { id: 'singularity', name: 'Singularity', icon: '🕳️', type: 'point', ult: true, castRange: 700, radius: 420, cooldown: [140, 125, 110], manaCost: [250, 350, 450], ai: 'aoe',
        values: { root: [1.6, 2.0, 2.4], damage: [30, 45, 60] }, desc: 'Tears open a singularity: enemies within 420 are dragged to its centre, rooted for {root}s and take {damage} magic damage every 0.4s for 2.4s.',
        effects: [AREA(420, [{ op: 'pull', toward: 'point', speed: 1100, gap: 40 }, ROOT('$root')], { at: 'point' }), { op: 'zone', at: 'point', radius: 420, duration: 2.4, interval: 0.4, effects: [D('$damage')] }] },
    ],
  },
  {
    id: 'thistle', name: 'Elder Thistle', title: 'Grove Keeper', primary: 'int', role: 'Support · Healer', color: 0x8ad040,
    str: 21, strGain: 2.4, agi: 13, agiGain: 1.2, int: 22, intGain: 2.8, dmg: [26, 32], armor: 2, ms: 290, turnRate: 9, attackPoint: 0.5, bat: 1.8, build: SUPPORT,
    look: { body: 'treant', h: 1.25, c1: 0x5a4028, c2: 0x4a8a30, skin: 0x6a4a30, glow: 0xa0ff60, weapon: 'staff', head: 'antlers', extras: ['leaves'] },
    abilities: [
      { id: 'entangling_roots', name: 'Entangling Roots', icon: '🌿', type: 'point', castRange: 800, radius: 300, cooldown: [13, 12, 11, 10], manaCost: [90, 100, 110, 120], ai: 'aoe',
        values: { root: [1.4, 1.8, 2.2, 2.6], dps: [20, 30, 40, 50] }, desc: 'After 0.4s roots burst from a 300 radius: rooted for {root}s taking {dps} magic damage per second.',
        effects: [{ op: 'delay', time: 0.4, radius: 300, effects: [AREA(300, [MOD('$root', { flags: ['root'], dps: '$dps', debuff: true, name: 'Entangled' })], { at: 'point' })] }] },
      { id: 'verdant_bloom', name: 'Verdant Bloom', icon: '🌸', type: 'point', castRange: 800, radius: 400, cooldown: [12, 11, 10, 9], manaCost: [100, 115, 130, 145], ai: 'heal_area',
        values: { heal: [80, 130, 180, 230], hps: [10, 15, 20, 25] }, desc: 'Heals allies in a 400 radius for {heal}, then {hps} per second for 4s.',
        effects: [AREA(400, [{ op: 'heal', amount: '$heal' }, MOD(4, { hps: '$hps', name: 'Verdant Bloom' })], { at: 'point', team: 'ally' })] },
      { id: 'sproutlings', name: 'Sproutlings', icon: '🌱', type: 'none', cooldown: [40, 36, 32, 28], manaCost: [90, 100, 110, 120], ai: 'fight', farm: true,
        values: { count: [2, 2, 3, 3], scale: [1, 1.3, 1.5, 1.8], duration: 40 }, desc: 'Grows {count} Sproutlings that fight for {duration}s.',
        effects: [{ op: 'summon', unit: 's_treant', count: '$count', duration: '$duration', scale: '$scale' }] },
      { id: 'natures_wrath', name: "Nature's Wrath", icon: '🌳', type: 'none', ult: true, cooldown: [130, 115, 100], manaCost: [200, 300, 400], ai: 'global_heal',
        values: { heal: [250, 400, 550], armor: [6, 9, 12], duration: 8 }, desc: 'GLOBAL. Heals every allied hero for {heal} and grants {armor} armor for {duration}s.',
        effects: [{ op: 'allHeroes', team: 'ally', effects: [{ op: 'heal', amount: '$heal' }, MOD('$duration', { stats: { armor: '$armor' }, name: "Nature's Wrath" })] }] },
    ],
  },
  {
    id: 'gizmo', name: 'Gizmo', title: 'Brasswick', primary: 'int', role: 'Nuker · Pusher', color: 0xf0b040,
    str: 16, strGain: 1.7, agi: 16, agiGain: 1.7, int: 24, intGain: 3.0, dmg: [22, 28], armor: 1, ms: 295, turnRate: 12, attackPoint: 0.38, range: 550, projSpeed: 1300, build: NUKER,
    look: { body: 'small', h: 0.85, c1: 0x9a6a2a, c2: 0x4a5a6a, skin: 0xe8b080, glow: 0x60f0ff, weapon: 'wrench', head: 'goggles', extras: ['backpack'] },
    abilities: [
      { id: 'arc_coil', name: 'Arc Coil', icon: '⚡', type: 'unit', team: 'enemy', castRange: 700, castPoint: 0.25, cooldown: [8, 7.5, 7, 6.5], manaCost: [90, 100, 110, 120], farm: true,
        values: { damage: [80, 120, 160, 200], bounces: [3, 4, 5, 6] }, desc: 'Lightning arcs between {bounces} enemies for {damage} magic damage each.',
        effects: [{ op: 'chain', bounces: '$bounces', range: 550, effects: [D('$damage')] }] },
      { id: 'sentry_turret', name: 'Sentry Turret', icon: '🗼', type: 'point', castRange: 500, cooldown: [28, 25, 22, 19], manaCost: [100, 110, 120, 130], ai: 'summon_point', farm: true,
        values: { scale: [1, 1.4, 1.8, 2.2], duration: 25 }, desc: 'Deploys a turret for {duration}s (power x{scale}).',
        effects: [{ op: 'summon', unit: 's_turret', count: 1, duration: '$duration', scale: '$scale', at: 'point' }] },
      { id: 'efficiency', name: 'Efficiency', icon: '⚙️', type: 'passive', values: { cdr: [0.08, 0.12, 0.16, 0.2], regen: [1, 1.5, 2, 2.5] },
        desc: 'Passively grants {cdr%} cooldown reduction and {regen} mana regeneration.', passive: { stats: { cdr: '$cdr', mana_regen: '$regen' } } },
      { id: 'thunderdome', name: 'Thunderdome', icon: '🌩️', type: 'point', ult: true, castRange: 800, radius: 475, cooldown: [110, 100, 90], manaCost: [200, 275, 350], ai: 'aoe',
        values: { damage: [30, 45, 60], duration: 6 }, desc: 'An electric dome (475 radius) lasts {duration}s. Enemies inside are silenced and take {damage} magic damage every 0.5s.',
        effects: [{ op: 'zone', at: 'point', radius: 475, duration: 6, interval: 0.5, effects: [D('$damage'), SILENCE(0.7)] }] },
    ],
  },
  {
    id: 'nerissa', name: 'Nerissa', title: 'Dream Weaver', primary: 'int', role: 'Disabler · Support', color: 0xff8ad0,
    str: 17, strGain: 1.8, agi: 15, agiGain: 1.5, int: 25, intGain: 3.2, dmg: [20, 26], armor: 0, ms: 300, turnRate: 12, attackPoint: 0.4, range: 600, projSpeed: 1050, build: SUPPORT,
    look: { body: 'robe', h: 1.02, c1: 0x6a3a7a, c2: 0xff9ad0, skin: 0xf0d0c0, glow: 0xff9ae0, weapon: 'orb', head: 'hat', extras: ['ribbons'] },
    abilities: [
      { id: 'lullaby', name: 'Lullaby', icon: '🎵', type: 'unit', team: 'enemy', castRange: 650, cooldown: [16, 15, 14, 13], manaCost: [100, 110, 120, 130],
        values: { sleep: [2.5, 3.0, 3.5, 4.0] }, desc: 'Puts an enemy to sleep for {sleep}s. Damage wakes it after the first 0.6s.',
        effects: [MOD('$sleep', { flags: ['sleep'], debuff: true, name: 'Asleep' })] },
      { id: 'nightmare_bolt', name: 'Nightmare Bolt', icon: '🌠', type: 'point', castRange: 1000, cooldown: [11, 10, 9, 8], manaCost: [90, 100, 110, 120], farm: true,
        values: { damage: [80, 140, 200, 260], silence: [1.5, 2, 2.5, 3] }, desc: 'A bolt travels 1000 units through enemies: {damage} magic damage and silenced for {silence}s.',
        effects: [{ op: 'projectile', kind: 'linear', speed: 1300, range: 1000, width: 110, pierce: true, effects: [D('$damage'), SILENCE('$silence')] }] },
      { id: 'lucid_mind', name: 'Lucid Mind', icon: '🧠', type: 'passive', values: { amp: [0.06, 0.1, 0.14, 0.18], regen: [0.8, 1.2, 1.6, 2.0] },
        desc: 'Passively grants {amp%} spell amplification and {regen} mana regeneration.', passive: { stats: { spell_amp: '$amp', mana_regen: '$regen' } } },
      { id: 'mass_hysteria', name: 'Mass Hysteria', icon: '🐑', type: 'point', ult: true, castRange: 800, radius: 500, cooldown: [140, 125, 110], manaCost: [250, 350, 450], ai: 'aoe',
        values: { damage: [100, 150, 200], hex: [2.0, 2.75, 3.5] }, desc: 'Enemies in a 500 radius take {damage} magic damage and are hexed for {hex}s: unable to attack or cast and slowed by 50%.',
        effects: [AREA(500, [D('$damage'), MOD('$hex', { flags: ['hex'], stats: { ms_pct: -0.5 }, debuff: true, name: 'Hexed' })], { at: 'point' })] },
    ],
  },
];

const KEYS = ['Q', 'W', 'E', 'R'];
for (const h of HEROES) {
  Object.keys(baseHero).forEach(k => { if (h[k] === undefined) h[k] = baseHero[k]; });
  h.melee = !h.projSpeed;
  h.abilities.forEach((a, i) => { a.key = KEYS[i]; a.maxLevel = a.ult ? 3 : 4; a.color = a.color ?? h.color; a.hero = h.id; if (a.castPoint === undefined) a.castPoint = a.instant ? 0 : 0.3; });
}
export const HERO_BY_ID = Object.fromEntries(HEROES.map(h => [h.id, h]));
