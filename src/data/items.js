// Items. cost = total gold. from = components that are consumed (their cost is credited toward the total).
// stats use the same keys as modifiers; active/passive use the same effect ops as hero abilities.
let _m = 0;
const D = (amount, type = 'magic') => ({ op: 'damage', amount, type });
const MOD = (duration, mod) => ({ op: 'mod', duration, mod: { id: 'i' + (++_m), ...mod } });
const AREA = (radius, effects, o = {}) => ({ op: 'area', radius, effects, ...o });
const SELF = effects => ({ op: 'self', effects });

export const ITEMS = [
  // ---------- consumables ----------
  { id: 'draught', name: 'Mending Draught', icon: '🧃', cost: 100, cat: 'consumable', charges: 1, desc: 'Use: restore 400 health over 8s.',
    active: { type: 'none', instant: true, cooldown: 1, ai: 'low_hp', effects: [SELF([MOD(8, { hps: 50, name: 'Mending Draught' })])] } },
  { id: 'vial', name: 'Clarity Vial', icon: '🧴', cost: 60, cat: 'consumable', charges: 1, desc: 'Use: restore 200 mana over 16s.',
    active: { type: 'none', instant: true, cooldown: 1, ai: 'low_mana', effects: [SELF([MOD(16, { mps: 12.5, name: 'Clarity' })])] } },
  { id: 'scroll', name: 'Gate Scroll', icon: '📜', cost: 100, cat: 'consumable', charges: 1, desc: 'Use: pick a friendly structure anywhere (the minimap works). Channel 3s, then teleport beside it. Press the key twice to return to your Wellspring. Cooldown 80s.',
    active: { type: 'point', castRange: 99999, castPoint: 0, noTurn: true, cooldown: 80, manaCost: 50, ai: 'tp', channel: { duration: 3, interval: 3, endEffects: [{ op: 'tpEnd' }], effects: [] }, effects: [{ op: 'tpStart' }] } },
  { id: 'observer', name: 'Watcher Totem', icon: '👁️', cost: 60, cat: 'consumable', charges: 1, desc: 'Use: plant an invisible totem with 1600 vision for 6 minutes. Trees and high ground block its sight.',
    active: { type: 'point', castRange: 500, castPoint: 0, cooldown: 1, ai: 'ward', effects: [{ op: 'summon', unit: 'ward_observer', count: 1, duration: 360, at: 'point' }] } },
  { id: 'sentry', name: 'Seer Totem', icon: '🔦', cost: 60, cat: 'consumable', charges: 1, desc: 'Use: plant an invisible totem that reveals invisible units and enemy totems within 950 for 7 minutes.',
    active: { type: 'point', castRange: 500, castPoint: 0, cooldown: 1, ai: 'ward', effects: [{ op: 'summon', unit: 'ward_sentry', count: 1, duration: 420, at: 'point' }] } },

  // ---------- basics ----------
  { id: 'twig', name: 'Sapling Twig', icon: '🌿', cost: 50, cat: 'basic', stats: { all: 1 }, desc: '+1 all attributes.' },
  { id: 'wraps', name: "Brawler's Wraps", icon: '🥊', cost: 140, cat: 'basic', stats: { str: 3 }, desc: '+3 strength.' },
  { id: 'slippers', name: 'Fleet Slippers', icon: '🥿', cost: 140, cat: 'basic', stats: { agi: 3 }, desc: '+3 agility.' },
  { id: 'cap', name: "Scholar's Cap", icon: '🎓', cost: 140, cat: 'basic', stats: { int: 3 }, desc: '+3 intelligence.' },
  { id: 'boots', name: "Traveler's Boots", icon: '🥾', cost: 500, cat: 'basic', stats: { ms: 45 }, boots: true, desc: '+45 move speed (boots do not stack).' },
  { id: 'blade', name: 'Whetted Blade', icon: '🔪', cost: 450, cat: 'basic', stats: { dmg: 10 }, desc: '+10 attack damage.' },
  { id: 'vest', name: 'Chain Vest', icon: '🦺', cost: 550, cat: 'basic', stats: { armor: 5 }, desc: '+5 armor.' },
  { id: 'cloak', name: 'Warding Cloak', icon: '🧥', cost: 500, cat: 'basic', stats: { mr: 0.15 }, desc: '+15% magic resistance.' },
  { id: 'gem', name: 'Vital Gem', icon: '❤️', cost: 1000, cat: 'basic', stats: { hp: 250 }, desc: '+250 health.' },
  { id: 'crystal', name: 'Mind Crystal', icon: '💎', cost: 800, cat: 'basic', stats: { mana: 250 }, desc: '+250 mana.' },
  { id: 'gloves', name: 'Quick Gloves', icon: '🧤', cost: 450, cat: 'basic', stats: { ias: 20 }, desc: '+20 attack speed.' },
  { id: 'ring', name: 'Regen Band', icon: '💍', cost: 300, cat: 'basic', stats: { hp_regen: 2.5 }, desc: '+2.5 health regeneration.' },
  { id: 'charm', name: "Sage's Charm", icon: '📿', cost: 300, cat: 'basic', stats: { mana_regen: 1 }, desc: '+1 mana regeneration.' },
  { id: 'bracer', name: 'Ogre Bracer', icon: '🦾', cost: 1000, cat: 'basic', stats: { str: 10 }, desc: '+10 strength.' },
  { id: 'feather', name: 'Hawk Feather', icon: '🪶', cost: 1000, cat: 'basic', stats: { agi: 10 }, desc: '+10 agility.' },
  { id: 'staff', name: 'Runed Staff', icon: '🪄', cost: 1000, cat: 'basic', stats: { int: 10 }, desc: '+10 intelligence.' },
  { id: 'greatblade', name: 'Great Blade', icon: '🗡️', cost: 1400, cat: 'basic', stats: { dmg: 25 }, desc: '+25 attack damage.' },
  { id: 'plate', name: 'Plate Mail', icon: '🛡️', cost: 1300, cat: 'basic', stats: { armor: 10 }, desc: '+10 armor.' },
  { id: 'fang', name: 'Vampiric Fang', icon: '🦷', cost: 900, cat: 'basic', stats: { lifesteal: 0.12 }, desc: '+12% lifesteal.' },

  // ---------- boots & mobility ----------
  { id: 'striders', name: 'Stride Greaves', icon: '👢', cost: 1250, cat: 'mobility', from: ['boots', 'gloves'], stats: { ms: 55, ias: 25 }, boots: true, desc: '+55 move speed, +25 attack speed.' },
  { id: 'mystic', name: 'Mystic Sandals', icon: '🩴', cost: 1500, cat: 'mobility', from: ['boots', 'crystal'], stats: { ms: 50, mana: 250 }, boots: true, desc: '+50 move speed, +250 mana. Use: restore 150 mana to allies within 900.',
    active: { type: 'none', instant: true, cooldown: 50, ai: 'low_mana', effects: [AREA(900, [{ op: 'mana', amount: 150 }], { at: 'caster', team: 'ally' })] } },
  { id: 'riftstep', name: 'Riftstep Charm', icon: '🌀', cost: 2150, cat: 'mobility', desc: 'Use: teleport up to 1100 units. Cooldown 14s. Disabled for 3s after taking hero damage.',
    active: { type: 'point', castRange: 1100, castPoint: 0, cooldown: 14, lockAfterDamage: 3, ai: 'blink', effects: [{ op: 'blink' }] } },
  { id: 'gale', name: 'Gale Baton', icon: '🌬️', cost: 2200, cat: 'mobility', from: ['staff', 'ring'], stats: { int: 10, hp_regen: 3 }, desc: '+10 intelligence, +3 health regen. Use: push any unit 600 units in the direction it is facing.',
    active: { type: 'unit', team: 'any', castRange: 750, castPoint: 0, cooldown: 18, manaCost: 75, ai: 'self_escape', effects: [{ op: 'knockback', distance: 600, duration: 0.4, from: 'facing' }] } },
  { id: 'veil', name: 'Shadow Veil', icon: '🕶️', cost: 2900, cat: 'mobility', from: ['feather', 'blade'], stats: { agi: 12, dmg: 22, ias: 20 }, desc: '+12 agility, +22 damage, +20 attack speed. Use: invisible and +20% move speed for 12s.',
    active: { type: 'none', instant: true, cooldown: 25, manaCost: 75, ai: 'escape', effects: [SELF([MOD(12, { flags: ['invis'], stats: { ms_pct: 0.2 }, name: 'Shadow Veil' })])] } },

  // ---------- offence ----------
  { id: 'longbow', name: "Seeker's Longbow", icon: '🏹', cost: 2000, cat: 'offence', from: ['feather', 'blade'], rangedOnly: true, stats: { agi: 12, dmg: 15, range: 130 }, desc: '+12 agility, +15 damage, +130 attack range (ranged only).' },
  { id: 'leech', name: 'Leech Scythe', icon: '🩸', cost: 2900, cat: 'offence', from: ['fang', 'greatblade'], stats: { dmg: 32, lifesteal: 0.18 }, desc: '+32 damage, +18% lifesteal.' },
  { id: 'keen', name: 'Keen Edge', icon: '⚔️', cost: 3100, cat: 'offence', from: ['blade', 'greatblade'], stats: { dmg: 42 }, passive: { crit: { chance: 0.25, mult: 1.9 } }, desc: '+42 damage. 25% chance to crit for 1.9x.' },
  { id: 'stormmaul', name: 'Stormcaller Maul', icon: '🔨', cost: 2700, cat: 'offence', from: ['gloves', 'gloves', 'blade'], stats: { ias: 50, dmg: 15 },
    passive: { onHit: { chance: 0.25, effects: [{ op: 'chain', bounces: 4, range: 550, effects: [D(120)] }] } }, desc: '+50 attack speed, +15 damage. 25% chance on attack: chain lightning for 120 magic damage (4 bounces).' },
  { id: 'sunder', name: 'Sunder Blade', icon: '🪓', cost: 3300, cat: 'offence', from: ['greatblade', 'blade'], stats: { dmg: 50 },
    passive: { onHit: { chance: 1, effects: [MOD(7, { stats: { armor: -6 }, debuff: true, name: 'Sundered' })] } }, desc: '+50 damage. Attacks reduce armor by 6 for 7s.' },
  { id: 'cleaver', name: "Reaper's Cleaver", icon: '🪚', cost: 3900, cat: 'offence', from: ['greatblade', 'ring', 'charm'], meleeOnly: true, stats: { dmg: 50, hp_regen: 6, mana_regen: 2.5, cleave: 0.45 }, desc: '+50 damage, +6 health regen, +2.5 mana regen, 45% cleave (melee only).' },
  { id: 'maul', name: 'Concussion Maul', icon: '🏏', cost: 2800, cat: 'offence', from: ['bracer', 'blade'], stats: { str: 10, dmg: 25 },
    passive: { onHit: { chance: 0.25, cooldown: 2.3, effects: [D(80), MOD(1.2, { flags: ['stun'], debuff: true, name: 'Stunned' })] } }, desc: '+10 strength, +25 damage. 25% chance to stun for 1.2s and deal 80 magic damage (2.3s cooldown).' },
  { id: 'mirage', name: 'Mirage Cloak', icon: '🦋', cost: 4600, cat: 'offence', from: ['feather', 'feather', 'gloves'], stats: { agi: 25, ias: 25, evasion: 0.3 }, desc: '+25 agility, +25 attack speed, 30% evasion.' },
  { id: 'titan', name: "Titan's Greatblade", icon: '🗿', cost: 5600, cat: 'offence', from: ['greatblade', 'greatblade'], stats: { dmg: 95 }, desc: '+95 damage.' },

  // ---------- defence ----------
  { id: 'thornmail', name: 'Thorn Carapace', icon: '🌵', cost: 2100, cat: 'defence', from: ['vest', 'blade'], stats: { armor: 7, dmg: 20, reflect: 0.2 }, desc: '+7 armor, +20 damage. Reflects 20% of attack damage taken.' },
  { id: 'bastion', name: 'Bastion Plate', icon: '🏰', cost: 2700, cat: 'defence', from: ['plate', 'vest'], stats: { armor: 14 },
    passive: { aura: { radius: 900, team: 'ally', mod: { id: 'aura_bastion', name: 'Bastion', stats: { armor: 4 } } } }, desc: '+14 armor. Aura: allies within 900 gain 4 armor.' },
  { id: 'bulwark', name: 'Bulwark Sigil', icon: '🔰', cost: 3900, cat: 'defence', from: ['bracer', 'greatblade'], stats: { str: 10, dmg: 25 }, desc: '+10 strength, +25 damage. Use: spell immunity for 6s. Cooldown 70s.',
    active: { type: 'none', instant: true, cooldown: 70, ai: 'fight_hard', effects: [{ op: 'dispel' }, SELF([MOD(6, { flags: ['mimmune'], name: 'Bulwark Sigil' })])] } },
  { id: 'heart', name: 'Mountain Heart', icon: '🫀', cost: 4800, cat: 'defence', from: ['gem', 'gem', 'bracer'], stats: { str: 20, hp: 600, hp_regen_pct: 0.012 }, desc: '+20 strength, +600 health, regenerate 1.2% max health per second.' },
  { id: 'ember', name: 'Emberheart Mantle', icon: '🔥', cost: 4100, cat: 'defence', from: ['gem', 'cloak'], stats: { hp: 350, mr: 0.15 },
    passive: { aura: { radius: 600, team: 'enemy', mod: { id: 'aura_ember', name: 'Emberheart', dps: 50, debuff: true } } }, desc: '+350 health, +15% magic resistance. Aura: burns enemies within 600 for 50 magic damage per second.' },
  { id: 'sash', name: 'Stalwart Sash', icon: '🎗️', cost: 2300, cat: 'defence', from: ['bracer', 'ring'], stats: { str: 12, hp_regen: 4, status_res: 0.2 }, desc: '+12 strength, +4 health regen, +20% status resistance (enemy disables and debuffs end 20% sooner).' },
  { id: 'pendant', name: 'Spellward Pendant', icon: '🧿', cost: 1800, cat: 'defence', from: ['cloak', 'ring'], stats: { mr: 0.22, hp_regen: 5 }, desc: '+22% magic resistance, +5 health regen. Use: shield an ally for 325 damage (10s).',
    active: { type: 'unit', team: 'ally', castRange: 800, castPoint: 0, cooldown: 40, manaCost: 60, ai: 'protect', effects: [MOD(10, { shield: 325, name: 'Spellward' })] } },

  // ---------- arcane ----------
  { id: 'chalice', name: 'Chalice of Renewal', icon: '🏆', cost: 1900, cat: 'arcane', from: ['vest', 'ring', 'twig'], stats: { armor: 5, hp_regen: 3, all: 4 }, desc: '+5 armor, +3 health regen, +4 all attributes. Use: heal allies within 800 for 275.',
    active: { type: 'none', instant: true, cooldown: 50, manaCost: 100, ai: 'heal_area', effects: [AREA(800, [{ op: 'heal', amount: 275 }], { at: 'caster', team: 'ally' })] } },
  { id: 'censer', name: 'Purifying Censer', icon: '🕯️', cost: 1900, cat: 'arcane', from: ['cloak', 'charm'], stats: { mr: 0.15, mana_regen: 1.5 }, desc: '+15% magic resistance, +1.5 mana regen. Use: strong dispel on an ally (removes stuns, hexes, roots, silences and slows) and heal 120.',
    active: { type: 'unit', team: 'ally', castRange: 700, castPoint: 0, cooldown: 40, manaCost: 75, ai: 'cleanse', effects: [{ op: 'dispel', kind: 'strong', on: 'target' }, { op: 'heal', amount: 120 }] } },
  { id: 'conduit', name: 'Arcane Conduit', icon: '🔮', cost: 3000, cat: 'arcane', from: ['staff', 'crystal', 'charm'], stats: { int: 16, mana: 300, mana_regen: 2, spell_amp: 0.12 }, desc: '+16 intelligence, +300 mana, +2 mana regen, +12% spell amplification.' },
  { id: 'scorch', name: 'Scorch Rod', icon: '🧨', cost: 2700, cat: 'arcane', from: ['staff', 'cap'], stats: { int: 14, str: 6, agi: 6 }, desc: '+14 intelligence, +6 strength, +6 agility. Use: 450 magic damage to an enemy.',
    active: { type: 'unit', team: 'enemy', castRange: 700, castPoint: 0, cooldown: 28, manaCost: 150, ai: 'nuke', effects: [D(450)] } },
  { id: 'hexwand', name: 'Hexing Wand', icon: '🐸', cost: 4900, cat: 'arcane', from: ['staff', 'staff', 'charm'], stats: { int: 25, mana_regen: 2.5 }, desc: '+25 intelligence, +2.5 mana regen. Use: hex an enemy for 3s.',
    active: { type: 'unit', team: 'enemy', castRange: 700, castPoint: 0, cooldown: 22, manaCost: 150, ai: 'disable', effects: [MOD(3, { flags: ['hex'], stats: { ms_pct: -0.5 }, debuff: true, name: 'Hexed' })] } },
  { id: 'glacial', name: 'Glacial Core', icon: '🧊', cost: 4300, cat: 'arcane', from: ['plate', 'staff'], stats: { armor: 15, int: 15 }, desc: '+15 armor, +15 intelligence. Use: 200 magic damage and a 40% slow for 4s within 700.',
    active: { type: 'none', instant: true, radius: 700, cooldown: 25, manaCost: 100, ai: 'aoe_self', effects: [AREA(700, [D(200), MOD(4, { stats: { ms_pct: -0.4, ias: -40 }, debuff: true, name: 'Frozen' })], { at: 'caster' })] } },
];

for (const it of ITEMS) if (it.active) { it.active.id = 'item_' + it.id; it.active.name = it.name; it.active.icon = it.icon; it.active.isItem = true; it.active.castPoint ??= it.active.instant ? 0 : 0.2; it.active.color ??= 0xffe0a0; }
export const ITEM_BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const ITEM_CATS = [['consumable', 'Consumables'], ['basic', 'Basics'], ['mobility', 'Mobility'], ['offence', 'Offence'], ['defence', 'Defence'], ['arcane', 'Arcane']];
for (const it of ITEMS) { const sum = (it.from || []).reduce((s, c) => s + ITEM_BY_ID[c].cost, 0); it.recipe = it.cost - sum; if (it.recipe < 0) throw new Error('item cheaper than parts: ' + it.id); }
