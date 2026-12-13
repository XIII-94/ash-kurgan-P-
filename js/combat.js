import {
  FORMULAS, CLASSES, CHAPTERS, CHAPTER_ENEMIES, RUNE_TYPES, EQUIPMENT_POOL, RELICS,
  GameState, getDerivedStats, saveToSlot
} from './state.js';
import { Audio } from './audio.js';
import { VFX } from './vfx.js';
import { loc, getLanguage } from './i18n.js';

const GRID = 8;
const NOOP_API = new Proxy({}, { get: () => () => {} });

export class CombatEngine {
  constructor({ headless = false, run = null } = {}) {
    this.headless = headless; this.headlessRun = run;
    this._audio = headless ? NOOP_API : Audio;
    this._vfx = headless ? NOOP_API : VFX;
    this.active = false; this.board = []; this.selected = null;
    this.cursor = { r: 0, c: 0 }; this.busy = false; this.turnCount = 0;
    this.heroShield = 0; this.heroMana = 0; this.ultCharge = 0;
    this.heroStatuses = { burn: 0, freeze: 0, weaken: 0, vuln: 0, bleed: 0 };
    this.enemy = null; this.autoBattle = false; this.autoSpeed = 1;
    this.autoTimer = null; this.dragStart = null; this.callbacks = {}; this._boundInputs = false;
  }

  _getRun() { return this.headlessRun || GameState.run; }

  setCallbacks(cbs) { this.callbacks = cbs; }

  /** Показывает реплику героя или босса в боевом диалоговом окне */
  showDialogue(speaker, quote) {
    if (this.headless) return;
    const bar = document.getElementById('combat-dialogue-bar');
    const spEl = document.getElementById('dialogue-speaker');
    const qEl = document.getElementById('dialogue-quote');
    if (!bar || !spEl || !qEl || !quote) return;
    bar.hidden = false;
    spEl.textContent = speaker + ':';
    qEl.textContent = quote;
  }

  startBattle(kind = 'normal', preBuff = null) {
    const run = this._getRun();
    const ch = CHAPTERS[run.chapter - 1] || CHAPTERS[0];
    const derived = getDerivedStats(run);
    const isEn = getLanguage() === 'en';

    this.active = true; this.busy = false; this.turnCount = 1; this.selected = null;
    this.heroShield = Math.min(Math.round(derived.maxHp * derived.shieldCap), derived.startShield);
    if (run.campBonusShield > 0) { this.heroShield += run.campBonusShield; run.campBonusShield = 0; }
    this.heroMana = (run.equipment.armor?.special === 'startMana' ? 6 : 0) + (run.relics.includes('r_w4') ? 3 : 0);
    this.ultCharge = derived.setCounts.air >= 3 ? 2 : 0;
    this.heroStatuses = { burn: 0, freeze: 0, weaken: 0, vuln: 0, bleed: 0 };

    const hpScale = FORMULAS.chapterHpScale(run.chapter) * FORMULAS.enemyHpMult;
    const atkScale = FORMULAS.chapterAtkScale(run.chapter) * FORMULAS.enemyDmgMult;
    const isBoss = kind === 'boss', isElite = kind === 'elite';
    const baseHp = isBoss ? ch.boss.hp : isElite ? 180 : 135;
    const baseAtk = isBoss ? ch.boss.atk : isElite ? 17 : 14;
    const maxHp = Math.round(baseHp * (isBoss ? FORMULAS.enemyHpMult : hpScale));
    const atk = Math.round(baseAtk * (isBoss ? FORMULAS.enemyDmgMult : atkScale));

    if (preBuff?.shield) this.heroShield += preBuff.shield;
    if (preBuff?.mana) this.heroMana = Math.min(derived.maxMana, this.heroMana + preBuff.mana);
    this._lowHpSpoken = false;

    const roster = CHAPTER_ENEMIES[run.chapter] || CHAPTER_ENEMIES[1];
    const picked = isBoss ? null : (isElite
      ? roster.elite[Math.floor(Math.random() * roster.elite.length)]
      : roster.normal[Math.floor(Math.random() * roster.normal.length)]);

    this.enemy = {
      kind, isBoss,
      name: isBoss ? loc(ch.boss, 'name') : loc(picked, 'name'),
      icon: isBoss ? '👑' : (picked?.icon || '💀'),
      portrait: isBoss ? null : (picked?.portrait || (isElite ? 'enemy_elite' : 'enemy_normal')),
      bossLines: isBoss ? (isEn ? ch.boss.linesEn : ch.boss.lines) : null,
      battleCry: picked ? loc(picked, 'line') : null,
      hp: maxHp, maxHp, atk, shield: isBoss ? 15 : 0, phase: 1, cd: 2, intent: 'attack', debuff: null,
      statuses: { burn: 0, freeze: 0, weaken: 0, vuln: 0, poison: 0 }
    };

    // Живое диалоговое вступление
    if (isBoss && this.enemy.bossLines?.[0]) {
      this.showDialogue(this.enemy.name, this.enemy.bossLines[0]);
    } else if (this.enemy.battleCry) {
      this.showDialogue(this.enemy.name, this.enemy.battleCry);
    } else {
      const cls = CLASSES[run.classId];
      this.showDialogue(loc(cls, 'name'), loc(cls, 'quote'));
    }

    this._initBoard();
    this._ensurePlayableBoard(false);
    this._vfx.setBoardRef(this.board, this.selected, this.cursor);
    this._audio.setMusicMode(isBoss ? 'boss' : 'combat');
    if (!this.headless) {
      document.getElementById('bg-stage')?.classList.remove('boss-rage');
      this._bindInputHandlers();
      this._log(isEn ? `Battle started: ${this.enemy.name} (${this.enemy.maxHp} HP).` : `Бой начат: ${this.enemy.name} (${this.enemy.maxHp} HP).`);
      this._syncUI();
      if (this.autoBattle) this._scheduleAutoMove();
    }
  }

  /** «Второй шанс» за Rewarded-рекламу: воскрешает героя с 50% HP и продолжает бой */
  reviveHero() {
    const run = this._getRun();
    if (!run || !this.enemy) return false;
    const derived = getDerivedStats(run);
    run.hp = Math.max(1, Math.round(derived.maxHp * 0.5));
    run.revivedChapter = run.chapter;
    this.heroStatuses = { burn: 0, freeze: 0, weaken: 0, vuln: 0, bleed: 0 };
    this.heroShield = Math.max(this.heroShield, 15);
    this.active = true;
    this.busy = false;
    this._lowHpSpoken = false;
    this._audio.playHeal();
    this._vfx.screenFlash(0.4, 140);
    this._ensurePlayableBoard(false);
    this._log(getLanguage() === 'en' ? '✨ Second Chance! Revived with 50% HP and +15 Shield.' : '✨ Второй шанс! Герой воскрешён с 50% HP и +15 Щита.');
    this._syncUI();
    if (this.autoBattle) this._scheduleAutoMove();
    return true;
  }

  toggleAutoBattle() {
    this.autoBattle = !this.autoBattle;
    document.getElementById('btn-autobattle')?.setAttribute('aria-pressed', String(this.autoBattle));
    if (this.autoBattle && this.active && !this.busy) this._scheduleAutoMove();
    else clearTimeout(this.autoTimer);
  }

  cycleAutoSpeed() {
    this.autoSpeed = this.autoSpeed === 1 ? 2 : this.autoSpeed === 2 ? 4 : 1;
    const btn = document.getElementById('btn-autospeed');
    if (btn) btn.textContent = `×${this.autoSpeed}`;
  }

  useSkill(idx) {
    if (!this.active || this.busy) return;
    const run = this._getRun(), cls = CLASSES[run.classId], skill = cls.skills[idx];
    if (!skill || run.level < skill.unlockLvl || this.heroMana < skill.mana) return;
    this.heroMana -= skill.mana;
    const derived = getDerivedStats(run);
    this._audio.playMatch(3);

    if (skill.id === 'v1') { this._damageEnemy(Math.round(derived.atk * 1.5), false); this._addHeroShield(10); }
    else if (skill.id === 'v2') { this._addHeroShield(22); this.enemy.statuses.weaken = Math.max(this.enemy.statuses.weaken, 2); }
    else if (skill.id === 'v3') { this._damageEnemy(Math.round(derived.atk * 2.2), false); this.enemy.statuses.vuln = Math.max(this.enemy.statuses.vuln, 2); }
    else if (skill.id === 'v4') { this._damageEnemy(Math.round(derived.atk * 3.0), true); this.enemy.statuses.burn = Math.max(this.enemy.statuses.burn, 3); }
    else if (skill.id === 'w1') { this._damageEnemy(Math.round(derived.atk * 1.2), false); this.enemy.statuses.poison += 4; }
    else if (skill.id === 'w2') { this.enemy.statuses.freeze = 1; this._addHeroShield(10); }
    else if (skill.id === 'w3') { this._addHeroShield(16); this._healHero(14); this.enemy.statuses.poison += 3; }
    else if (skill.id === 'w4') { this._damageEnemy(Math.round(derived.atk * 2.6), true); this.enemy.statuses.poison += 6; this._healHero(16); }
    else if (skill.id === 's1') { this._damageEnemy(Math.round(derived.atk * 1.7), false, 0.35); }
    else if (skill.id === 's2') { this._damageEnemy(Math.round(derived.atk * 1.4), false); this.enemy.statuses.burn = Math.max(this.enemy.statuses.burn, 3); this.enemy.statuses.vuln = Math.max(this.enemy.statuses.vuln, 2); }
    else if (skill.id === 's3') { this._addHeroShield(16); this._healHero(12); }
    else if (skill.id === 's4') { this._damageEnemy(Math.round(derived.atk * 3.2), false); this._vfx.spawnLightning(3, 0, 3, 7); this._audio.playLightning(); }

    const isEn = getLanguage() === 'en';
    this._log(isEn ? `Used skill: ${loc(skill, 'name')}.` : `Применено умение: ${loc(skill, 'name')}.`);
    this._syncUI(); this._checkBattleEnd();
  }

  useUltimate() {
    if (!this.active || this.busy) return;
    const run = this._getRun(), derived = getDerivedStats(run), cls = CLASSES[run.classId];
    if (this.ultCharge < derived.ultNeed) return;
    this.ultCharge = 0; this._audio.playLightning(); this._vfx.screenFlash(0.45, 140);
    this.showDialogue(loc(cls, 'name'), loc(cls, 'quote'));

    if (run.classId === 'vityaz') { this._damageEnemy(Math.round(derived.atk * 3.5), true); this._addHeroShield(25); this.enemy.statuses.vuln = 2; }
    else if (run.classId === 'vedunya') { this.enemy.statuses.freeze = 1; this.enemy.statuses.poison += 8; this._healHero(24); }
    else { for (let i = 0; i < 3; i++) this._damageEnemy(Math.round(derived.atk * 1.4), false, 0.25); this.enemy.statuses.burn = 3; }

    this._log(`ULTIMATE: ${loc(cls, 'ultName')}!`);
    this._syncUI(); this._checkBattleEnd();
  }

  _initBoard() {
    this.board = Array.from({ length: GRID }, () => Array(GRID).fill(null));
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        let type;
        do { type = Math.floor(Math.random() * RUNE_TYPES.length); }
        while ((c >= 2 && this.board[r][c - 1].type === type && this.board[r][c - 2].type === type) || (r >= 2 && this.board[r - 1][c].type === type && this.board[r - 2][c].type === type));
        this.board[r][c] = { type, special: null, cursed: false, fallOffset: 0, fallVel: 0, bounce: 0 };
      }
    }
  }

  _bindInputHandlers() {
    if (this._boundInputs) return;
    this._boundInputs = true;
    const container = document.getElementById('board-container');
    if (!container) return;

    const getCell = (ev) => {
      const rect = container.getBoundingClientRect();
      const pt = ev.touches ? ev.touches[0] : ev;
      return {
        r: Math.max(0, Math.min(GRID - 1, Math.floor(((pt.clientY - rect.top) / rect.height) * GRID))),
        c: Math.max(0, Math.min(GRID - 1, Math.floor(((pt.clientX - rect.left) / rect.width) * GRID)))
      };
    };

    container.addEventListener('pointerdown', (ev) => {
      if (!this.active || this.busy) return;
      Audio.init();
      const cell = getCell(ev);
      this.dragStart = { ...cell, x: ev.clientX, y: ev.clientY };
      this.cursor = { ...cell };
      VFX.setBoardRef(this.board, this.selected, this.cursor);
    });
    container.addEventListener('pointermove', (ev) => {
      if (!this.dragStart || !this.active || this.busy) return;
      const dx = ev.clientX - this.dragStart.x, dy = ev.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) < 24) return;
      const nr = this.dragStart.r + (Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0);
      const nc = this.dragStart.c + (Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0);
      const from = { r: this.dragStart.r, c: this.dragStart.c };
      this.dragStart = null;
      if (nr >= 0 && nr < GRID && nc >= 0 && nc < GRID) { this.selected = null; this._attemptSwap(from, { r: nr, c: nc }); }
    });
    container.addEventListener('pointerup', () => {
      if (!this.dragStart || !this.active || this.busy) return;
      const cell = { r: this.dragStart.r, c: this.dragStart.c };
      this.dragStart = null; this._handleCellClick(cell);
    });
    container.addEventListener('keydown', (ev) => {
      if (!this.active || this.busy) return;
      if (ev.key === 'ArrowUp') { this.cursor.r = Math.max(0, this.cursor.r - 1); ev.preventDefault(); }
      else if (ev.key === 'ArrowDown') { this.cursor.r = Math.min(GRID - 1, this.cursor.r + 1); ev.preventDefault(); }
      else if (ev.key === 'ArrowLeft') { this.cursor.c = Math.max(0, this.cursor.c - 1); ev.preventDefault(); }
      else if (ev.key === 'ArrowRight') { this.cursor.c = Math.min(GRID - 1, this.cursor.c + 1); ev.preventDefault(); }
      else if (ev.key === 'Enter' || ev.key === ' ') { this._handleCellClick({ ...this.cursor }); ev.preventDefault(); }
      VFX.setBoardRef(this.board, this.selected, this.cursor);
    });
  }

  _handleCellClick(cell) {
    if (!this.selected) { this.selected = cell; Audio.playTick(); VFX.setBoardRef(this.board, this.selected, this.cursor); return; }
    if (Math.abs(this.selected.r - cell.r) + Math.abs(this.selected.c - cell.c) === 1) {
      const a = this.selected; this.selected = null; this._attemptSwap(a, cell);
    } else { this.selected = cell; Audio.playTick(); VFX.setBoardRef(this.board, this.selected, this.cursor); }
  }

  async _attemptSwap(a, b) {
    this.busy = true; VFX.setBoardRef(this.board, null, this.cursor); this._swap(a, b);
    const groups = this._findMatches();
    if (groups.length === 0) { await this._delay(160); this._swap(a, b); this.busy = false; return; }
    await this._resolveCascades(groups);
    if (this._checkBattleEnd()) return;
    await this._endHeroTurn();
    if (this.active) this._ensurePlayableBoard(true);
    this.busy = false;
    if (this.active && this.autoBattle) this._scheduleAutoMove();
  }

  async _resolveCascades(initialGroups) {
    let groups = initialGroups, combo = 0;
    while (groups.length > 0 && this.active) {
      combo++;
      this._resolveCascadeStep(groups, combo);
      await this._delay(Math.max(110, 300 / this.autoSpeed));
      if (this.enemy.hp <= 0) break;
      groups = this._findMatches();
    }
  }

  _resolveCascadeStep(groups, combo) {
    const run = this._getRun(), isEn = getLanguage() === 'en';
    if (!this.headless) {
      const comboEl = document.getElementById('combo-indicator');
      if (comboEl) { comboEl.hidden = combo < 2; comboEl.textContent = isEn ? `Combo ×${combo}` : `Комбо ×${combo}`; }
    }
    if (combo >= 3) this._vfx.screenFlash(0.3, 80);
    this._audio.playMatch(combo);

    const toClear = new Set(), specialsToSpawn = [];
    for (const g of groups) {
      g.cells.forEach((p) => toClear.add(`${p.r},${p.c}`));
      const anchor = g.cells[0];
      if (g.cells.length >= 5) specialsToSpawn.push({ r: anchor.r, c: anchor.c, type: g.type, special: g.isCross ? 'rainbow' : 'color' });
      else if (g.isCross) specialsToSpawn.push({ r: anchor.r, c: anchor.c, type: g.type, special: 'bomb' });
      else if (g.cells.length === 4) {
        specialsToSpawn.push({ r: anchor.r, c: anchor.c, type: g.type, special: 'line', dir: g.dir });
        if (run.relics.includes('r_a2')) {
          const maxM = getDerivedStats(run).maxMana;
          this.heroMana = Math.min(maxM, this.heroMana + 3);
        }
      }
    }

    // Цепная детонация спецрун: очередь, чтобы задетые спецруны тоже срабатывали
    const queue = [...toClear], triggered = new Set();
    let specialsTriggered = 0;
    while (queue.length) {
      const key = queue.shift();
      if (triggered.has(key)) continue;
      const [r, c] = key.split(',').map(Number), gem = this.board[r]?.[c];
      if (!gem || !gem.special) continue;
      triggered.add(key); specialsTriggered++;
      const add = (rr, cc) => { const k = `${rr},${cc}`; if (!toClear.has(k)) { toClear.add(k); queue.push(k); } };
      if (gem.special === 'line') {
        this._audio.playLightning();
        if (gem.dir === 'v') { this._vfx.spawnLightning(0, c, GRID - 1, c); for (let rr = 0; rr < GRID; rr++) add(rr, c); }
        else { this._vfx.spawnLightning(r, 0, r, GRID - 1); for (let cc = 0; cc < GRID; cc++) add(r, cc); }
      }
      else if (gem.special === 'bomb') { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (r + dr >= 0 && r + dr < GRID && c + dc >= 0 && c + dc < GRID) add(r + dr, c + dc); }
      else if (gem.special === 'color' || gem.special === 'rainbow') {
        const targetTypes = gem.special === 'rainbow' ? [gem.type, (gem.type + 1) % RUNE_TYPES.length] : [gem.type];
        for (let rr = 0; rr < GRID; rr++) for (let cc = 0; cc < GRID; cc++) if (targetTypes.includes(this.board[rr][cc]?.type)) add(rr, cc);
      }
    }

    const counts = [0, 0, 0, 0, 0, 0]; let cursedHits = 0;
    toClear.forEach((key) => {
      const [r, c] = key.split(',').map(Number), gem = this.board[r][c];
      if (!gem) return;
      counts[gem.type]++; if (gem.cursed) cursedHits++;
      this._vfx.spawnMatchBurst(r, c, RUNE_TYPES[gem.type].hex, combo);
      this.board[r][c] = null;
    });
    for (const sp of specialsToSpawn) this.board[sp.r][sp.c] = { type: sp.type, special: sp.special, dir: sp.dir || null, cursed: false, fallOffset: 0, fallVel: 0, bounce: 0 };

    this._applyMatchEffects(counts, combo, cursedHits, specialsTriggered);
    this._refillBoard(); this._syncUI();
  }

  _applyMatchEffects(counts, combo, cursedHits, specialsTriggered = 0) {
    const run = this._getRun(), derived = getDerivedStats(run), mult = 1 + (combo - 1) * (FORMULAS.cascadeStepBonus + derived.cascadeBonus);
    this.ultCharge = Math.min(derived.ultNeed, this.ultCharge + 1);
    if (this.ultCharge % 2 === 0) this._audio.playUltTick(this.ultCharge);

    if (cursedHits > 0) {
      const dmg = cursedHits * (run.talents.includes('uti5') ? 1 : FORMULAS.cursedSelfDmg);
      run.hp = Math.max(1, run.hp - dmg);
      this._vfx.spawnFloatingText(`-${dmg} 💀`, '#ff4d6d');
    }

    const atkGems = counts[0] + counts[5];
    if (atkGems > 0) {
      let dmg = Math.round(derived.atk * (0.42 * atkGems) * mult * (specialsTriggered > 0 ? 1 + derived.specPct : 1));
      this._damageEnemy(dmg, false);
      if (combo >= 3 && (run.talents.includes('off4') || run.equipment.weapon?.special === 'comboBurn')) this.enemy.statuses.burn = Math.max(this.enemy.statuses.burn, 3);
    }
    if (counts[1] + counts[5] > 0) this.heroMana = Math.min(derived.maxMana, this.heroMana + Math.round((counts[1] * 2.4 + counts[5]) * mult * (this.heroStatuses.freeze > 0 ? 0.5 : 1)));
    if (counts[2] > 0) this._healHero(Math.round(counts[2] * 3.4 * mult));
    if (counts[3] > 0) this._addHeroShield(Math.round(counts[3] * 3.6 * mult));
    if (counts[4] > 0) { const p = Math.max(1, Math.round(counts[4] * 1.1 * derived.poisonPct)); this.enemy.statuses.poison += p; this._vfx.spawnFloatingText(`+${p} ☠️`, '#b55cff'); }
  }

  _damageEnemy(rawDmg, ignoreShield = false, bonusCrit = 0) {
    const run = this._getRun(), derived = getDerivedStats(run);
    const isCrit = Math.random() < (derived.crit + bonusCrit);
    let dmg = isCrit ? Math.round(rawDmg * 1.65) : rawDmg;
    if (run.talents.includes('off5') && run.hp / derived.maxHp < 0.4) dmg = Math.round(dmg * 1.25);
    if (this.heroStatuses.weaken > 0) dmg = Math.round(dmg * 0.75);
    if (isCrit && run.equipment.weapon?.special === 'critPoison') this.enemy.statuses.poison += 3;
    if (isCrit && derived.setCounts.fire >= 3) this.enemy.statuses.burn = Math.max(this.enemy.statuses.burn, 2);
    if (this.enemy.statuses.vuln > 0) dmg = Math.round(dmg * 1.2);
    if (!ignoreShield && this.enemy.shield > 0) { const blk = Math.min(this.enemy.shield, dmg); this.enemy.shield -= blk; dmg -= blk; }
    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    this._audio.playHit(isCrit);
    const critWord = getLanguage() === 'en' ? 'CRIT' : 'КРИТ';
    this._vfx.spawnFloatingText(isCrit ? `${critWord} -${dmg}!` : `-${dmg}`, isCrit ? '#ffd166' : '#ff5e5e', isCrit);
    if (this.callbacks.onEnemyHit) this.callbacks.onEnemyHit(isCrit);
    this._checkBossPhase();
  }

  _checkBossPhase() {
    if (!this.enemy || !this.enemy.isBoss) return;
    const ratio = this.enemy.hp / this.enemy.maxHp;
    const newPhase = ratio <= 0.30 ? 3 : ratio <= 0.60 ? 2 : 1;
    if (newPhase > this.enemy.phase) {
      this.enemy.phase = newPhase; this.enemy.atk = Math.round(this.enemy.atk * 1.14); this.enemy.shield += 18;
      if (!this.headless) document.getElementById('bg-stage')?.classList.add('boss-rage');
      this._vfx.screenFlash(0.4, 140);
      const quote = this.enemy.bossLines?.[newPhase - 1];
      if (quote) this.showDialogue(this.enemy.name, quote);
      this._log(getLanguage() === 'en' ? `⚡ ${this.enemy.name} enters Phase ${newPhase}/3!` : `⚡ ${this.enemy.name} входит в Фазу ${newPhase}/3!`);
    }
  }

  _healHero(amount) {
    const run = this._getRun(), derived = getDerivedStats(run);
    const fatigue = this.turnCount <= FORMULAS.fatigueStartTurn ? 1 : Math.max(FORMULAS.fatigueMin, 1 - (this.turnCount - FORMULAS.fatigueStartTurn) * FORMULAS.fatigueStep);
    const finalHeal = Math.max(1, Math.round(amount * FORMULAS.healMult * derived.healPct * fatigue));
    run.hp = Math.min(derived.maxHp, run.hp + finalHeal);
    this._audio.playHeal(); this._vfx.spawnFloatingText(`+${finalHeal} HP`, '#38c97a');
  }

  _addHeroShield(amount) {
    const derived = getDerivedStats(this._getRun());
    this.heroShield = Math.min(Math.round(derived.maxHp * derived.shieldCap), this.heroShield + Math.round(amount * FORMULAS.shieldMult * derived.shieldPct));
    this._audio.playShield();
  }

  async _endHeroTurn() {
    if (this._endHeroTurnPre()) return;
    if (this.enemy.statuses.freeze > 0) {
      this._tickEnemyFreeze();
    } else {
      this.enemy.cd--;
      if (this.enemy.cd <= 0) { await this._delay(220); this._executeEnemyIntent(); }
    }
    this._endHeroTurnPost();
  }

  _endHeroTurnSync() {
    if (this._endHeroTurnPre()) return;
    if (this.enemy.statuses.freeze > 0) {
      this._tickEnemyFreeze();
    } else {
      this.enemy.cd--;
      if (this.enemy.cd <= 0) this._executeEnemyIntent();
    }
    this._endHeroTurnPost();
  }

  _endHeroTurnPre() {
    const run = this._getRun(), derived = getDerivedStats(run);
    this.turnCount++; this.heroMana = Math.min(derived.maxMana, this.heroMana + derived.manaRegen);
    if (run.equipment.amulet?.special === 'ultBoost') this.ultCharge = Math.min(derived.ultNeed, this.ultCharge + 1);
    if (this.enemy.statuses.burn > 0) { this.enemy.hp = Math.max(0, this.enemy.hp - (4 + derived.burnBonus)); this.enemy.statuses.burn--; }
    if (this.enemy.statuses.poison > 0) { this.enemy.hp = Math.max(0, this.enemy.hp - this.enemy.statuses.poison); this.enemy.statuses.poison = Math.max(0, this.enemy.statuses.poison - 1); }
    this._checkBossPhase();
    return this._checkBattleEnd();
  }

  _tickEnemyFreeze() {
    const derived = getDerivedStats(this._getRun()), isEn = getLanguage() === 'en';
    this.enemy.statuses.freeze--;
    if (derived.freezeDmg > 0) this.enemy.hp = Math.max(0, this.enemy.hp - derived.freezeDmg);
    this._log(isEn ? `${this.enemy.name} is frozen!` : `${this.enemy.name} заморожен!`);
  }

  _endHeroTurnPost() {
    const run = this._getRun();
    ['weaken', 'vuln', 'freeze'].forEach((k) => { if (k !== 'freeze' && this.enemy.statuses[k] > 0) this.enemy.statuses[k]--; if (this.heroStatuses[k] > 0) this.heroStatuses[k]--; });
    if (this.heroStatuses.burn > 0) { const b = 3 + Math.floor(run.chapter / 3); run.hp = Math.max(0, run.hp - b); this.heroStatuses.burn--; this._vfx.spawnFloatingText(`-${b} 🔥`, '#ff7a3c'); }
    if (this.heroStatuses.bleed > 0) { const b = this.heroStatuses.bleed * 2; run.hp = Math.max(0, run.hp - b); this.heroStatuses.bleed--; this._vfx.spawnFloatingText(`-${b} 🩸`, '#ff4d6d'); }
    this._syncUI(); this._checkBattleEnd();
  }

  /** Фирменный дебафф биома главы */
  _biomeDebuff() {
    const byBiome = { forest: 'burn', swamp: 'weaken', canyon: 'bleed', snow: 'freeze', eclipse: 'vuln', lava: 'burn', ruins: 'bleed', mist: 'weaken', void: 'vuln' };
    const ch = CHAPTERS[this._getRun().chapter - 1] || CHAPTERS[0];
    return byBiome[ch.biome] || ['burn', 'weaken', 'bleed', 'freeze', 'vuln'][Math.floor(Math.random() * 5)];
  }

  /** Выбор следующего намерения: у элиты и боссов расширенный набор */
  _rollIntent() {
    const en = this.enemy;
    let pool = ['attack', 'attack', 'attack', 'shield', 'curse', 'debuff'];
    if (en.kind === 'elite') pool = ['attack', 'attack', 'heavy', 'shield', 'curse', 'debuff', 'debuff'];
    if (en.isBoss) pool = en.phase >= 3 ? ['attack', 'heavy', 'heavy', 'debuff', 'curse'] : en.phase === 2 ? ['attack', 'attack', 'heavy', 'shield', 'debuff', 'curse'] : ['attack', 'attack', 'shield', 'debuff', 'curse'];
    let next = pool[Math.floor(Math.random() * pool.length)];
    if (next === en.intent && next !== 'attack') next = 'attack'; // без повторов спецнамерений подряд
    en.intent = next;
    en.debuff = next === 'debuff' ? this._biomeDebuff() : null;
    en.cd = next === 'heavy' ? 3 : 2;
  }

  /** Наносит урон герою с учётом щита, шипов и уязвимости */
  _hitHero(dmg) {
    const run = this._getRun(), isEn = getLanguage() === 'en', derived = getDerivedStats(run);
    if (this.heroStatuses.vuln > 0) dmg = Math.round(dmg * 1.2);
    const blk = Math.min(this.heroShield, dmg); this.heroShield -= blk; const rem = dmg - blk;
    if (blk > 0 && derived.thorns > 0) this.enemy.hp = Math.max(0, this.enemy.hp - derived.thorns);
    run.hp = Math.max(0, run.hp - rem); this._audio.playHit(false);
    if (this.callbacks.onHeroHit) this.callbacks.onHeroHit();
    if (!this._lowHpSpoken && run.hp > 0 && run.hp / derived.maxHp < 0.32) {
      this._lowHpSpoken = true;
      const cls = CLASSES[run.classId];
      this.showDialogue(loc(cls, 'name'), isEn ? '“Not yet... I will not fall before the Kurgan!”' : '«Ещё рано... я не паду перед Курганом!»');
    }
    return { rem, blk };
  }

  _executeEnemyIntent() {
    const isEn = getLanguage() === 'en', en = this.enemy;
    let dmg = en.atk;
    if (en.statuses.weaken > 0) dmg = Math.round(dmg * 0.75);
    if (en.intent === 'shield') {
      en.shield += 16;
      this._log(isEn ? `${en.name} raises a shield (+16).` : `${en.name} укрывается щитом (+16).`);
    } else if (en.intent === 'curse') {
      const n = en.isBoss ? 3 : 2;
      for (let i = 0; i < n; i++) { const rr = Math.floor(Math.random() * GRID), cc = Math.floor(Math.random() * GRID); if (this.board[rr][cc]) this.board[rr][cc].cursed = true; }
      this._log(isEn ? `${en.name} curses runes on the board!` : `${en.name} проклинает руны на поле!`);
    } else if (en.intent === 'debuff') {
      const { rem, blk } = this._hitHero(Math.round(dmg * 0.5));
      const st = en.debuff || 'weaken';
      const dur = { burn: 3, weaken: 2, bleed: 3, freeze: 2, vuln: 2 }[st] || 2;
      this.heroStatuses[st] = Math.max(this.heroStatuses[st] || 0, dur);
      const stName = isEn ? { burn: 'Burn', weaken: 'Weaken', bleed: 'Bleed', freeze: 'Frostbite', vuln: 'Vulnerable' }[st] : { burn: 'Ожог', weaken: 'Ослабление', bleed: 'Кровотечение', freeze: 'Обморожение', vuln: 'Уязвимость' }[st];
      this._log(isEn ? `${en.name} hexes you: ${stName} (${dur}), ${rem} dmg (blocked ${blk}).` : `${en.name} насылает порчу: ${stName} (${dur}), ${rem} урона (блок ${blk}).`);
    } else {
      const heavy = en.intent === 'heavy';
      const { rem, blk } = this._hitHero(heavy ? Math.round(dmg * 1.6) : dmg);
      if (heavy) this._vfx.screenFlash(0.35, 120);
      this._log(isEn ? `${en.name} ${heavy ? 'unleashes a HEAVY blow' : 'strikes'} for ${rem} dmg (blocked ${blk}).` : `${en.name} ${heavy ? 'наносит СОКРУШИТЕЛЬНЫЙ удар' : 'атакует'}: ${rem} урона (блок ${blk}).`);
    }
    this._rollIntent();
  }

  _checkBattleEnd() {
    const run = this._getRun(), isEn = getLanguage() === 'en';
    if (this.enemy.hp <= 0) {
      this.active = false; clearTimeout(this.autoTimer); this._audio.playFatalBlow(); this._vfx.screenFlash(0.55, 220);
      const xpGain = this.enemy.isBoss ? 55 : this.enemy.kind === 'elite' ? 35 : 22;
      const derivedEnd = getDerivedStats(run); const goldGain = Math.round((this.enemy.isBoss ? 65 : 28) * (1 + derivedEnd.goldPct)); if (derivedEnd.postBattleHeal > 0) run.hp = Math.min(derivedEnd.maxHp, run.hp + derivedEnd.postBattleHeal);
      run.xp += xpGain; run.gold += goldGain; run.stats.battlesWon++;
      while (run.xp >= FORMULAS.xpToNext(run.level)) {
        run.xp -= FORMULAS.xpToNext(run.level); run.level++; run.talentPoints++;
        const cls = CLASSES[run.classId]; run.maxHp += cls.hpPerLvl; run.hp = Math.min(getDerivedStats(run).maxHp, run.hp + cls.hpPerLvl); run.atk += cls.atkPerLvl;
        this._audio.playLevelUp();
        run.chronicle.push(isEn ? `Reached Level ${run.level}! Gained 1 Talent Point.` : `Достигнут ${run.level}-й уровень! Получено очко таланта.`);
      }
      if (this.enemy.kind !== 'normal' && Math.random() < 0.75) {
        const eq = EQUIPMENT_POOL[Math.floor(Math.random() * EQUIPMENT_POOL.length)];
        run.bag.push({ ...eq });
        run.chronicle.push(isEn ? `Looted gear: ${loc(eq, 'name')}.` : `Добыто снаряжение: ${loc(eq, 'name')}.`);
      }
      if (this.enemy.isBoss) {
        const pool = RELICS.filter((r) => !run.relics.includes(r.id) && !(run.relicBag || []).includes(r.id));
        if (pool.length) run.relics.push(pool[Math.floor(Math.random() * pool.length)].id);
        run.stats.bossesDefeated++;
        run.chronicle.push(isEn ? `Defeated boss: ${this.enemy.name}!` : `Повержен владыка главы: ${this.enemy.name}!`);
      }
      if (!this.headless) {
        saveToSlot('auto');
        setTimeout(() => { if (this.callbacks.onVictory) this.callbacks.onVictory(this.enemy.isBoss, xpGain, goldGain); }, 650);
      }
      return true;
    }
    if (run.hp <= 0) { this.active = false; clearTimeout(this.autoTimer); if (!this.headless && this.callbacks.onDefeat) this.callbacks.onDefeat(); return true; }
    return false;
  }

  _findMatches() {
    const groups = [], seen = new Set();
    for (let r = 0; r < GRID; r++) {
      let c = 0;
      while (c < GRID) {
        const t0 = this.board[r][c]?.type; let len = 1;
        while (c + len < GRID && this.board[r][c + len]?.type === t0) len++;
        if (len >= 3 && t0 !== undefined) { const cells = Array.from({ length: len }, (_, k) => ({ r, c: c + k })); groups.push({ type: t0, cells, isCross: false, dir: 'h' }); cells.forEach((p) => seen.add(`${p.r},${p.c}`)); }
        c += len;
      }
    }
    for (let c = 0; c < GRID; c++) {
      let r = 0;
      while (r < GRID) {
        const t0 = this.board[r][c]?.type; let len = 1;
        while (r + len < GRID && this.board[r + len][c]?.type === t0) len++;
        if (len >= 3 && t0 !== undefined) { const cells = Array.from({ length: len }, (_, k) => ({ r: r + k, c })); groups.push({ type: t0, cells, isCross: cells.some((p) => seen.has(`${p.r},${p.c}`)), dir: 'v' }); }
        r += len;
      }
    }
    return groups;
  }

  _refillBoard() {
    for (let c = 0; c < GRID; c++) {
      let write = GRID - 1;
      for (let r = GRID - 1; r >= 0; r--) {
        if (this.board[r][c]) { if (write !== r) { this.board[write][c] = this.board[r][c]; this.board[write][c].fallOffset = (write - r) * 56; this.board[r][c] = null; } write--; }
      }
      for (let r = write; r >= 0; r--) this.board[r][c] = { type: Math.floor(Math.random() * RUNE_TYPES.length), special: null, cursed: false, fallOffset: (write - r + 2) * 58, fallVel: 0, bounce: 0 };
    }
  }

  _scheduleAutoMove() {
    clearTimeout(this.autoTimer);
    this.autoTimer = setTimeout(() => {
      if (!this.active || this.busy || !this.autoBattle) return;
      const mv = this._findBestMove();
      if (mv) this._attemptSwap(mv.a, mv.b); else { this._ensurePlayableBoard(true); this._scheduleAutoMove(); }
    }, Math.max(120, 480 / this.autoSpeed));
  }

  /** Если на поле нет ни одного хода — перемешивает руны (сохраняя спецруны и проклятия) */
  _ensurePlayableBoard(announce = true) {
    if (this._findBestMove()) return false;
    const gems = this.board.flat().filter(Boolean);
    for (let attempt = 0; attempt < 60; attempt++) {
      for (let i = gems.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [gems[i], gems[j]] = [gems[j], gems[i]]; }
      for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) this.board[r][c] = gems[r * GRID + c];
      if (this._findMatches().length === 0 && this._findBestMove()) break;
      if (attempt === 59) this._initBoard();
    }
    if (!this._findBestMove()) { this._initBoard(); return this._ensurePlayableBoard(announce); }
    this._vfx.setBoardRef(this.board, this.selected, this.cursor);
    if (announce) this._log(getLanguage() === 'en' ? '🔄 No moves left — runes reshuffled.' : '🔄 Ходов нет — руны перемешаны.');
    return true;
  }

  /** Один синхронный ход бота на реальном движке (для симулятора баланса) */
  executeHeadlessTurn(strategy = 'optimal') {
    if (!this.active) return;
    const run = this._getRun(), derived = getDerivedStats(run), cls = CLASSES[run.classId];
    if (this.ultCharge >= derived.ultNeed && (strategy !== 'random' || Math.random() < 0.5)) {
      this.useUltimate();
      if (!this.active) return;
    }
    const hpRatio = run.hp / Math.max(1, derived.maxHp);
    if (strategy !== 'random' || Math.random() < 0.4) {
      for (let i = cls.skills.length - 1; i >= 0; i--) {
        const sk = cls.skills[i];
        if (run.level < sk.unlockLvl || this.heroMana < sk.mana) continue;
        const isDef = sk.id === 'v2' || sk.id === 'w2' || sk.id === 'w3' || sk.id === 's3';
        if (strategy === 'aggressive' && isDef && hpRatio > 0.35) continue;
        if (strategy === 'defensive' && !isDef && hpRatio < 0.65) continue;
        this.useSkill(i);
        if (!this.active) return;
      }
    }
    const mv = this._pickMove(strategy, hpRatio);
    if (!mv) { this._ensurePlayableBoard(false); return; }
    this._swap(mv.a, mv.b);
    let groups = this._findMatches(), combo = 0;
    while (groups.length > 0 && this.active && combo < 25) {
      combo++;
      this._resolveCascadeStep(groups, combo);
      if (this.enemy.hp <= 0) break;
      groups = this._findMatches();
    }
    if (this._checkBattleEnd()) return;
    this._endHeroTurnSync();
    if (this.active) this._ensurePlayableBoard(false);
  }

  _pickMove(strategy = 'optimal', hpRatio = 1) {
    const moves = [];
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const nr = r + dr, nc = c + dc; if (nr >= GRID || nc >= GRID) continue;
      this._swap({ r, c }, { r: nr, c: nc });
      const groups = this._findMatches();
      this._swap({ r, c }, { r: nr, c: nc });
      if (!groups.length) continue;
      let score = 0;
      for (const g of groups) {
        score += g.cells.length * 3 + (g.cells.length >= 4 ? 5 : 0) + (g.isCross ? 6 : 0);
        if (strategy === 'optimal') {
          if (hpRatio < 0.55 && (g.type === 2 || g.type === 3)) score += 6;
          else if (g.type === 0 || g.type === 5 || g.type === 1) score += 3;
        } else if (strategy === 'aggressive' && (g.type === 0 || g.type === 5 || g.type === 4)) score += 5;
        else if (strategy === 'defensive' && (g.type === 2 || g.type === 3)) score += 6;
      }
      moves.push({ a: { r, c }, b: { r: nr, c: nc }, score });
    }
    if (!moves.length) return null;
    if (strategy === 'random') return moves[Math.floor(Math.random() * moves.length)];
    moves.sort((x, y) => y.score - x.score);
    return moves[0];
  }

  _findBestMove() {
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const nr = r + dr, nc = c + dc; if (nr >= GRID || nc >= GRID) continue;
      this._swap({ r, c }, { r: nr, c: nc }); const ok = this._findMatches().length > 0; this._swap({ r, c }, { r: nr, c: nc });
      if (ok) return { a: { r, c }, b: { r: nr, c: nc } };
    }
    return null;
  }

  _swap(a, b) { const tmp = this.board[a.r][a.c]; this.board[a.r][a.c] = this.board[b.r][b.c]; this.board[b.r][b.c] = tmp; }
  _delay(ms) { return new Promise((res) => setTimeout(res, ms)); }
  _log(msg) { if (this.headless) return; const el = document.getElementById('combat-log'); if (!el) return; const p = document.createElement('div'); p.textContent = msg; el.prepend(p); }
  _syncUI() { if (!this.headless && this.callbacks.onUpdateUI) this.callbacks.onUpdateUI(this); }
}

export const Combat = new CombatEngine();
