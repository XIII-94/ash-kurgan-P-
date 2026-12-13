import {
  CLASSES, TALENT_TREES, RELICS, RELIC_SETS, FORMULAS,
  GameState, getDerivedStats, listSaveSlots, saveToSlot, loadFromSlot, saveSettings
} from './state.js';
import { Audio } from './audio.js';
import { VFX } from './vfx.js';
import { setLanguage, t, loc, getLanguage } from './i18n.js';

let tooltipTimer = null;

export function initUI(handlers) {
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => { const m = document.getElementById(btn.getAttribute('data-close')); if (m) m.hidden = true; });
  });
  document.querySelectorAll('.mobile-collapse-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-target'));
      if (target) btn.setAttribute('aria-expanded', String(!target.classList.toggle('collapsed')));
    });
  });

  document.addEventListener('mousemove', (e) => {
    const btn = e.target.closest?.('.tilt-btn');
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    btn.style.transform = `perspective(500px) rotateX(${((e.clientY - r.top) / r.height - 0.5) * -12}deg) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 12}deg)`;
  });
  document.addEventListener('mouseout', (e) => { const btn = e.target.closest?.('.tilt-btn'); if (btn) btn.style.transform = ''; });

  const setQ = document.getElementById('set-quality'), setM = document.getElementById('set-music'), setS = document.getElementById('set-sfx');
  const setCb = document.getElementById('set-cb'), setF = document.getElementById('set-font'), setL = document.getElementById('set-lang');
  setQ?.addEventListener('change', () => { GameState.settings.quality = setQ.value; saveSettings(); VFX.resize(); });
  setM?.addEventListener('input', () => { GameState.settings.musicVol = Number(setM.value) / 100; document.getElementById('val-music').textContent = `${setM.value}%`; saveSettings(); Audio.applyVolumes(); });
  setS?.addEventListener('input', () => { GameState.settings.sfxVol = Number(setS.value) / 100; document.getElementById('val-sfx').textContent = `${setS.value}%`; saveSettings(); Audio.applyVolumes(); });
  setCb?.addEventListener('change', () => { GameState.settings.colorblind = setCb.value; document.documentElement.setAttribute('data-cb', setCb.value); saveSettings(); });
  setF?.addEventListener('change', () => { GameState.settings.fontSize = setF.value; document.documentElement.setAttribute('data-font', setF.value); saveSettings(); });
  setL?.addEventListener('change', () => { GameState.settings.lang = setL.value; saveSettings(); setLanguage(setL.value); });

  document.getElementById('btn-talents')?.addEventListener('click', () => { renderTalentsModal(); openModal('modal-talents'); });
  document.getElementById('btn-gear')?.addEventListener('click', () => { renderGearModal(); openModal('modal-gear'); });
  document.getElementById('btn-chronicle')?.addEventListener('click', () => { renderChronicleModal(); openModal('modal-chronicle'); });
  document.getElementById('btn-saves')?.addEventListener('click', () => { renderSavesModal(handlers.onLoadRun); openModal('modal-saves'); });
  document.getElementById('btn-saves-hud')?.addEventListener('click', () => { renderSavesModal(handlers.onLoadRun); openModal('modal-saves'); });
  document.getElementById('btn-menu-hud')?.addEventListener('click', () => { if (handlers.onReturnMenu) handlers.onReturnMenu(); });
  document.getElementById('btn-settings-hud')?.addEventListener('click', () => openModal('modal-settings'));
  document.getElementById('btn-settings-menu')?.addEventListener('click', () => openModal('modal-settings'));
}

export function openModal(id) { const m = document.getElementById(id); if (m) m.hidden = false; }

export function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  document.getElementById(screenId)?.classList.add('active');
  const hud = document.getElementById('top-hud'); if (hud) hud.hidden = screenId === 'screen-menu';
  if (screenId === 'screen-menu') updateContinueButton();
}

export function updateContinueButton() {
  const btn = document.getElementById('btn-continue-run');
  if (!btn) return;
  const auto = listSaveSlots().find((s) => s.slot === 'auto');
  if (!auto || auto.empty) { btn.hidden = true; return; }
  const cls = CLASSES[auto.classId];
  const clsName = cls ? loc(cls, 'name') : '';
  btn.hidden = false;
  btn.textContent = `${t('continueRun')} (${clsName} · ${t('chapterShort')} ${auto.chapter})`;
}

export function renderClassSelector(selectedId, onSelect) {
  const grid = document.getElementById('class-grid'); if (!grid) return;
  grid.innerHTML = '';
  const isEn = getLanguage() === 'en';
  Object.values(CLASSES).forEach((cls) => {
    const card = document.createElement('div');
    card.className = `class-card ${cls.id === selectedId ? 'selected' : ''}`;
    card.innerHTML = `<img src="./assets/portraits/${cls.id}.webp" alt="" style="width:72px;height:72px;border-radius:10px;object-fit:cover;border:1px solid var(--panel-border);float:right;margin-left:10px;" onerror="this.style.display='none'" /><h3>${cls.icon} ${loc(cls, 'name')}</h3><p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:8px;">${loc(cls, 'desc')}</p><small>HP: ${cls.hp} · ${isEn ? 'Atk' : 'Атака'}: ${cls.atk} · ${isEn ? 'Crit' : 'Крит'}: ${Math.round(cls.crit * 100)}%</small>`;
    card.onclick = () => { Audio.playTick(); onSelect(cls.id); };
    grid.appendChild(card);
  });
}

export function updateTopHUD() {
  const run = GameState.run; if (!run) return;
  document.getElementById('hud-chapter').textContent = `${t('chapterShort')} ${run.chapter}/10`;
  document.getElementById('hud-level').textContent = `${t('levelShort')} ${run.level}`;
  document.getElementById('hud-gold').textContent = `${run.gold} 🪙`;
  document.getElementById('hud-align').textContent = `${run.align >= 0 ? '☀️' : '🔥'} ${run.align}`;
  const badge = document.getElementById('talent-pts-badge');
  if (badge) { badge.hidden = run.talentPoints <= 0; badge.textContent = String(run.talentPoints); }

  const strip = document.getElementById('map-relics-strip');
  if (strip) {
    strip.innerHTML = '';
    run.relics.forEach((rid) => {
      const r = RELICS.find((x) => x.id === rid); if (!r) return;
      const chip = document.createElement('span'); chip.className = 'relic-chip'; chip.textContent = r.icon;
      attachTooltip(chip, `${r.icon} ${loc(r, 'name')}`, loc(r, 'desc')); strip.appendChild(chip);
    });
  }
}

export function updateCombatUI(combat, onUseSkill) {
  const run = GameState.run, derived = getDerivedStats(run), cls = CLASSES[run.classId];
  document.getElementById('hero-name').textContent = `${cls.icon} ${loc(cls, 'name')}`;
  document.getElementById('hero-portrait').innerHTML = buildUnitPortrait(cls.id, cls.icon, '#e5a93c');
  document.getElementById('hero-portrait').classList.toggle('low-hp', run.hp / derived.maxHp < 0.3);
  document.getElementById('hero-shield-dome').hidden = combat.heroShield <= 0;

  setBar('hero-hp', run.hp, derived.maxHp, `${run.hp} / ${derived.maxHp}`, true);
  setBar('hero-shield', combat.heroShield, Math.round(derived.maxHp * derived.shieldCap), `${t('shieldLabel')}: ${combat.heroShield}`);
  const maxManaD = derived.maxMana;
  setBar('hero-mana', combat.heroMana, maxManaD, `${t('manaLabel')}: ${combat.heroMana} / ${maxManaD}`);
  const xpNeed = FORMULAS.xpToNext(run.level);
  setBar('hero-xp', run.xp, xpNeed, `XP: ${run.xp} / ${xpNeed}`);

  const fatEl = document.getElementById('fatigue-badge');
  const fatPct = combat.turnCount > FORMULAS.fatigueStartTurn ? Math.min(60, (combat.turnCount - FORMULAS.fatigueStartTurn) * 6) : 0;
  if (fatEl) { fatEl.hidden = fatPct === 0; fatEl.textContent = `${t('fatigueLabel')}: -${fatPct}%`; }

  const ultBtn = document.getElementById('btn-ultimate'), ultReady = combat.ultCharge >= derived.ultNeed;
  if (ultBtn) {
    ultBtn.disabled = !ultReady;
    const uName = loc(cls, 'ultName');
    document.getElementById('ult-label').textContent = ultReady ? `⚡ ${uName} (${t('ultReady')})` : `${uName} (${combat.ultCharge}/${derived.ultNeed})`;
    document.getElementById('ult-bar').style.width = `${Math.min(100, (combat.ultCharge / derived.ultNeed) * 100)}%`;
  }

  const skillsBar = document.getElementById('skills-bar');
  if (skillsBar) {
    skillsBar.innerHTML = '';
    cls.skills.forEach((sk, idx) => {
      const unlocked = run.level >= sk.unlockLvl;
      const b = document.createElement('button'); b.className = 'skill-btn tilt-btn'; b.disabled = !unlocked || combat.heroMana < sk.mana;
      b.innerHTML = `<strong>${loc(sk, 'name')}</strong><small>${unlocked ? t('manaCost', { n: sk.mana }) : t('unlockLvl', { n: sk.unlockLvl })}</small>`;
      attachTooltip(b, loc(sk, 'name'), loc(sk, 'desc')); b.onclick = () => onUseSkill(idx); skillsBar.appendChild(b);
    });
  }

  const en = combat.enemy;
  if (en) {
    document.getElementById('enemy-name').textContent = en.name;
    const bossPortraits = {
      1: 'boss_warrior', 2: 'boss_2', 3: 'enemy_elite', 4: 'boss_4', 5: 'boss_caster',
      6: 'boss_6', 7: 'boss_7', 8: 'boss_8', 9: 'boss_9', 10: 'boss_10'
    };
    const enemyAsset = en.isBoss
      ? (bossPortraits[run.chapter] || 'boss_warrior')
      : (en.portrait || (en.kind === 'elite' ? 'enemy_elite' : 'enemy_normal'));
    document.getElementById('enemy-portrait').innerHTML = buildUnitPortrait(enemyAsset, en.icon || (en.isBoss ? '👑' : '💀'), en.phase >= 2 ? '#ff3b3b' : '#b55cff');
    document.getElementById('boss-aura').hidden = !(en.isBoss && en.phase >= 2);
    const pBadge = document.getElementById('enemy-phase-badge');
    if (pBadge) { pBadge.hidden = !en.isBoss; pBadge.textContent = `${t('phaseLabel')} ${en.phase}/3`; }
    setBar('enemy-hp', en.hp, en.maxHp, `${en.hp} / ${en.maxHp}`, true);
    setBar('enemy-shield', en.shield, Math.max(20, en.shield), `${t('shieldLabel')}: ${en.shield}`);

    const intentBox = document.getElementById('enemy-intent');
    const intentMap = {
      attack: { cls: 'atk', icon: '⚔️', title: `${t('intentAtk')} (${en.atk})` },
      shield: { cls: 'def', icon: '🛡️', title: t('intentShield') },
      curse:  { cls: 'debuff', icon: '💀', title: t('intentCurse') },
      heavy:  { cls: 'atk', icon: '💢', title: `${t('intentHeavy')} (${Math.round(en.atk * 1.6)})` },
      debuff: { cls: 'debuff', icon: { burn: '🔥', weaken: '⬇️', bleed: '🩸', freeze: '❄️', vuln: '🎯' }[en.debuff] || '🌀', title: `${t('intentDebuff')} (${Math.round(en.atk * 0.5)})` }
    }[en.intent] || { cls: 'atk', icon: '⚔️', title: t('intentAtk') };
    intentBox.className = `intent-box ${intentMap.cls}`;
    document.getElementById('intent-icon').textContent = intentMap.icon;
    document.getElementById('intent-title').textContent = intentMap.title;
    document.getElementById('intent-cd').textContent = t('inTurns', { n: en.cd });
    renderStatuses('enemy-statuses', en.statuses);
  }
  renderStatuses('hero-statuses', combat.heroStatuses);
  updateTopHUD();
}

function setBar(prefix, val, max, text, hasTrail = false) {
  const pct = Math.max(0, Math.min(100, (val / Math.max(1, max)) * 100));
  const fill = document.getElementById(`${prefix}-fill`), txt = document.getElementById(`${prefix}-text`);
  if (fill) fill.style.width = `${pct}%`; if (txt) txt.textContent = text;
  if (hasTrail) { const tr = document.getElementById(`${prefix}-trail`); if (tr) tr.style.width = `${pct}%`; }
}

function renderStatuses(containerId, st) {
  const el = document.getElementById(containerId); if (!el) return;
  const icons = { burn: '🔥', freeze: '❄️', weaken: '⬇️', vuln: '🎯', poison: '☠️', bleed: '🩸' };
  const tips = getLanguage() === 'en'
    ? { burn: 'Burn: damage each turn', freeze: 'Frozen / Frostbite: skips turn (enemy) or halves mana gain (hero)', weaken: 'Weaken: -25% damage dealt', vuln: 'Vulnerable: +20% damage taken', poison: 'Poison: damage each turn, decays by 1', bleed: 'Bleed: 2× stacks damage each turn' }
    : { burn: 'Ожог: урон каждый ход', freeze: 'Заморозка / Обморожение: пропуск хода (враг) или вдвое меньше маны (герой)', weaken: 'Ослабление: -25% наносимого урона', vuln: 'Уязвимость: +20% получаемого урона', poison: 'Яд: урон каждый ход, слабеет на 1', bleed: 'Кровотечение: урон 2× стаков каждый ход' };
  el.innerHTML = Object.entries(st).filter(([, v]) => v > 0).map(([k, v]) => `<span class="status-chip" title="${tips[k] || k}">${icons[k] || ''} ${v}</span>`).join('');
}

function buildUnitPortrait(assetKey, glyph, accent) {
  const svg = buildUnitSVG(glyph, accent);
  if (!assetKey) return svg;
  return `<img src="./assets/portraits/${assetKey}.webp" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.outerHTML=decodeURIComponent('${encodeURIComponent(svg)}')" />`;
}

function buildUnitSVG(glyph, accent) {
  return `<svg viewBox="0 0 120 120" width="100%" height="100%"><defs><radialGradient id="ug" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.35"/><stop offset="100%" stop-color="#0d0a14"/></radialGradient></defs><rect width="120" height="120" fill="url(#ug)"/><circle cx="60" cy="56" r="34" fill="rgba(255,255,255,0.06)" stroke="${accent}" stroke-width="2"/><text x="60" y="70" text-anchor="middle" font-size="42">${glyph}</text></svg>`;
}

export function renderTalentsModal() {
  const run = GameState.run; if (!run) return;
  document.getElementById('talents-points-label').textContent = `(${t('pointsLabel')}: ${run.talentPoints})`;
  const host = document.getElementById('talents-trees'); host.innerHTML = '';
  Object.values(TALENT_TREES).forEach((branch) => {
    const col = document.createElement('div'); col.className = 'talent-branch'; col.innerHTML = `<h3>${loc(branch, 'name')}</h3>`;
    branch.nodes.forEach((node) => {
      const owned = run.talents.includes(node.id);
      const b = document.createElement('button'); b.className = `talent-node ${owned ? 'owned' : ''}`; b.disabled = owned || run.talentPoints <= 0;
      b.innerHTML = `<strong>${loc(node, 'name')}</strong><br><small>${loc(node, 'desc')}</small>`;
      b.onclick = () => { run.talents.push(node.id); run.talentPoints--; Audio.playLevelUp(); saveToSlot('auto'); renderTalentsModal(); updateTopHUD(); };
      col.appendChild(b);
    });
    host.appendChild(col);
  });
}

export function renderGearModal() {
  const run = GameState.run; if (!run) return;
  if (!Array.isArray(run.relicBag)) run.relicBag = [];
  const slotsEl = document.getElementById('gear-slots'), bagEl = document.getElementById('gear-bag');
  const relActEl = document.getElementById('relic-active-list'), relBagEl = document.getElementById('relic-bag-list');
  const setsEl = document.getElementById('relic-sets-view');

  const slotNames = { weapon: t('slotWeapon'), armor: t('slotArmor'), amulet: t('slotAmulet') };
  const refreshAfterChange = () => {
    const d = getDerivedStats(run);
    if (run.hp > d.maxHp) run.hp = d.maxHp;
    saveToSlot('auto');
    renderGearModal();
    updateTopHUD();
    window.dispatchEvent(new CustomEvent('ashkurgan:statsChanged'));
  };

  slotsEl.innerHTML = `<h3>${t('equippedTitle')}</h3>`;
  ['weapon', 'armor', 'amulet'].forEach((slot) => {
    const eq = run.equipment[slot], div = document.createElement('div');
    div.className = 'gear-slot-card';
    div.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;';
    const info = document.createElement('span');
    info.innerHTML = `<strong>${slotNames[slot]}:</strong> ${eq ? `${loc(eq, 'name')} (${loc(eq, 'desc') || `+${eq.atk || eq.hp || 0}`})` : t('emptySlot')}`;
    div.appendChild(info);
    if (eq) {
      const unBtn = document.createElement('button');
      unBtn.className = 'btn-small';
      unBtn.textContent = t('unequipBtn');
      unBtn.onclick = () => {
        Audio.playTick();
        run.bag.push(eq);
        run.equipment[slot] = null;
        refreshAfterChange();
      };
      div.appendChild(unBtn);
    }
    slotsEl.appendChild(div);
  });

  bagEl.innerHTML = `<h3>${t('bagTitle')}</h3>`;
  if (!run.bag.length) bagEl.innerHTML += `<p class="muted">${t('bagEmpty')}</p>`;
  run.bag.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = 'bag-item';
    div.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;';
    const info = document.createElement('span');
    info.innerHTML = `<strong>${loc(item, 'name')}</strong> (${slotNames[item.slot] || item.slot})`;
    div.appendChild(info);
    const eqBtn = document.createElement('button');
    eqBtn.className = 'btn-small';
    eqBtn.textContent = t('equipBtn');
    eqBtn.onclick = () => {
      Audio.playTick();
      const prev = run.equipment[item.slot];
      run.equipment[item.slot] = item;
      run.bag.splice(idx, 1);
      if (prev) run.bag.push(prev);
      refreshAfterChange();
    };
    div.appendChild(eqBtn);
    bagEl.appendChild(div);
  });

  if (relActEl) {
    relActEl.innerHTML = `<h3>${t('activeRelicsTitle')}</h3>`;
    if (!run.relics.length) relActEl.innerHTML += `<p class="muted">${t('noRelicsEquipped')}</p>`;
    run.relics.forEach((rid, idx) => {
      const r = RELICS.find((x) => x.id === rid);
      if (!r) return;
      const div = document.createElement('div');
      div.className = 'gear-slot-card';
      div.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;';
      const info = document.createElement('span');
      info.innerHTML = `${r.icon} <strong>${loc(r, 'name')}</strong> <small class="muted">(${loc(r, 'desc')})</small>`;
      div.appendChild(info);
      const unBtn = document.createElement('button');
      unBtn.className = 'btn-small';
      unBtn.textContent = t('unequipBtn');
      unBtn.onclick = () => {
        Audio.playTick();
        run.relics.splice(idx, 1);
        run.relicBag.push(rid);
        refreshAfterChange();
      };
      div.appendChild(unBtn);
      relActEl.appendChild(div);
    });
  }

  if (relBagEl) {
    relBagEl.innerHTML = `<h3>${t('bagRelicsTitle')}</h3>`;
    if (!run.relicBag.length) relBagEl.innerHTML += `<p class="muted">${t('noRelicsBag')}</p>`;
    run.relicBag.forEach((rid, idx) => {
      const r = RELICS.find((x) => x.id === rid);
      if (!r) return;
      const div = document.createElement('div');
      div.className = 'bag-item';
      div.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;';
      const info = document.createElement('span');
      info.innerHTML = `${r.icon} <strong>${loc(r, 'name')}</strong> <small class="muted">(${loc(r, 'desc')})</small>`;
      div.appendChild(info);
      const eqBtn = document.createElement('button');
      eqBtn.className = 'btn-small';
      eqBtn.textContent = t('equipBtn');
      eqBtn.onclick = () => {
        Audio.playTick();
        run.relicBag.splice(idx, 1);
        run.relics.push(rid);
        refreshAfterChange();
      };
      div.appendChild(eqBtn);
      relBagEl.appendChild(div);
    });
  }

  const derived = getDerivedStats(run);
  setsEl.innerHTML = Object.entries(RELIC_SETS).map(([k, meta]) => `<div class="gear-slot-card" style="border-color:${(derived.setCounts[k] || 0) >= 3 ? 'var(--heal)' : ''}"><strong>${loc(meta, 'name')} [${derived.setCounts[k] || 0}/3]</strong><br><small>${loc(meta, 'bonus')}</small></div>`).join('');
}

function renderChronicleModal() {
  const list = document.getElementById('chronicle-list'); if (!list || !GameState.run) return;
  list.innerHTML = GameState.run.chronicle.map((c) => `<p style="margin-bottom:6px;">• ${c}</p>`).join('');
}

function renderSavesModal(onLoadRun) {
  const list = document.getElementById('saves-list'); if (!list) return;
  list.innerHTML = '';
  listSaveSlots().forEach((s) => {
    const row = document.createElement('div'); row.className = 'gear-slot-card'; row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
    const clsName = s.classId ? loc(CLASSES[s.classId], 'name') : '';
    row.innerHTML = `<div><strong>${t('slotLabel')} ${s.slot}</strong>: ${s.empty ? t('emptySlot') : `${clsName}, ${t('chapterShort')} ${s.chapter}, ${t('levelShort')} ${s.level}`}</div>`;
    const acts = document.createElement('div');
    if (GameState.run && s.slot !== 'auto') { const sv = document.createElement('button'); sv.className = 'btn-small'; sv.textContent = t('saveBtn'); sv.onclick = () => { saveToSlot(s.slot); renderSavesModal(onLoadRun); }; acts.appendChild(sv); }
    if (!s.empty) { const ld = document.createElement('button'); ld.className = 'btn-small'; ld.textContent = t('loadBtn'); ld.onclick = () => { const run = loadFromSlot(s.slot); if (run) { document.getElementById('modal-saves').hidden = true; onLoadRun(run); } }; acts.appendChild(ld); }
    row.appendChild(acts); list.appendChild(row);
  });
}

function attachTooltip(el, title, body) {
  const tip = document.getElementById('tooltip'); if (!tip) return;
  el.addEventListener('mouseenter', (e) => {
    clearTimeout(tooltipTimer);
    tooltipTimer = setTimeout(() => { tip.innerHTML = `<strong>${title}</strong><br>${body}`; tip.hidden = false; tip.style.left = `${Math.min(window.innerWidth - 290, e.clientX + 14)}px`; tip.style.top = `${Math.min(window.innerHeight - 100, e.clientY + 14)}px`; }, 300);
  });
  el.addEventListener('mouseleave', () => { clearTimeout(tooltipTimer); tip.hidden = true; });
}
