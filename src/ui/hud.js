// In-game HUD: top bar, hero panel, abilities, items, shop, scoreboard, minimap, tooltips, overlay bars.
import { C, TEAM, TEAM_CSS, armorMult } from '../data/constants.js';
import { ITEMS, ITEM_BY_ID, ITEM_CATS } from '../data/items.js';
import { abilityStat } from '../sim/abilities.js';
import { S } from '../render/scene.js';
import * as THREE from 'three';

export const $ = (s, p = document) => p.querySelector(s);
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const hex = c => '#' + (c ?? 0xffffff).toString(16).padStart(6, '0');
const f1 = n => (Math.round(n * 10) / 10).toString(), f0 = n => Math.round(n).toString();
const lv = (v, level) => (Array.isArray(v) ? v.map((x, i) => (i === level - 1 ? `<b>${x}</b>` : x)).join('/') : `<b>${v}</b>`);
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const keyName = c => (c || '').replace(/^Key|^Digit/, '').replace('Arrow', '').replace('Space', 'Spc') || '?';
export const ico = (emoji, color) => `<div class="ico" style="--c:${hex(color)}"><span>${emoji}</span></div>`;

export function descHtml(def, level) {
  return (def.desc || '').replace(/\{(\w+)(%?)\}/g, (_, k, pct) => { const v = def.values?.[k]; if (v == null) return k; const f = x => (pct ? Math.round(x * 100) + '%' : x); return Array.isArray(v) ? v.map((x, i) => (i === level - 1 ? `<b>${f(x)}</b>` : f(x))).join('/') : `<b>${f(v)}</b>`; });
}
export function abilityTip(def, level = 0) {
  const row = (label, key, suf = '') => (def[key] ? `<div class="tr"><span>${label}</span><span>${lv(def[key], level)}${suf}</span></div>` : '');
  const type = { unit: def.team === 'ally' ? 'Target ally' : def.team === 'any' ? 'Target unit' : 'Target enemy', point: 'Target point', none: def.channel ? 'Channeled' : 'No target', passive: 'Passive' }[def.type];
  return `<div class="tt-h"><span>${def.name}</span><em>${def.isItem ? 'Item' : `[${def.key}] ${def.ult ? 'Ultimate · ' : ''}Level ${level}/${def.maxLevel}`}</em></div><div class="tt-type">${type}</div><div class="tt-d">${descHtml(def, level)}</div>
    ${row('Mana cost', 'manaCost')}${row('Cooldown', 'cooldown', 's')}${row('Cast range', 'castRange')}${def.type !== 'passive' ? `<div class="tr"><span>Cast point</span><span>${def.castPoint}s</span></div>` : ''}${def.radius ? `<div class="tr"><span>Radius</span><span>${def.radius}</span></div>` : ''}`;
}
export function itemTip(it, price) {
  const from = (it.from || []).map(c => ITEM_BY_ID[c].name).join(' + ');
  return `<div class="tt-h"><span>${it.icon} ${it.name}</span><em class="gold">${it.cost}g</em></div><div class="tt-d">${it.desc}</div>${from ? `<div class="tr"><span>Built from</span><span>${from}${it.recipe ? ` + ${it.recipe}g` : ''}</span></div>` : ''}${it.active?.cooldown ? `<div class="tr"><span>Cooldown</span><span>${it.active.cooldown}s</span></div>` : ''}${it.active?.manaCost ? `<div class="tr"><span>Mana</span><span>${it.active.manaCost}</span></div>` : ''}${price != null && price !== it.cost ? `<div class="tr"><span>You pay</span><span class="gold">${price}g</span></div>` : ''}`;
}
export function statSheet(h) {
  const s = h.stats, d = h.def, r = (a, b) => `<div class="tr"><span>${a}</span><span>${b}</span></div>`;
  return `<div class="tt-h"><span>${d.name}</span><em>Level ${h.level}</em></div>
  ${r('Strength', `${f1(s.str)} <i>(+${d.strGain}/lvl)</i>`)}${r('Agility', `${f1(s.agi)} <i>(+${d.agiGain}/lvl)</i>`)}${r('Intelligence', `${f1(s.int)} <i>(+${d.intGain}/lvl)</i>`)}
  <hr>${r('Attack damage', `${f0(s.dmgMin)}–${f0(s.dmgMax)}`)}${r('Attack speed', f0(s.ias))}${r('Base attack time', d.bat + 's')}${r('Attack interval', s.attackInterval.toFixed(2) + 's')}${r('Attack point', s.attackPoint.toFixed(2) + 's')}${r('Attack range', f0(s.range) + (d.melee ? ' (melee)' : ''))}${d.projSpeed ? r('Projectile speed', d.projSpeed) : ''}
  <hr>${r('Armor', `${f1(s.armor)} <i>(${Math.round((1 - armorMult(s.armor)) * 100)}% phys. reduction)</i>`)}${r('Magic resistance', Math.round(s.magicResist * 100) + '%')}${r('Evasion', Math.round(s.evasion * 100) + '%')}${r('Health regen', f1(s.hpRegen) + '/s')}${r('Mana regen', f1(s.manaRegen) + '/s')}
  <hr>${r('Move speed', f0(s.ms))}${r('Turn rate', `${d.turnRate} rad/s <i>(180° in ${(Math.PI / d.turnRate).toFixed(2)}s)</i>`)}${r('Spell amp', '+' + Math.round(s.spellAmp * 100) + '%')}${r('Cooldown reduction', Math.round(s.cdr * 100) + '%')}${r('Lifesteal', Math.round(s.lifesteal * 100) + '%')}`;
}

export class Hud {
  constructor(portraits, sfx, cb) {
    this.portraits = portraits; this.sfx = sfx; this.cb = cb; this.root = $('#hud'); this.tip = $('#tooltip'); this.ov = $('#overlay'); this.octx = this.ov.getContext('2d');
    this.msgs = []; this.cache = new Map(); this.t10 = 0; this.frameN = 0; this.hoverRange = 0;
    addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; if (!this.tip.classList.contains('hidden')) this.placeTip(); });
  }
  set(e, prop, v) { let m = this.cache.get(e); if (!m) this.cache.set(e, (m = {})); if (m[prop] === v) return; m[prop] = v; if (prop === 'text') e.textContent = v; else if (prop === 'html') e.innerHTML = v; else if (prop === 'cls') e.className = v; else e.style.setProperty(prop, v); }
  showTip(html) { this.tip.innerHTML = html; this.tip.classList.remove('hidden'); this.placeTip(); }
  hideTip() { this.tip.classList.add('hidden'); this.hoverRange = 0; }
  placeTip() { const t = this.tip, w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(6, Math.min(innerWidth - w - 6, this.mx + 16)) + 'px'; t.style.top = Math.max(6, Math.min(innerHeight - h - 6, this.my - h - 14)) + 'px'; }
  hoverTip(node, fn, range) { node.addEventListener('mouseenter', () => { this.showTip(fn()); if (range) this.hoverRange = range(); }); node.addEventListener('mouseleave', () => this.hideTip()); }

  attach(g) {
    this.g = g; const w = g.world, me = g.hero; this.cache.clear();
    this.root.classList.remove('hidden'); this.ov.classList.remove('hidden');
    this.root.innerHTML = `
      <div id="topbar"><div class="team t0"></div><div id="clock"><div id="score"><b class="s0">0</b><span id="time">0:00</span><b class="s1">0</b></div><div id="daynight"></div></div><div class="team t1"></div></div>
      <div id="killfeed"></div><div id="announce"></div><div id="msg"></div><div id="inspect" class="hidden"></div>
      <div id="respawn" class="hidden"></div><button id="buyback" class="hidden"></button>
      <div id="mmwrap"><canvas id="minimap" width="236" height="236"></canvas><button id="glyph" title="Fortify: all your structures are invulnerable for a few seconds"></button></div>
      <div id="buffs"></div>
      <div id="panel">
        <div id="pport"><img src="${this.portraits[me.def.id] || ''}"><div id="plevel">1</div></div>
        <div id="pmid">
          <div id="pname"><b>${me.def.name}</b> <span>${me.def.title}</span></div>
          <div class="bar hp"><i></i><span></span></div><div class="bar mp"><i></i><span></span></div><div class="bar xp"><i></i></div>
          <div id="pstats"></div>
        </div>
        <div id="abils"></div>
        <div id="pright"><div id="items"></div><div id="stash"></div><div id="goldrow"><span id="gold">600</span><button id="shopbtn">Shop <kbd>B</kbd></button></div></div>
      </div>
      <div id="shop" class="hidden"></div><div id="scoreboard" class="hidden"></div>
      <div id="hint">F1 controls · Esc menu</div>`;
    // top bar
    this.heroEls = new Map();
    for (const h of w.heroes) {
      const e = el('div', 'th', `<img src="${this.portraits[h.def.id] || ''}"><i></i><b></b>`); e.style.setProperty('--tc', TEAM_CSS[h.team]); if (h === me) e.classList.add('me');
      e.onclick = () => { if (h.team === g.team || w.canSee(g.team, h)) { g.cam.lock = h === me; g.cam.x = h.x; g.cam.y = h.y; } };
      this.hoverTip(e, () => `<div class="tt-h"><span>${h.def.name}</span><em>${h.def.title}</em></div><div class="tt-d">${h.def.role}</div>`);
      $(`#topbar .t${h.team}`).append(e); this.heroEls.set(h, { e, bar: $('i', e), txt: $('b', e) });
    }
    // abilities
    this.abEls = me.abilities.map((ab, i) => {
      const e = el('div', 'ab', `${ico(ab.def.icon, ab.def.color)}<div class="cd"></div><div class="cdt"></div><kbd>${ab.def.key}</kbd><span class="mana"></span><div class="pips"></div><button class="plus">+</button>`.replace(`<kbd>${ab.def.key}</kbd>`, `<kbd>${keyName(g.settings.keys['qwer'[i]])}</kbd>`));
      e.onmousedown = ev => { ev.stopPropagation(); if (ev.target.classList.contains('plus')) g.levelUp(i); else g.useAbility(ab); };
      this.hoverTip(e, () => abilityTip(ab.def, ab.level), () => (ab.level ? g.hero.castRange(ab) : abilityStat(ab.def, 'castRange', 1)));
      $('#abils').append(e); return { e, cd: $('.cd', e), cdt: $('.cdt', e), mana: $('.mana', e), pips: $('.pips', e) };
    });
    this.itEls = [0, 1, 2, 3, 4, 5].map(i => {
      const e = el('div', 'it', `<div class="slot"></div><div class="cd"></div><div class="cdt"></div><kbd>${keyName(g.settings.keys['i' + (i + 1)])}</kbd><span class="ch"></span>`);
      e.onmousedown = ev => { ev.stopPropagation(); const it = g.hero.items[i]; if (!it) return; if (ev.button === 2) { const err = w.sellItem(g.hero, i); if (err) g.error(err); else { this.msg(`Sold ${it.item.name}`, '#ffd84a'); this.sfx.play('buy'); } } else g.useAbility(it); };
      e.oncontextmenu = ev => ev.preventDefault();
      this.hoverTip(e, () => { const it = g.hero.items[i]; return it ? itemTip(it.item) + '<div class="tt-type">Right-click to sell near the Wellspring</div>' : 'Empty slot'; }, () => { const it = g.hero.items[i]; return it && it.def ? it.def.castRange || 0 : 0; });
      $('#items').append(e); return { e, slot: $('.slot', e), cd: $('.cd', e), cdt: $('.cdt', e), ch: $('.ch', e) };
    });
    this.hoverTip($('#pstats'), () => statSheet(g.hero)); this.hoverTip($('#pport'), () => statSheet(g.hero));
    $('#shopbtn').onclick = () => this.toggleShop(); $('#glyph').onclick = () => g.glyph(); $('#buyback').onclick = () => g.buyback();
    this.buildShop(); this.buildMinimap();
    for (const id of ['panel', 'shop', 'mmwrap', 'topbar', 'scoreboard']) $('#' + id).addEventListener('contextmenu', e => e.preventDefault());
    this.resize(); addEventListener('resize', (this._rs = () => this.resize()));
  }
  relabel() { if (!this.g || !this.abEls) return; const K = this.g.settings.keys; this.abEls.forEach((o, i) => { const k = $('kbd', o.e); if (k) k.textContent = keyName(K['qwer'[i]]); }); this.itEls.forEach((o, i) => { $('kbd', o.e).textContent = keyName(K['i' + (i + 1)]); }); }
  detach() { this.root.classList.add('hidden'); this.ov.classList.add('hidden'); removeEventListener('resize', this._rs); this.hideTip(); for (const id of ['pause', 'help', 'end']) $('#' + id).classList.add('hidden'); }
  resize() { const d = Math.min(devicePixelRatio || 1, 1.5); this.ov.width = innerWidth * d; this.ov.height = innerHeight * d; this.dpr = d; }

  // ------------------------------------------------------------------ shop
  buildShop() {
    const g = this.g, shop = $('#shop'), me = g.hero;
    shop.innerHTML = `<div class="sh-h"><b>Wellspring Shop</b><span id="shopnote"></span><button id="shopx">✕</button></div><div class="sh-b"></div>`;
    $('#shopx').onclick = () => this.toggleShop();
    const body = $('.sh-b', shop); this.shopEls = [];
    const section = (title, list) => {
      body.append(el('div', 'sh-t', title)); const grid = el('div', 'sh-g');
      for (const it of list) {
        const e = el('div', 'si', `${ico(it.icon, it.cat === 'consumable' ? 0x4a8a5a : it.cat === 'basic' ? 0x6a6a7a : it.cat === 'offence' ? 0xb04a3a : it.cat === 'defence' ? 0x3a6ab0 : it.cat === 'arcane' ? 0x8a4ab0 : 0x3a9a8a)}<span>${it.cost}</span>`);
        e.onmousedown = ev => { ev.stopPropagation(); const err = g.world.buyItem(g.hero, it.id); if (err) g.error(err); else this.msg(`Bought ${it.name}`, '#ffd84a'); };
        this.hoverTip(e, () => itemTip(it, g.world.priceFor(g.hero, it.id)));
        grid.append(e); this.shopEls.push({ e, it, cost: $(':scope > span', e) });
      }
      body.append(grid);
    };
    section('Recommended for ' + me.def.name, (me.def.build || []).map(id => ITEM_BY_ID[id]));
    for (const [cat, title] of ITEM_CATS) section(title, ITEMS.filter(i => i.cat === cat));
  }
  toggleShop(force) { const s = $('#shop'); s.classList.toggle('hidden', force === undefined ? undefined : !force); this.sfx.play('ui'); this.hideTip(); }

  // ------------------------------------------------------------------ minimap
  buildMinimap() {
    const g = this.g, map = g.map, cv = $('#minimap'), N = cv.width, bg = (this.mmBg = document.createElement('canvas')); bg.width = bg.height = N; this.mm = cv.getContext('2d'); this.mmN = N;
    const c = bg.getContext('2d'), id = c.createImageData(N, N), M = C.MAP;
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const x = ((px + 0.5) / N) * M, y = ((py + 0.5) / N) * M, sd = map.side(x, y) * 0.5 + 0.5; let r, gg, b;
      if (!map.nav.walkable(x, y) && map.baseDist(x, y) > 500) { r = 22 + sd * 8; gg = 52 - sd * 14; b = 26 + sd * 30; }
      else if (map.riverDist(x, y) < 420) { r = 40; gg = 105; b = 140; }
      else if (map.laneDist(x, y) < 420) { r = 150 - sd * 30; gg = 128 - sd * 30; b = 92 + sd * 30; }
      else if (map.baseDist(x, y) < 2200) { r = 120 - sd * 40; gg = 110 - sd * 35; b = 86 + sd * 40; }
      else { r = 62 - sd * 18; gg = 104 - sd * 30; b = 50 + sd * 44; }
      id.data.set([r, gg, b, 255], (py * N + px) * 4);
    }
    c.putImageData(id, 0, 0);
    const toWorld = e => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * M, y: ((e.clientY - r.top) / r.height) * M }; };
    let drag = false;
    cv.onmousedown = e => { const p = toWorld(e); if (!g.minimapClick(p, e.button, e.shiftKey)) { drag = true; g.cam.lock = false; g.cam.x = p.x; g.cam.y = p.y + 300; } e.stopPropagation(); e.preventDefault(); };
    cv.onmousemove = e => { if (drag && e.buttons & 1) { const p = toWorld(e); g.cam.x = p.x; g.cam.y = p.y + 300; } else drag = false; };
    this.corner = [new THREE.Vector2(-1, 1), new THREE.Vector2(1, 1), new THREE.Vector2(1, -1), new THREE.Vector2(-1, -1)]; this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); this.v3 = new THREE.Vector3();
  }
  drawMinimap() {
    const g = this.g, w = g.world, c = this.mm, N = this.mmN, k = N / C.MAP, t = g.team;
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.drawImage(this.mmBg, 0, 0);
    c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.5; c.drawImage(g.gfx.fowCanvas, 0, 0, N, N); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    for (const u of w.units) {
      if (u.dead || u.isHero || !(u.isBuilding || w.canSee(t, u))) continue;
      const x = u.x * k, y = u.y * k; c.fillStyle = u.team === TEAM.NEUTRAL ? '#e0c060' : TEAM_CSS[u.team];
      if (u.isBuilding) { const s = u.kind === 'core' ? 9 : u.kind === 'tower' ? 6 : 5; c.fillRect(x - s / 2, y - s / 2, s, s); c.strokeStyle = '#000'; c.lineWidth = 1; c.strokeRect(x - s / 2, y - s / 2, s, s); }
      else if (u.kind === 'boss') { c.beginPath(); c.arc(x, y, 4, 0, 6.3); c.fillStyle = '#d050ff'; c.fill(); }
      else if (u.kind === 'ward') { c.fillStyle = u.def.truesight ? '#60c0ff' : '#ffe060'; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 3, y); c.lineTo(x, y + 4); c.lineTo(x - 3, y); c.fill(); }
      else if (u.kind === 'courier') { c.fillStyle = '#fff'; c.fillRect(x - 1.5, y - 1.5, 3, 3); }
      else c.fillRect(x - 1, y - 1, 2.4, 2.4);
    }
    w.runes.forEach(r => { if (r.type) { c.fillStyle = '#7ff'; c.beginPath(); c.arc(r.x * k, r.y * k, 2.5, 0, 6.3); c.fill(); } });
    for (const h of w.heroes) {
      if (h.dead || !w.canSee(t, h)) continue;
      const x = h.x * k, y = h.y * k; c.beginPath(); c.arc(x, y, h === g.hero ? 5.5 : 4.5, 0, 6.3); c.fillStyle = hex(h.def.color); c.fill(); c.lineWidth = 2; c.strokeStyle = h === g.hero ? '#fff' : TEAM_CSS[h.team]; c.stroke();
    }
    // camera footprint
    const cam = g.gfx.camera; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2; c.beginPath();
    this.corner.forEach((p, i) => { this.ray.setFromCamera(p, cam); if (this.ray.ray.intersectPlane(this.plane, this.v3)) { const x = (this.v3.x / S) * k, y = (this.v3.z / S) * k; i ? c.lineTo(x, y) : c.moveTo(x, y); } });
    c.closePath(); c.stroke();
  }

  // ------------------------------------------------------------------ messages
  msg(text, color = '#fff') { const m = $('#msg'); if (!m) return; const e = el('div', '', text); e.style.color = color; m.prepend(e); while (m.children.length > 3) m.lastChild.remove(); setTimeout(() => e.remove(), 2200); }
  announce(text, kind) { const a = $('#announce'); if (!a) return; const e = el('div', 'an ' + kind, text); a.prepend(e); while (a.children.length > 2) a.lastChild.remove(); setTimeout(() => e.remove(), 4200); }
  kill(e) {
    const kf = $('#killfeed'); if (!kf) return; const v = e.victim, k = e.killer, by = e.by;
    const name = h => `<b style="color:${TEAM_CSS[h.team]}">${h.def.name}</b>`;
    const row = el('div', 'kf', `${k ? name(k) : by ? `<b>${by.def.name}</b>` : 'The wilds'} <span>⚔</span> ${name(v)}${e.assists.length ? ` <i>+${e.assists.length}</i>` : ''}`);
    kf.prepend(row); while (kf.children.length > 5) kf.lastChild.remove(); setTimeout(() => row.remove(), 7000);
    if (v === this.g.hero) this.announce(k ? `You were slain by ${k.def.name}` : 'You have fallen', 'bad'); else if (k === this.g.hero) this.announce(`You slew ${v.def.name}!`, 'good');
  }
  scoreboard(show) {
    const sb = $('#scoreboard'); if (!sb) return; sb.classList.toggle('hidden', !show); if (!show) return;
    sb.innerHTML = this.scoreTable(this.g.world, this.g.team);
  }
  scoreTable(w, myTeam, final) {
    const mins = Math.max(0.5, w.time / 60), row = h => `<tr class="${h.isPlayer ? 'me' : ''}"><td><img src="${this.portraits[h.def.id] || ''}"></td><td style="color:${TEAM_CSS[h.team]}">${h.def.name}${h.isPlayer ? ' (you)' : ''}</td><td>${h.level}</td><td>${h.kills} / ${h.deaths} / ${h.assists}</td><td>${h.lastHits} / ${h.denies}</td><td>${final || h.team === myTeam ? Math.round(h.goldEarned / mins) : '—'}</td><td>${Math.round(h.heroDmg)}</td><td class="its">${h.items.filter(Boolean).map(i => `<span title="${i.item.name}">${i.item.icon}</span>`).join('')}</td><td>${h.dead ? Math.ceil(h.respawnAt - w.time) + 's' : ''}</td></tr>`;
    const head = '<tr><th></th><th>Hero</th><th>Lvl</th><th>K / D / A</th><th>LH / DN</th><th>GPM</th><th>Hero dmg</th><th>Items</th><th></th></tr>';
    return [0, 1].map(t => `<div class="sb-t" style="color:${TEAM_CSS[t]}">${['Dawn Covenant', 'Dusk Legion'][t]} — ${w.score[t]} kills</div><table>${head}${w.heroes.filter(h => h.team === t).map(row).join('')}</table>`).join('');
  }
  // modal handling
  blocking() { return !$('#pause').classList.contains('hidden') || !$('#end').classList.contains('hidden'); }
  modalKey(k) { if (!$('#help').classList.contains('hidden')) { if (k === 'Escape' || k === 'F1') this.toggleHelp(); return true; } if (!$('#end').classList.contains('hidden')) return true; if (!$('#pause').classList.contains('hidden')) { if (k === 'Escape' || k === 'KeyP') this.togglePause(); return true; } return false; }
  escape() { if (!$('#shop').classList.contains('hidden')) this.toggleShop(false); else this.togglePause(); }
  toggleHelp() { $('#help').classList.toggle('hidden'); }
  togglePause() { const p = $('#pause'), show = p.classList.contains('hidden'); p.classList.toggle('hidden', !show); this.g.paused = show; }
  showEnd() {
    const g = this.g, w = g.world, win = w.winner === g.team, e = $('#end');
    e.innerHTML = `<div class="end-card ${win ? 'win' : 'lose'}"><h1>${win ? 'Victory' : 'Defeat'}</h1><p>${['Dawn Covenant', 'Dusk Legion'][w.winner]} destroyed the enemy Heartstone in ${mmss(w.time)}</p><div class="sbwrap">${this.scoreTable(w, g.team, true)}</div><div class="row"><button id="again">Play again</button><button id="tomenu">Hero select</button></div></div>`;
    e.classList.remove('hidden'); $('#again').onclick = () => this.cb.restart(); $('#tomenu').onclick = () => this.cb.menu();
  }

  // ------------------------------------------------------------------ per-frame
  update(dt) {
    const g = this.g, w = g.world, me = g.hero; this.frameN++;
    this.drawOverlay();
    if (this.frameN % 2 === 0) this.drawMinimap();
    if ((this.t10 -= dt) > 0) return; this.t10 = 0.1;
    const s = me.stats, set = (e, p, v) => this.set(e, p, v);
    set($('#time'), 'text', mmss(w.time)); set($('#score .s0'), 'text', w.score[0]); set($('#score .s1'), 'text', w.score[1]); set($('#daynight'), 'text', w.isDay ? '☀ Day' : '☾ Night');
    for (const [h, o] of this.heroEls) { set(o.e, 'cls', 'th' + (h === me ? ' me' : '') + (h.dead ? ' dead' : '')); set(o.bar, 'width', (h.dead ? 0 : Math.round((h.hp / h.stats.maxHp) * 100)) + '%'); set(o.txt, 'text', h.dead ? Math.ceil(h.respawnAt - w.time) : h.level); }
    set($('#plevel'), 'text', me.level);
    set($('.bar.hp i'), 'width', (me.hp / s.maxHp) * 100 + '%'); set($('.bar.hp span'), 'text', `${Math.ceil(me.hp)} / ${f0(s.maxHp)}  (+${f1(s.hpRegen)})`);
    set($('.bar.mp i'), 'width', (s.maxMana ? me.mana / s.maxMana : 0) * 100 + '%'); set($('.bar.mp span'), 'text', `${Math.floor(me.mana)} / ${f0(s.maxMana)}  (+${f1(s.manaRegen)})`);
    set($('.bar.xp i'), 'width', (me.level >= C.MAX_LEVEL ? 100 : (me.xp / me.xpToNext()) * 100) + '%');
    const pa = me.def.primary;
    set($('#pstats'), 'html', `<span title="Attack damage">⚔ ${f0(s.dmgMin)}–${f0(s.dmgMax)}</span><span title="Armor">🛡 ${f1(s.armor)}</span><span title="Move speed">👟 ${f0(s.ms)}</span><span title="Seconds per attack">⏱ ${s.attackInterval.toFixed(2)}s</span><span class="${pa === 'str' ? 'pa' : ''}" style="color:#ff8a7a">STR ${f0(s.str)}</span><span class="${pa === 'agi' ? 'pa' : ''}" style="color:#8ae07a">AGI ${f0(s.agi)}</span><span class="${pa === 'int' ? 'pa' : ''}" style="color:#7ac0ff">INT ${f0(s.int)}</span><span title="Kills / deaths / assists · last hits / denies">☠ ${me.kills}/${me.deaths}/${me.assists} · ${me.lastHits}/${me.denies}</span>`);
    set($('#gold'), 'text', Math.floor(me.gold));
    this.abEls.forEach((o, i) => {
      const ab = me.abilities[i], d = ab.def, cost = me.manaCost(ab), tg = g.targeting && g.targeting.inst === ab;
      set(o.e, 'cls', 'ab' + (ab.level ? '' : ' off') + (d.type === 'passive' ? ' passive' : '') + (ab.level && d.type !== 'passive' && me.mana < cost ? ' nomana' : '') + (tg ? ' tg' : '') + (me.canLevel(ab) ? ' canlvl' : '') + (me.flags.silence || me.flags.hex ? ' sil' : ''));
      const total = abilityStat(d, 'cooldown', ab.level || 1) * (1 - s.cdr);
      set(o.cd, 'height', (ab.cd > 0 && total ? Math.min(100, (ab.cd / total) * 100) : 0) + '%'); set(o.cdt, 'text', ab.cd > 0 ? (ab.cd < 10 ? ab.cd.toFixed(1) : Math.ceil(ab.cd)) : '');
      set(o.mana, 'text', d.type === 'passive' || !cost ? '' : cost); set(o.pips, 'html', Array.from({ length: d.maxLevel }, (_, k) => `<i class="${k < ab.level ? 'on' : ''}"></i>`).join(''));
    });
    this.itEls.forEach((o, i) => {
      const it = me.items[i];
      set(o.slot, 'html', it ? ico(it.item.icon, it.def ? 0x8a6a2a : 0x4a4a5a) : ''); set(o.e, 'cls', 'it' + (it && it.def ? ' act' : '') + (g.targeting && g.targeting.inst === it ? ' tg' : ''));
      const cd = it ? it.cd : 0, tot = it && it.def ? it.def.cooldown || 1 : 1; set(o.cd, 'height', (cd > 0 ? Math.min(100, (cd / tot) * 100) : 0) + '%'); set(o.cdt, 'text', cd > 0 ? Math.ceil(cd) : ''); set(o.ch, 'text', it && it.charges > 1 ? it.charges : '');
    });
    // buffs
    set($('#buffs'), 'html', me.mods.filter(m => m.name).map(m => `<div class="bf ${m.debuff ? 'de' : ''}" style="--c:${hex(m.color)}">${m.name}${m.aura ? '' : ` <b>${Math.max(0, m.expires - w.time).toFixed(0)}s</b>`}${m.shield > 0 ? ` <b>${Math.round(m.shield)}</b>` : ''}</div>`).join(''));
    // stash, courier, fortify, buyback
    const cargo = me.courier && !me.courier.dead ? me.courier.cargo : [], cs = !me.courier || me.courier.dead ? 'courier down' : me.courier.state === 'out' ? 'courier on its way' : me.courier.state === 'back' ? 'courier returning' : '';
    set($('#stash'), 'html', me.stash.length || cargo.length || cs ? `<span>${cargo.length ? '🕊' : 'Stash'}</span>${[...cargo, ...me.stash].map(i => `<i title="${i.item.name}">${i.item.icon}</i>`).join('')}<em>${cs}</em>` : '');
    const gl = w.glyphReady[g.team] - w.time; set($('#glyph'), 'text', gl > 0 ? `Fortify ${Math.ceil(gl)}s` : `Fortify [${keyName(g.settings.keys.glyph)}]`); set($('#glyph'), 'cls', gl > 0 ? 'oncd' : '');
    const bb = $('#buyback'); if (me.dead && !me.revivePos) { const cost = w.buybackCost(me), cdl = me.buybackReady - w.time; bb.classList.remove('hidden'); set(bb, 'text', cdl > 0 ? `Buyback ready in ${Math.ceil(cdl)}s` : `Buyback — ${cost} gold [${keyName(g.settings.keys.buyback)}]`); set(bb, 'cls', cdl > 0 || me.gold < cost ? 'no' : ''); } else bb.classList.add('hidden');
    // respawn overlay
    const rs = $('#respawn'); if (me.dead) { rs.classList.remove('hidden'); set(rs, 'html', `<b>${Math.max(0, Math.ceil(me.respawnAt - w.time))}</b><span>Respawning… you can shop while you wait (B)</span>`); } else rs.classList.add('hidden');
    // shop state
    if (!$('#shop').classList.contains('hidden')) {
      const can = w.canShop(me); set($('#shopnote'), 'text', can ? `Gold: ${Math.floor(me.gold)}` : `Gold: ${Math.floor(me.gold)} · away from base: purchases go to your stash and the courier delivers`);
      for (const o of this.shopEls) { const p = w.priceFor(me, o.it.id); set(o.cost, 'text', p); set(o.e, 'cls', 'si' + (me.gold >= p ? ' ok' : '') + (me.items.some(i => i && i.item.id === o.it.id) ? ' own' : '')); }
    }
    if (!$('#scoreboard').classList.contains('hidden')) $('#scoreboard').innerHTML = this.scoreTable(w, g.team);
    // inspect
    const ins = $('#inspect'), u = g.inspect || (g.hover && g.hover !== me ? g.hover : null);
    if (u && !u.dead) { ins.classList.remove('hidden'); const us = u.stats; set(ins, 'html', `<b style="color:${u.team === TEAM.NEUTRAL ? '#e0c060' : TEAM_CSS[u.team]}">${u.def.name}${u.isHero ? ' · Lv ' + u.level : ''}</b><div>HP ${Math.ceil(u.hp)}/${f0(us.maxHp)}${us.maxMana ? ` · MP ${Math.floor(u.mana)}/${f0(us.maxMana)}` : ''}</div><div>⚔ ${f0(us.dmgMin)}–${f0(us.dmgMax)} · 🛡 ${f1(us.armor)} · ✨ ${Math.round(us.magicResist * 100)}%${us.ms ? ` · 👟 ${f0(us.ms)}` : ''}</div><div>BAT ${u.def.bat}s · range ${f0(us.range)}${u.flags.invuln ? ' · <i>invulnerable</i>' : ''}</div>${u.isHero ? `<div class="its">${u.items.filter(Boolean).map(i => i.item.icon).join(' ')}</div>` : ''}`); } else ins.classList.add('hidden');
    if (w.over && !this.endShown && (this.overAt = (this.overAt || 0) + 0.1) > 3) { this.endShown = true; this.showEnd(); }
  }
  drawOverlay() {
    const g = this.g, w = g.world, c = this.octx, d = this.dpr, me = g.hero;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [, v] of g.views) {
      const u = v.u; if (!v.shown || v.behind || u.dead || u.kind === 'fountain') continue;
      const hp = Math.max(0, u.hp / u.stats.maxHp), z = Math.min(1.25, Math.max(0.7, v.ppm / 38));
      const W = (u.isHero ? 92 : u.isBuilding ? 100 : u.kind === 'boss' ? 110 : 38) * z, H = (u.isHero ? 10 : u.isBuilding ? 8 : 4.5) * z, x = v.sx - W / 2, y = v.sy - H - (u.isHero ? 6 : 2);
      if (!u.isHero && !u.isBuilding && hp >= 1 && u.kind !== 'boss') continue;
      c.fillStyle = 'rgba(0,0,0,.72)'; c.fillRect(x - 1.5, y - 1.5, W + 3, H + 3 + (u.isHero ? 4 * z : 0));
      c.fillStyle = u === me ? '#58e868' : u.team === g.team ? '#3fbf4f' : u.team === TEAM.NEUTRAL ? '#e0b040' : '#e0483e'; c.fillRect(x, y, W * hp, H);
      let sh = 0; for (const m of u.mods) if (m.shield > 0) sh += m.shield; if (sh > 0) { c.fillStyle = 'rgba(190,230,255,.9)'; c.fillRect(x, y, Math.min(W, (W * sh) / u.stats.maxHp), H * 0.45); }
      if (u.isHero) {
        c.fillStyle = 'rgba(0,0,0,.45)'; for (let k = 250; k < u.stats.maxHp; k += 250) c.fillRect(x + (W * k) / u.stats.maxHp, y, k % 1000 === 0 ? 1.6 : 0.8, H);
        c.fillStyle = '#4a8cf0'; c.fillRect(x, y + H + 1, W * (u.stats.maxMana ? u.mana / u.stats.maxMana : 0), 3 * z);
        c.font = `600 ${11 * z}px Inter, sans-serif`; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; const label = `${u.level}  ${u.def.name}`; c.strokeText(label, v.sx, y - 9 * z); c.fillStyle = u.team === g.team ? '#d8ffd8' : '#ffd0c8'; c.fillText(label, v.sx, y - 9 * z);
        const f = u.flags, st = f.stun ? 'STUNNED' : f.sleep ? 'ASLEEP' : f.hex ? 'HEXED' : f.root ? 'ROOTED' : f.silence ? 'SILENCED' : f.mimmune ? 'SPELL IMMUNE' : f.invis ? 'INVISIBLE' : '';
        if (st) { c.font = `700 ${10 * z}px Inter, sans-serif`; c.strokeText(st, v.sx, y - 22 * z); c.fillStyle = f.mimmune || f.invis ? '#ffe0a0' : '#ffb040'; c.fillText(st, v.sx, y - 22 * z); }
        if (u.channel || u.cast) { const k = u.channel ? u.channel.t / u.channel.spec.duration : 0; if (u.channel) { c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(x, y + H + 8 * z, W, 4 * z); c.fillStyle = '#ffe070'; c.fillRect(x, y + H + 8 * z, W * k, 4 * z); } }
      }
    }
    const cam = g.gfx.camera, v3 = this.v3;
    for (const t of g.texts) {
      const k = t.t / t.life; v3.set(t.x * S, 1.9 + k * 1.3, t.y * S).project(cam); if (v3.z > 1) continue;
      const sx = (v3.x * 0.5 + 0.5) * innerWidth + t.ox, sy = (-v3.y * 0.5 + 0.5) * innerHeight;
      c.globalAlpha = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1; c.font = `700 ${t.size}px Inter, sans-serif`; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.9)'; c.strokeText(t.str, sx, sy); c.fillStyle = t.color; c.fillText(t.str, sx, sy);
    }
    c.globalAlpha = 1;
    if (g.learn && !me.skillPoints) g.learn = null;
    document.body.style.cursor = g.targeting ? 'crosshair' : g.hover && g.hover.team !== g.team ? 'pointer' : 'default';
  }
}
