// Boot: hero-select menu, settings, portraits, and the frame loop.
import './ui/style.css';
import * as THREE from 'three';
import { Gfx } from './render/scene.js';
import { buildHero } from './render/models.js';
import { HEROES, HERO_BY_ID } from './data/heroes.js';
import { C, TEAM_CSS } from './data/constants.js';
import { Hud, $, el, hex, ico, descHtml, keyName } from './ui/hud.js';
import { Game } from './game.js';
import { Sfx } from './audio.js';

const Q = new URLSearchParams(location.search);
const store = { get() { try { return JSON.parse(localStorage.getItem('veilbreak') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('veilbreak', JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const DEFAULT_KEYS = { q: 'KeyQ', w: 'KeyW', e: 'KeyE', r: 'KeyR', i1: 'Digit1', i2: 'Digit2', i3: 'Digit3', i4: 'Digit4', i5: 'Digit5', i6: 'Digit6', attack: 'KeyA', stop: 'KeyS', hold: 'KeyH', learn: 'KeyO', shop: 'KeyB', score: 'Tab', center: 'Space', lock: 'KeyY', glyph: 'KeyJ', buyback: 'KeyN', pause: 'KeyP', mute: 'KeyM' };
const KEY_LABELS = { q: 'Ability 1', w: 'Ability 2', e: 'Ability 3', r: 'Ultimate', i1: 'Item 1', i2: 'Item 2', i3: 'Item 3', i4: 'Item 4', i5: 'Item 5', i6: 'Item 6', attack: 'Attack-move', stop: 'Stop', hold: 'Hold position', learn: 'Learn ability', shop: 'Shop', score: 'Scoreboard', center: 'Centre camera', lock: 'Camera lock', glyph: 'Fortify', buyback: 'Buyback', pause: 'Pause', mute: 'Mute' };
const saved = store.get();
const settings = { quality: 'high', volume: 0.5, edgePan: true, quickcast: false, autoAttack: 1, rightClickDeny: true, camSpeed: 1, difficulty: 1, lane: 'mid', team: 0, hero: 'krag', ...saved, keys: { ...DEFAULT_KEYS, ...(saved.keys || {}) } };
if (Q.get('q')) settings.quality = Q.get('q');
const sfx = new Sfx(); sfx.setVol(settings.volume);
let gfx = null, game = null, last = performance.now(), lastCfg = null;

function makePortraits() {
  const out = {};
  try {
    const cv = document.createElement('canvas'); cv.width = 176; cv.height = 208;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 176 / 208, 0.1, 50), key = new THREE.DirectionalLight(0xfff2dc, 2.6), rim = new THREE.DirectionalLight(0x88aaff, 1.6);
    key.position.set(3, 4, 2.5); rim.position.set(-3, 2, -3); sc.add(key, rim, new THREE.HemisphereLight(0xdde8ff, 0x332820, 1.1));
    const fake = { unitMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.15, flatShading: true }), glowMat: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    for (const h of HEROES) {
      const v = buildHero(h, fake); v.root.rotation.y = -0.5; v.armR.rotation.z = 0.55; v.armL.rotation.z = 0.15; sc.add(v.root);
      const H = v.height; cam.position.set(H * 1.9, H * 0.86, H * 0.75); cam.lookAt(0, H * 0.6, 0);
      r.render(sc, cam); out[h.id] = cv.toDataURL('image/png'); sc.remove(v.root);
    }
    r.dispose(); r.forceContextLoss();
  } catch (e) { console.warn('portraits unavailable', e); }
  return out;
}
const portraits = makePortraits();
const hud = new Hud(portraits, sfx, { restart: () => startMatch(lastCfg, true), menu: () => showMenu() });

// ------------------------------------------------------------------ menu
function showMenu() {
  if (game) { game.destroy(); hud.detach(); game = null; }
  const m = $('#menu'); m.classList.remove('hidden'); document.body.style.cursor = 'default';
  const groups = [['str', 'Strength', '#ff8a7a'], ['agi', 'Agility', '#8ae07a'], ['int', 'Intelligence', '#7ac0ff']];
  m.innerHTML = `<div class="left"><div class="logo">VEILBREAK</div><div class="tag">5 v 5 · THREE LANES · ONE HEARTSTONE — choose your champion</div>
    ${groups.map(([k, n, c]) => `<div class="grp" style="color:${c}">${n}</div><div class="hgrid">${HEROES.filter(h => h.primary === k).map(h => `<div class="hc" data-id="${h.id}" style="--c:${hex(h.color)}"><img src="${portraits[h.id] || ''}" alt=""><b>${h.name}</b></div>`).join('')}</div>`).join('')}
    <p style="color:#6f7a8c;margin-top:18px;max-width:640px">Right-click to move and attack · Shift queues orders · Q W E R abilities · 1–6 items · B shop · Tab scoreboard · F1 all controls. Destroy the enemy towers lane by lane, then shatter their Heartstone.</p></div>
    <div class="detail" id="detail"></div>`;
  for (const c of m.querySelectorAll('.hc')) c.onclick = () => { settings.hero = c.dataset.id; sfx.play('ui'); renderDetail(); };
  renderDetail();
}
function renderDetail() {
  const h = HERO_BY_ID[settings.hero] || HEROES[0], d = $('#detail'), r = (a, b) => `<div class="tr"><span>${a}</span><span>${b}</span></div>`;
  for (const c of document.querySelectorAll('.hc')) c.classList.toggle('sel', c.dataset.id === h.id);
  const hp = C.HP_BASE + h.str * C.HP_PER_STR, mp = C.MANA_BASE + h.int * C.MANA_PER_INT, pa = h[h.primary];
  const seg = (key, opts) => `<div class="seg">${opts.map(([v, n]) => `<button data-k="${key}" data-v="${v}" class="${String(settings[key]) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  d.style.setProperty('--c', hex(h.color));
  d.innerHTML = `<div class="top"><div class="pt"><img src="${portraits[h.id] || ''}" alt=""></div><div><h2>${h.name}</h2><div style="color:#9aa6ba">${h.title}</div><div class="role">${h.role} · ${h.melee ? 'Melee' : 'Ranged'}</div>
      <div class="attrs"><span style="color:#ff8a7a">STR ${h.str} <small>+${h.strGain}</small></span><span style="color:#8ae07a">AGI ${h.agi} <small>+${h.agiGain}</small></span><span style="color:#7ac0ff">INT ${h.int} <small>+${h.intGain}</small></span></div></div></div>
    <div class="sgrid">${r('Health', hp)}${r('Mana', mp)}${r('Damage', `${h.dmg[0] + pa}–${h.dmg[1] + pa}`)}${r('Armor', (h.armor + h.agi * C.ARMOR_PER_AGI).toFixed(1))}${r('Move speed', h.ms)}${r('Attack range', h.range)}${r('Base attack time', h.bat + 's')}${r('Attack point', h.attackPoint + 's')}${r('Turn rate', h.turnRate + ' rad/s')}${r('Projectile', h.projSpeed || 'melee')}</div>
    <div class="alist">${h.abilities.map(a => `<div class="arow"><div class="ic">${ico(a.icon, a.color)}</div><div><b>${a.key} · ${a.name}</b>${a.ult ? ' <span style="color:#ffd84a">ULTIMATE</span>' : a.type === 'passive' ? ' <span style="color:#9aa6ba">passive</span>' : ''}<p>${descHtml(a, 0)}</p></div></div>`).join('')}</div>
    <div class="opts"><span>Side</span>${seg('team', [[0, 'Dawn'], [1, 'Dusk']])}<span>Lane</span>${seg('lane', [['top', 'Top'], ['mid', 'Middle'], ['bot', 'Bottom']])}<span>Bots</span>${seg('difficulty', [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']])}<span>Graphics</span>${seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']])}</div>
    <button id="startbtn">ENTER BATTLE</button>`;
  for (const b of d.querySelectorAll('.seg button')) b.onclick = () => { const k = b.dataset.k; settings[k] = k === 'lane' || k === 'quality' ? b.dataset.v : +b.dataset.v; store.set(settings); sfx.play('ui'); renderDetail(); };
  $('#startbtn').onclick = () => { store.set(settings); sfx.ctx(); startMatch(makeCfg()); };
}
function makeCfg() {
  const seed = (Math.random() * 1e9) | 0, me = HERO_BY_ID[settings.hero] || HEROES[0], pool = HEROES.filter(h => h !== me).sort(() => Math.random() - 0.5);
  const heroes = [];
  for (let t = 0; t < 2; t++) {
    const lanes = ['top', 'top', 'mid', 'bot', 'bot'];
    if (t === settings.team) { lanes.splice(lanes.indexOf(settings.lane), 1); heroes.push({ id: me.id, team: t, lane: settings.lane, player: true }); }
    while (lanes.length) heroes.push({ id: pool.pop().id, team: t, lane: lanes.shift() });
  }
  return { seed, heroes, difficulty: settings.difficulty, autoplay: Q.has('autoplay'), speed: +(Q.get('speed') || 1), ff: +(Q.get('ff') || 0) };
}
function startMatch(cfg, again) {
  if (again) cfg = { ...cfg, seed: (Math.random() * 1e9) | 0 };
  lastCfg = cfg; $('#menu').classList.add('hidden'); $('#end').classList.add('hidden'); $('#loading').classList.remove('hidden');
  setTimeout(() => {
    if (game) { game.destroy(); hud.detach(); }
    if (!gfx || gfx.qName !== settings.quality) { if (gfx) gfx.renderer.dispose(); gfx = new Gfx($('#gl'), settings.quality); }
    hud.endShown = false; hud.overAt = undefined;
    game = new Game({ gfx, hud, sfx, cfg, settings }); window.__game = game;
    $('#loading').classList.add('hidden');
  }, 60);
}

// ------------------------------------------------------------------ static modals
$('#help').innerHTML = `<div class="card"><h2>Controls</h2><div class="keys">
  ${[['Right-click', 'Move · attack an enemy · deny an allied creep below half health'], ['Shift + any order', 'Queue it after the current action (moves, attacks, spells, items)'], ['Q W E R', 'Abilities (press again or Alt+key to self-cast ally spells)'], ['O then Q/W/E/R', 'Spend a skill point (or click the + above an ability). Ctrl+key also works, but Ctrl+W closes a browser tab'], ['1 – 6', 'Use items · right-click an item to sell near the Wellspring'], ['A then click', 'Attack-move, or force-attack the unit you click'], ['S / H', 'Stop / hold position. A new order during an attack or cast recovery cancels the animation'], ['B', 'Shop. Away from base, purchases go to your stash and the courier flies them to you'], ['Gate Scroll', 'Target a friendly structure (minimap works) · press its key twice to go home'], ['J / N', 'Fortify your structures · buy back while dead'], ['Tab', 'Scoreboard'], ['Space / Y', 'Centre and lock camera · toggle camera lock'], ['Arrows / screen edge / wheel', 'Pan and zoom the camera'], ['Minimap', 'Left-click to look · right-click to move'], ['Left-click a unit', 'Inspect its stats'], ['M / P / Esc', 'Mute · pause · menu (key bindings and options are in the pause menu)']].map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join('')}
  </div><button id="helpx">Close</button></div>`;
$('#helpx').onclick = () => hud.toggleHelp();
$('#pause').innerHTML = `<div class="card"><h2>Paused</h2><div class="col"><button id="p-resume">Resume</button><button id="p-help">Controls</button>
  <label>Volume <input id="p-vol" type="range" min="0" max="1" step="0.05" value="${settings.volume}"></label>
  <label>Auto-attack <select id="p-auto"><option value="0">Never</option><option value="1">Standard (not after Stop)</option><option value="2">Always</option></select></label>
  <label>Quick cast (cast at cursor on key press) <input id="p-quick" type="checkbox" ${settings.quickcast ? 'checked' : ''}></label>
  <label>Right-click denies allied creeps <input id="p-deny" type="checkbox" ${settings.rightClickDeny ? 'checked' : ''}></label>
  <label>Edge-of-screen camera pan <input id="p-edge" type="checkbox" ${settings.edgePan ? 'checked' : ''}></label>
  <label>Camera pan speed <input id="p-cam" type="range" min="0.5" max="2" step="0.1" value="${settings.camSpeed}"></label>
  <details><summary>Key bindings (click a key, then press the new one)</summary><div class="kb" id="p-keys"></div><button id="p-keyreset">Reset to defaults</button></details>
  <button id="p-full">Toggle fullscreen</button><button id="p-restart">Restart match</button><button id="p-menu">Quit to hero select</button></div></div>`;
const save = () => store.set(settings);
$('#p-resume').onclick = () => hud.togglePause(); $('#p-help').onclick = () => hud.toggleHelp();
$('#p-vol').oninput = e => { settings.volume = +e.target.value; sfx.setVol(settings.volume); save(); };
$('#p-auto').value = String(settings.autoAttack); $('#p-auto').onchange = e => { settings.autoAttack = +e.target.value; save(); };
$('#p-edge').onchange = e => { settings.edgePan = e.target.checked; save(); }; $('#p-quick').onchange = e => { settings.quickcast = e.target.checked; save(); };
$('#p-deny').onchange = e => { settings.rightClickDeny = e.target.checked; save(); }; $('#p-cam').oninput = e => { settings.camSpeed = +e.target.value; save(); };
function renderKeys() {
  const box = $('#p-keys'); box.innerHTML = '';
  for (const a in DEFAULT_KEYS) {
    const b = el('button', '', keyName(settings.keys[a])); box.append(el('span', '', KEY_LABELS[a]), b);
    b.onclick = () => {
      b.classList.add('wait'); b.textContent = '…';
      const grab = e => {
        e.preventDefault(); e.stopImmediatePropagation(); removeEventListener('keydown', grab, true);
        if (e.code !== 'Escape') { const other = Object.keys(settings.keys).find(k => settings.keys[k] === e.code); if (other) settings.keys[other] = settings.keys[a]; settings.keys[a] = e.code; save(); hud.relabel(); }
        renderKeys();
      };
      addEventListener('keydown', grab, true);
    };
  }
}
renderKeys(); $('#p-keyreset').onclick = () => { settings.keys = { ...DEFAULT_KEYS }; save(); hud.relabel(); renderKeys(); };
$('#p-full').onclick = () => { try { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch(() => {}); } catch { /* not allowed here */ } };
$('#p-restart').onclick = () => { $('#pause').classList.add('hidden'); startMatch(lastCfg, true); }; $('#p-menu').onclick = () => { $('#pause').classList.add('hidden'); showMenu(); };

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (game) { try { game.frame(dt); } catch (e) { console.error(e); if (!loop.err) { loop.err = true; hud.msg('Runtime error: ' + e.message, '#ff6a5a'); } } }
}
requestAnimationFrame(loop);
if (Q.has('auto')) { if (Q.get('hero')) settings.hero = Q.get('hero'); startMatch(makeCfg()); } else showMenu();
