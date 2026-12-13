/**
 * Глубокая ветвящаяся карта подземелья (7 уровней: 2 → 3 → 4 → 4 → 3 → 2 → Босс),
 * 9 типов узлов, легенда карты, сюжетные диалоги, предбоевые перепалки с боссами,
 * святилище, тайник, магазин, привал, 25 событий и экран Эпилога.
 */

import {
  CHAPTERS, CLASSES, EVENTS, STORY_DIALOGUES, RELICS, EQUIPMENT_POOL,
  GameState, getDerivedStats, saveToSlot
} from './state.js';
import { Audio } from './audio.js';
import { Platform } from './platform.js';
import { RAVEN, PROLOGUE, RAVEN_CHAPTER_NOTES, getRavenKarmaNote, BOSS_NARRATIVE, RAVEN_EPILOGUE } from './narrative.js';
import { t, loc, getLanguage } from './i18n.js';

const NODE_META = {
  combat:   { icon: '⚔️', labelKey: 'nodeCombat',   fill: '#3a2228' },
  elite:    { icon: '💀', labelKey: 'nodeElite',    fill: '#471b2e' },
  story:    { icon: '🗣️', labelKey: 'nodeStory',    fill: '#23314a' },
  shrine:   { icon: '⛩️', labelKey: 'nodeShrine',   fill: '#293b33' },
  treasure: { icon: '💎', labelKey: 'nodeTreasure', fill: '#45371c' },
  event:    { icon: '📜', labelKey: 'nodeEvent',    fill: '#332b42' },
  shop:     { icon: '🛒', labelKey: 'nodeShop',     fill: '#3d311f' },
  camp:     { icon: '🔥', labelKey: 'nodeCamp',     fill: '#45281c' },
  boss:     { icon: '👑', labelKey: 'nodeBoss',     fill: '#591818' }
};

/**
 * Генерирует ветвящуюся карту подземелья: 7 колонок (2 → 3 → 4 → 4 → 3 → 2 → 1).
 * Каждый узел имеет от 1 до 3 разветвлений без тупиков.
 */
export function generateChapterMap() {
  const layout = [2, 3, 4, 4, 3, 2, 1];
  let storyPlaced = false;

  const cols = layout.map((count, colIdx) => {
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const x = 75 + colIdx * 160;
      const y = count === 1 ? 230 : 75 + (i * 310) / (count - 1);
      let type = 'combat';

      if (colIdx === 6) type = 'boss';
      else if (colIdx === 0) type = i === 0 ? 'combat' : 'event';
      else if (colIdx === 5) type = i === 0 ? 'camp' : 'shop';
      else if (colIdx === 1 && i === 1 && !storyPlaced) { type = 'story'; storyPlaced = true; }
      else if (colIdx === 1) type = ['combat', 'event', 'shrine'][i % 3];
      else if (colIdx === 2) type = ['combat', 'elite', 'treasure', 'event'][i % 4];
      else if (colIdx === 3) type = ['elite', 'shrine', 'combat', 'shop'][i % 4];
      else if (colIdx === 4) type = ['combat', 'treasure', 'elite'][i % 3];

      nodes.push({ id: `n_${colIdx}_${i}`, col: colIdx, row: i, x, y, type, next: [], visited: false });
    }
    return nodes;
  });

  // Создаём богатую сеть перекрёстных ответвлений без тупиков
  for (let c = 0; c < cols.length - 1; c++) {
    const cur = cols[c], nxt = cols[c + 1];
    cur.forEach((node, idx) => {
      const ratio = cur.length === 1 ? 0.5 : idx / (cur.length - 1);
      const center = Math.round(ratio * (nxt.length - 1));
      const candidates = new Set([center]);
      if (nxt[center - 1] && Math.random() < 0.65) candidates.add(center - 1);
      if (nxt[center + 1] && Math.random() < 0.72) candidates.add(center + 1);
      node.next = [...candidates].sort((a, b) => a - b).map((k) => nxt[k].id);
    });
    // Гарантируем вход в каждый узел следующей колонки
    nxt.forEach((target, idx) => {
      if (!cur.some((n) => n.next.includes(target.id))) {
        const srcIdx = Math.min(cur.length - 1, Math.round((idx / Math.max(1, nxt.length - 1)) * (cur.length - 1)));
        cur[srcIdx].next.push(target.id);
      }
    });
  }

  return { nodes: cols.flat(), currentNodeId: null };
}

/** Интерактивный 3-шаговый Пролог с личной историей класса и встречей с Вещим Вороном */
export function openPrologueScreen(onFinish) {
  const run = GameState.run, cls = CLASSES[run.classId], isEn = getLanguage() === 'en';
  const iconEl = document.getElementById('node-icon'), kickerEl = document.getElementById('node-kicker');
  const titleEl = document.getElementById('node-title'), dlgEl = document.getElementById('node-dialogue-box');
  const descEl = document.getElementById('node-desc'), extraEl = document.getElementById('node-extra'), choicesEl = document.getElementById('node-choices');

  const finish = () => { saveToSlot('auto'); onFinish(); };

  const renderStep1 = () => {
    const s = PROLOGUE.step1;
    iconEl.textContent = s.icon;
    kickerEl.textContent = loc(s, 'kicker');
    titleEl.textContent = loc(s, 'title');
    dlgEl.hidden = true;
    descEl.textContent = loc(s, 'text');
    extraEl.innerHTML = '';
    choicesEl.innerHTML = '';
    const nextBtn = document.createElement('button');
    nextBtn.className = 'btn-primary tilt-btn';
    nextBtn.textContent = t('prologueNext');
    nextBtn.onclick = () => { Audio.playTick(); renderStep2(); };
    choicesEl.appendChild(nextBtn);
    addChoice(choicesEl, t('prologueSkip'), finish);
  };

  const renderStep2 = () => {
    const s = PROLOGUE.step2ByClass[run.classId] || PROLOGUE.step2ByClass.vityaz;
    iconEl.innerHTML = `<div class="dialogue-header-portrait"><img src="./assets/portraits/${cls.id}.webp" alt="" onerror="this.parentElement.textContent='${s.icon}'" /></div>`;
    kickerEl.textContent = isEn ? 'Prologue · II / III' : 'Пролог · II / III';
    titleEl.textContent = loc(s, 'title');
    dlgEl.hidden = false;
    dlgEl.innerHTML = `<div class="dialogue-turn hero-line"><strong>${loc(s, 'speaker')}</strong>${loc(s, 'quote')}</div>`;
    descEl.textContent = loc(s, 'text');
    extraEl.innerHTML = '';
    choicesEl.innerHTML = '';
    const nextBtn = document.createElement('button');
    nextBtn.className = 'btn-primary tilt-btn';
    nextBtn.textContent = t('prologueNext');
    nextBtn.onclick = () => { Audio.playTick(); renderStep3(); };
    choicesEl.appendChild(nextBtn);
    addChoice(choicesEl, t('prologueSkip'), finish);
  };

  const renderStep3 = () => {
    const s = PROLOGUE.step3;
    iconEl.textContent = s.icon;
    kickerEl.textContent = loc(s, 'kicker');
    titleEl.textContent = loc(s, 'title');
    dlgEl.hidden = false;
    dlgEl.innerHTML = `<div class="dialogue-turn"><strong>${RAVEN.icon} ${loc(RAVEN, 'name')}</strong>${loc(s, 'ravenLine')}</div>`;
    descEl.textContent = loc(s, 'desc');
    extraEl.innerHTML = '';
    choicesEl.innerHTML = '';
    s.choices.forEach((ch) => {
      const btn = document.createElement('button');
      btn.className = 'btn-secondary tilt-btn';
      const tag = isEn ? ch.tagEn : ch.tag;
      const label = loc(ch, 'text');
      btn.innerHTML = `<span class="choice-tag ${ch.cls}">${tag}</span>${label}`;
      btn.onclick = () => {
        Audio.playTick();
        if (ch.align) run.align += ch.align;
        if (ch.maxHp) { run.maxHp += ch.maxHp; run.hp += ch.maxHp; }
        if (ch.campShield) run.campBonusShield = (run.campBonusShield || 0) + ch.campShield;
        if (ch.gold) run.gold += ch.gold;
        if (ch.atk) run.atk += ch.atk;
        run.flags.prologueVow = ch.id;
        run.chronicle.push(isEn ? `Oath to the Prophetic Raven: ${label}` : `Клятва Вещему Ворону: ${label}`);
        finish();
      };
      choicesEl.appendChild(btn);
    });
  };

  renderStep1();
}

/** Показывает межглавный сюжетный свиток с репликой Вещего Ворона */
export function openChapterScroll(onContinue) {
  const run = GameState.run;
  const ch = CHAPTERS[run.chapter - 1] || CHAPTERS[0];
  const isEn = getLanguage() === 'en';

  const iconEl = document.getElementById('node-icon');
  const kickerEl = document.getElementById('node-kicker');
  const titleEl = document.getElementById('node-title');
  const dlgEl = document.getElementById('node-dialogue-box');
  const descEl = document.getElementById('node-desc');
  const extraEl = document.getElementById('node-extra');
  const choicesEl = document.getElementById('node-choices');

  iconEl.textContent = '📜';
  kickerEl.textContent = `${t('chapterScrollKicker')} · ${run.chapter} / 10`;
  titleEl.textContent = loc(ch, 'name');
  const ravenNote = RAVEN_CHAPTER_NOTES[run.chapter]?.[isEn ? 'en' : 'ru'] || '';
  const karmaNote = getRavenKarmaNote(run.align, isEn);
  dlgEl.hidden = false;
  dlgEl.innerHTML = `<div class="dialogue-turn"><strong>${RAVEN.icon} ${loc(RAVEN, 'name')}</strong>${ravenNote}${karmaNote ? `<div style="margin-top:6px;opacity:0.88;font-style:italic;">${karmaNote}</div>` : ''}</div>`;
  descEl.textContent = loc(ch, 'story');
  extraEl.innerHTML = '';
  choicesEl.innerHTML = '';

  const btn = document.createElement('button');
  btn.className = 'btn-primary tilt-btn';
  btn.textContent = t('continueJourney');
  btn.onclick = () => { Audio.playTick(); onContinue(); };
  choicesEl.appendChild(btn);
}

/** Сцена после победы над боссом главы: последние слова и реакция Вещего Ворона */
export function openBossAftermath(onContinue) {
  const run = GameState.run, ch = CHAPTERS[run.chapter - 1] || CHAPTERS[0], isEn = getLanguage() === 'en';
  const narr = BOSS_NARRATIVE[run.chapter] || BOSS_NARRATIVE[1];
  const bossPortMap = { 1:'boss_warrior',2:'boss_2',3:'enemy_elite',4:'boss_4',5:'boss_caster',6:'boss_6',7:'boss_7',8:'boss_8',9:'boss_9',10:'boss_10' };
  const bPort = bossPortMap[run.chapter] || 'boss_warrior';

  document.getElementById('node-icon').innerHTML = `<div class="dialogue-header-portrait"><img src="./assets/portraits/${bPort}.webp" alt="" style="filter:grayscale(0.6) brightness(0.85);" onerror="this.parentElement.textContent='💀'" /></div>`;
  document.getElementById('node-kicker').textContent = t('bossAftermathKicker');
  document.getElementById('node-title').textContent = isEn ? `${loc(ch.boss, 'name')} — Vanquished` : `${loc(ch.boss, 'name')} — Повержен`;
  const dlgEl = document.getElementById('node-dialogue-box');
  dlgEl.hidden = false;
  dlgEl.innerHTML = `
    <div class="dialogue-turn boss-line"><strong>${loc(ch.boss, 'name')}</strong>${loc(narr, 'bossLastWords')}</div>
    <div class="dialogue-turn"><strong>${RAVEN.icon} ${loc(RAVEN, 'name')}</strong>${loc(narr, 'ravenAftermath')}</div>
  `;
  document.getElementById('node-desc').textContent = '';
  document.getElementById('node-extra').innerHTML = '';
  const choicesEl = document.getElementById('node-choices');
  choicesEl.innerHTML = '';
  const btn = document.createElement('button');
  btn.className = 'btn-primary tilt-btn';
  btn.textContent = run.chapter >= 10 ? t('toEpilogue') : t('toNextChapter');
  btn.onclick = () => { Audio.playTick(); onContinue(); };
  choicesEl.appendChild(btn);
}

/** Интерактивный предбоевой диалог с боссом главы (выбор ответа даёт тактический бонус) */
export function openBossConfrontation(onStartFight) {
  const run = GameState.run;
  const ch = CHAPTERS[run.chapter - 1] || CHAPTERS[0];
  const cls = CLASSES[run.classId];
  const isEn = getLanguage() === 'en';
  const bossName = loc(ch.boss, 'name');
  const bossLine = isEn ? ch.boss.linesEn[0] : ch.boss.lines[0];

  const bossPortMap = { 1:'boss_warrior',2:'boss_2',3:'enemy_elite',4:'boss_4',5:'boss_caster',6:'boss_6',7:'boss_7',8:'boss_8',9:'boss_9',10:'boss_10' };
  const bPort = bossPortMap[run.chapter] || 'boss_warrior';
  document.getElementById('node-icon').innerHTML = `<div class="dialogue-header-portrait"><img src="./assets/portraits/${bPort}.webp" alt="" onerror="this.parentElement.textContent='👑'" /></div>`;
  document.getElementById('node-kicker').textContent = t('bossConfrontKicker');
  document.getElementById('node-title').textContent = bossName;
  const dlgEl = document.getElementById('node-dialogue-box');
  dlgEl.hidden = false;
  const bossNarr = BOSS_NARRATIVE[run.chapter];
  const heroLine = bossNarr ? loc(bossNarr, 'heroReply') : loc(cls, 'quote');
  dlgEl.innerHTML = `
    <div class="dialogue-turn boss-line"><strong>${bossName}</strong>${bossLine}</div>
    <div class="dialogue-turn hero-line"><strong>${loc(cls, 'name')}</strong>${heroLine}</div>
  `;
  document.getElementById('node-desc').textContent = isEn
    ? 'Choose your opening stance before clashing blades:'
    : 'Выберите ответ и боевую стойку перед началом схватки:';
  document.getElementById('node-extra').innerHTML = '';
  const choicesEl = document.getElementById('node-choices');
  choicesEl.innerHTML = '';

  addChoice(choicesEl, isEn ? '“Your reign ends in light!” (+15 Shield at start, +5 Light)' : '«Твоей власти пришёл конец!» (+15 Щита в начале боя, +5 Свет)', () => {
    run.align += 5;
    onStartFight({ shield: 15 });
  });
  addChoice(choicesEl, isEn ? '“Let ancient runes decide!” (+8 Mana at start)' : '«Пусть древние руны решат наш спор!» (+8 Маны в начале боя)', () => {
    onStartFight({ mana: 8 });
  });
  addChoice(choicesEl, isEn ? '“I fear neither ash nor death!” (+2 Base Attack, -5 Ash)' : '«Я не боюсь ни пепла, ни смерти!» (+2 к Атаке, -5 Пепел)', () => {
    run.align -= 5;
    run.atk += 2;
    onStartFight({});
  });
}

/** Финальный свиток Эпилога с последствиями флагов */
export function openEpilogueScreen(onReturnMenu) {
  const run = GameState.run, isEn = getLanguage() === 'en';
  const iconEl = document.getElementById('node-icon'), kickerEl = document.getElementById('node-kicker');
  const titleEl = document.getElementById('node-title'), dlgEl = document.getElementById('node-dialogue-box');
  const descEl = document.getElementById('node-desc'), extraEl = document.getElementById('node-extra'), choicesEl = document.getElementById('node-choices');

  let endingTitle, endingBody, endingQuote;
  if (run.align >= 20) {
    endingTitle = isEn ? 'Ending I: Dawn Over the Kurgan' : 'Концовка I: Светлый Рассвет';
    endingQuote = isEn ? '“The black sun shatters, and warm rain washes the gray cinders from the pines.”' : '«Чёрное солнце рассыпается искрами, и тёплый дождь смывает серый пепел с сосен.»';
    endingBody = isEn ? 'Having preserved mercy and ancient oaths, you turned the Kurgan’s heart into a beacon of renewal.' : 'Сохранив милосердие и древние клятвы, вы обратили Сердце Кургана в маяк обновления. В израненные степи возвращается жизнь.';
  } else if (run.align <= -20) {
    endingTitle = isEn ? 'Ending II: Throne of Cinders' : 'Концовка II: Трон Пепла';
    endingQuote = isEn ? '“You claimed the obsidian crown—and the legions of Nav knelt before a new sovereign.”' : '«Вы возложили на чело обсидиановый венец — и легионы Нави преклонили колени перед новым владыкой.»';
    endingBody = isEn ? 'By embracing forbidden ash at every turn, you did not destroy the darkness—you mastered it.' : 'Принимая запретную силу пепла на каждом перепутье, вы не уничтожили тьму — вы подчинили её своей воле.';
  } else {
    endingTitle = isEn ? 'Ending III: Balance of the Kurgan' : 'Концовка III: Равновесие Кургана';
    endingQuote = isEn ? '“Neither light nor shadow claimed the seal. The gates stand locked for another age.”' : '«Ни свет, ни тень не завладели печатью. Врата заперты ещё на тысячу лет.»';
    endingBody = isEn ? 'Walking the razor’s edge between mercy and ruthlessness, you sealed the breach and returned as a legend.' : 'Пройдя по лезвию между милосердием и суровостью, вы запечатали разлом и вернулись домой легендой.';
  }

  const endKey = run.align >= 20 ? 'light' : run.align <= -20 ? 'dark' : 'balance';
  const ravenFarewell = RAVEN_EPILOGUE[endKey][isEn ? 'en' : 'ru'];
  iconEl.textContent = '👑'; kickerEl.textContent = t('epilogueKicker'); titleEl.textContent = endingTitle;
  dlgEl.hidden = false;
  dlgEl.innerHTML = `<div class="dialogue-turn">${endingQuote}</div><div class="dialogue-turn"><strong>${RAVEN.icon} ${loc(RAVEN, 'name')}</strong>${ravenFarewell}</div>`;
  descEl.textContent = endingBody;

  const flagNotes = [
    ['spared_spirit', isEn ? '• The Old Smith’s ghost still tends the eternal forge.' : '• Дух Старого Кузнеца по-прежнему хранит негасимый горн.', isEn ? '• The ruined smithy lies cold and silent.' : '• Разрушенная кузница остыла навсегда.'],
    ['saved_caravan', isEn ? '• The rescued merchants reopened trade across the pass.' : '• Спасённый обоз вновь открыл торговый тракт.', isEn ? '• Wild grass grows over the plundered wagons.' : '• Разграбленные повозки заросли полынью.'],
    ['oath_keeper', isEn ? '• You delivered the fallen vityaz’s medallion to his kin.' : '• Вы передали медальон павшего витязя его роду.', isEn ? '• A nameless grave remains unmarked in the mist.' : '• Безымянная могила так и осталась в тумане.'],
    ['crown_refused', isEn ? '• The shattered Crown of Cinders can never corrupt another.' : '• Разбитый Венец Пепла больше никого не искусит.', isEn ? '• Cold embers still whisper beneath your helm.' : '• Холодные угли венца всё ещё шепчут под вашим шлемом.']
  ];
  extraEl.innerHTML = flagNotes.filter(([k]) => run.flags[k] !== undefined).map(([k, yesTxt, noTxt]) => `<div class="epilogue-consequence">${run.flags[k] ? yesTxt : noTxt}</div>`).join('');
  choicesEl.innerHTML = '';
  const btn = document.createElement('button'); btn.className = 'btn-primary tilt-btn'; btn.textContent = t('returnMenu'); btn.onclick = onReturnMenu; choicesEl.appendChild(btn);
}

export function renderMap(onEnterNode) {
  const run = GameState.run;
  if (!run.map) run.map = generateChapterMap();
  const ch = CHAPTERS[run.chapter - 1] || CHAPTERS[0];
  document.getElementById('map-chapter-title').textContent = loc(ch, 'name');
  document.getElementById('map-chapter-desc').textContent = loc(ch, 'desc');

  // Легенда карты
  const legendEl = document.getElementById('map-legend');
  if (legendEl) {
    legendEl.innerHTML = Object.values(NODE_META)
      .map((m) => `<span class="legend-item"><span>${m.icon}</span> ${t(m.labelKey)}</span>`)
      .join('');
  }

  const svg = document.getElementById('map-svg');
  svg.innerHTML = '';
  const nodes = run.map.nodes, byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const current = run.map.currentNodeId ? byId[run.map.currentNodeId] : null;
  const reachable = new Set(current ? current.next : nodes.filter((n) => n.col === 0).map((n) => n.id));

  // Кривые тропы подземелья
  nodes.forEach((n) => {
    n.next.forEach((tid) => {
      const tNode = byId[tid]; if (!tNode) return;
      const isAvail = reachable.has(tid) && (!current || current.id === n.id);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const mx = (n.x + tNode.x) / 2;
      path.setAttribute('d', `M ${n.x} ${n.y} C ${mx} ${n.y}, ${mx} ${tNode.y}, ${tNode.x} ${tNode.y}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', isAvail ? '#e5a93c' : n.visited && tNode.visited ? 'rgba(56,201,122,0.55)' : 'rgba(255,255,255,0.18)');
      path.setAttribute('stroke-width', isAvail ? '3.2' : '2');
      path.setAttribute('stroke-dasharray', isAvail ? '0' : '5 5');
      svg.appendChild(path);
    });
  });

  // Узлы подземелья
  nodes.forEach((n) => {
    const canGo = reachable.has(n.id);
    const meta = NODE_META[n.type] || NODE_META.combat;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.style.cursor = canGo ? 'pointer' : 'default';

    const titleTag = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    titleTag.textContent = `${meta.icon} ${t(meta.labelKey)}`;
    g.appendChild(titleTag);

    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', n.x); circle.setAttribute('cy', n.y);
    circle.setAttribute('r', n.type === 'boss' ? '32' : '22');
    circle.setAttribute('fill', n.visited ? '#253b2b' : canGo ? meta.fill : '#16131f');
    circle.setAttribute('stroke', canGo ? '#e5a93c' : n.visited ? '#38c97a' : '#574c41');
    circle.setAttribute('stroke-width', canGo ? '3.2' : '1.5');
    g.appendChild(circle);

    const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    txt.setAttribute('x', n.x); txt.setAttribute('y', n.y + 6); txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', n.type === 'boss' ? '24' : '18');
    txt.textContent = meta.icon;
    g.appendChild(txt);

    if (canGo) {
      g.addEventListener('click', () => {
        Audio.playTick();
        animateTraveler(current || { x: 25, y: 230 }, n, () => {
          n.visited = true; run.map.currentNodeId = n.id; saveToSlot('auto'); onEnterNode(n);
        });
      });
    }
    svg.appendChild(g);
  });
}

function animateTraveler(from, to, done) {
  const dot = document.getElementById('map-traveler');
  if (!dot) { done(); return; }
  dot.style.display = 'block';
  dot.style.left = `${(from.x / 1120) * 100}%`; dot.style.top = `${(from.y / 460) * 100}%`;
  requestAnimationFrame(() => { dot.style.left = `${(to.x / 1120) * 100}%`; dot.style.top = `${(to.y / 460) * 100}%`; });
  setTimeout(() => { dot.style.display = 'none'; done(); }, 540);
}

export function openNodeScreen(node, onDone) {
  const run = GameState.run, isEn = getLanguage() === 'en';
  const iconEl = document.getElementById('node-icon'), kickerEl = document.getElementById('node-kicker');
  const titleEl = document.getElementById('node-title'), dlgEl = document.getElementById('node-dialogue-box');
  const descEl = document.getElementById('node-desc'), extraEl = document.getElementById('node-extra'), choicesEl = document.getElementById('node-choices');
  kickerEl.textContent = ''; dlgEl.hidden = true; extraEl.innerHTML = ''; choicesEl.innerHTML = '';

  // Глубокая многоступенчатая сюжетная встреча главы (не более 1 раза за главу)
  if (node.type === 'story') {
    if (!Array.isArray(run.seenStories)) run.seenStories = [];
    const dlg = STORY_DIALOGUES[Math.min(STORY_DIALOGUES.length - 1, run.chapter - 1)];
    if (run.seenStories.includes(dlg.chapter)) {
      // Если сюжетный диалог этой главы уже пройден (например, на старом сейве) — показываем уникальное событие
      return openNodeScreen({ ...node, type: 'event' }, onDone);
    }
    run.seenStories.push(dlg.chapter);
    const cls = CLASSES[run.classId];
    iconEl.innerHTML = dlg.portrait
      ? `<div class="dialogue-header-portrait"><img src="./assets/portraits/${dlg.portrait}.webp" alt="" onerror="this.parentElement.textContent='${dlg.icon}'" /></div>`
      : dlg.icon;
    kickerEl.textContent = t('storyEncounterKicker');
    titleEl.textContent = loc(dlg, 'title');
    dlgEl.hidden = false;
    dlgEl.innerHTML = '<div class="dialogue-history" id="dlg-history"></div>';
    descEl.textContent = '';

    const historyEl = document.getElementById('dlg-history');
    const renderStep = (nodeKey) => {
      const step = dlg.nodes[nodeKey];
      if (!step) { onDone(); return; }
      step.turns.forEach((turn) => {
        const isHero = turn.who === 'hero';
        const speaker = isHero ? loc(cls, 'name') : loc(turn, 'who');
        const div = document.createElement('div');
        div.className = `dialogue-turn ${isHero ? 'hero-line' : ''}`;
        div.innerHTML = `<strong>${speaker}</strong>${loc(turn, 'text')}`;
        historyEl.appendChild(div);
      });
      historyEl.scrollTop = historyEl.scrollHeight;

      choicesEl.innerHTML = '';
      step.choices.forEach((ch) => {
        if (ch.reqClass && ch.reqClass !== run.classId) return;
        if (ch.reqFlag && !run.flags[ch.reqFlag]) return;
        if (ch.reqAlignMin !== undefined && run.align < ch.reqAlignMin) return;
        if (ch.reqAlignMax !== undefined && run.align > ch.reqAlignMax) return;

        const btn = document.createElement('button');
        btn.className = 'btn-secondary tilt-btn';
        const tagTxt = ch.tag ? (isEn && ch.tagEn ? ch.tagEn : ch.tag) : '';
        const tagCls = ch.reqClass ? 'class-tag' : ch.reqAlignMin !== undefined ? 'light-tag' : ch.reqAlignMax !== undefined ? 'ash-tag' : '';
        const label = loc(ch, 'text');
        btn.innerHTML = `${tagTxt ? `<span class="choice-tag ${tagCls}">${tagTxt}</span>` : ''}${label}`;

        btn.onclick = () => {
          Audio.playTick();
          if (ch.next) {
            const heroEcho = document.createElement('div');
            heroEcho.className = 'dialogue-turn hero-line';
            heroEcho.innerHTML = `<strong>${loc(cls, 'name')}</strong>${label}`;
            historyEl.appendChild(heroEcho);
            renderStep(ch.next);
          } else {
            if (ch.align) run.align += ch.align;
            if (ch.gold) run.gold += ch.gold;
            if (ch.atk) run.atk += ch.atk;
            if (ch.maxHp) run.maxHp += ch.maxHp;
            if (ch.heal) run.hp = Math.max(1, Math.min(getDerivedStats(run).maxHp, run.hp + ch.heal));
            if (ch.talentPt) run.talentPoints += ch.talentPt;
            if (ch.relic) { const pool = RELICS.filter((r) => !run.relics.includes(r.id) && !(run.relicBag || []).includes(r.id)); if (pool.length) run.relics.push(pool[Math.floor(Math.random() * pool.length)].id); }
            if (ch.gear) run.bag.push({ ...EQUIPMENT_POOL[Math.floor(Math.random() * EQUIPMENT_POOL.length)] });
            run.chronicle.push(`«${loc(dlg, 'title')}»: ${label}`);
            saveToSlot('auto');
            onDone();
          }
        };
        choicesEl.appendChild(btn);
      });
    };
    renderStep(dlg.startNode || 'root');
    return;
  }

  // Святилище
  if (node.type === 'shrine') {
    iconEl.textContent = '⛩️';
    titleEl.textContent = t('shrineTitle');
    descEl.textContent = t('shrineDesc');
    applyChoiceButton(choicesEl, { text: 'Помолиться Свету (+35 HP, +10 Свет)', textEn: 'Pray to the Light (+35 HP, +10 Light)', heal: 35, align: 10 }, t('shrineTitle'), null, onDone);
    applyChoiceButton(choicesEl, { text: 'Принести кровную жертву (+4 Атаки, -15 HP, -10 Пепел)', textEn: 'Blood offering (+4 Attack, -15 HP, -10 Ash)', atk: 4, heal: -15, align: -10 }, t('shrineTitle'), null, onDone);
    applyChoiceButton(choicesEl, { text: 'Попросить мудрости (+1 очко таланта)', textEn: 'Ask for wisdom (+1 Talent Point)', talentPt: 1, align: 5 }, t('shrineTitle'), null, onDone);
    return;
  }

  // Тайник
  if (node.type === 'treasure') {
    iconEl.textContent = '💎';
    titleEl.textContent = t('treasureTitle');
    descEl.textContent = t('treasureDesc');
    applyChoiceButton(choicesEl, { text: 'Вскрыть ларь (+1 экипировка, +35 золота)', textEn: 'Pry open the chest (+1 Gear, +35 Gold)', gear: true, gold: 35 }, t('treasureTitle'), null, onDone);
    applyChoiceButton(choicesEl, { text: 'Снять рунную печать (+1 реликвия, -10 HP)', textEn: 'Break the rune ward (+1 Relic, -10 HP)', relic: true, heal: -10 }, t('treasureTitle'), null, onDone);
    return;
  }

  // Привал
  if (node.type === 'camp') {
    const derived = getDerivedStats(run), heal = Math.round(derived.maxHp * 0.35);
    iconEl.textContent = '🔥'; titleEl.textContent = t('campTitle'); descEl.textContent = t('campDesc');
    addChoice(choicesEl, isEn ? `Rest by the fire (+${heal} HP)` : `Отдохнуть у огня (+${heal} HP)`, () => { run.hp = Math.min(derived.maxHp, run.hp + heal); Audio.playHeal(); onDone(); });
    addChoice(choicesEl, isEn ? 'Whet your blade (+2 Base Attack)' : 'Наточить клинок (+2 к базовой Атаке)', () => { run.atk += 2; onDone(); });
    if (Platform.canShowRewarded()) {
      const adBtn = addChoice(choicesEl, t('adCampBtn'), async () => {
        adBtn.disabled = true;
        const ok = await Platform.showRewarded();
        if (ok) {
          run.hp = derived.maxHp;
          run.campBonusShield = (run.campBonusShield || 0) + 15;
          Audio.playHeal();
          saveToSlot('auto');
          onDone();
        } else {
          adBtn.disabled = false;
        }
      });
      adBtn.classList.add('btn-ad');
    }
    return;
  }

  // Магазин
  if (node.type === 'shop') {
    const scale = 1 + (run.chapter - 1) * 0.15;
    const potionPrice = Math.round(30 * scale), relic = RELICS.find((r) => !run.relics.includes(r.id) && !(run.relicBag || []).includes(r.id)) || RELICS[0], relicPrice = Math.round(75 * scale);
    const eq = EQUIPMENT_POOL[Math.floor(Math.random() * EQUIPMENT_POOL.length)], eqPrice = Math.round(eq.price * scale);
    iconEl.textContent = '🛒'; titleEl.textContent = t('shopTitle');
    descEl.textContent = isEn ? `You carry ${run.gold} 🪙. Choose your wares:` : `У вас ${run.gold} 🪙. Выберите товар:`;
    const grid = document.createElement('div'); grid.className = 'shop-grid';
    [
      { label: isEn ? `🧪 Potion (+40 HP) — ${potionPrice} 🪙` : `🧪 Зелье (+40 HP) — ${potionPrice} 🪙`, buy: () => { if (run.gold >= potionPrice) { run.gold -= potionPrice; run.hp = Math.min(getDerivedStats(run).maxHp, run.hp + 40); } } },
      { label: `${relic.icon} ${loc(relic, 'name')} — ${relicPrice} 🪙`, buy: () => { if (run.gold >= relicPrice && !run.relics.includes(relic.id) && !(run.relicBag || []).includes(relic.id)) { run.gold -= relicPrice; run.relics.push(relic.id); } } },
      { label: `⚔️ ${loc(eq, 'name')} — ${eqPrice} 🪙`, buy: () => { if (run.gold >= eqPrice) { run.gold -= eqPrice; run.bag.push({ ...eq }); } } }
    ].forEach((item) => {
      const b = document.createElement('button'); b.className = 'shop-item'; b.textContent = item.label;
      b.onclick = () => { item.buy(); b.disabled = true; descEl.textContent = isEn ? `Remaining: ${run.gold} 🪙.` : `Осталось: ${run.gold} 🪙.`; saveToSlot('auto'); };
      grid.appendChild(b);
    });
    extraEl.appendChild(grid);
    if (Platform.canShowRewarded()) {
      const adGoldBtn = document.createElement('button');
      adGoldBtn.className = 'shop-item btn-ad';
      adGoldBtn.style.marginTop = '8px';
      adGoldBtn.textContent = t('adShopGoldBtn');
      adGoldBtn.onclick = async () => {
        adGoldBtn.disabled = true;
        const ok = await Platform.showRewarded();
        if (ok) {
          run.gold += 35;
          Audio.playHeal();
          descEl.textContent = isEn ? `Remaining: ${run.gold} 🪙.` : `Осталось: ${run.gold} 🪙.`;
          saveToSlot('auto');
        } else {
          adGoldBtn.disabled = false;
        }
      };
      extraEl.appendChild(adGoldBtn);
    }
    if (run.bag.length > 0 || (run.relicBag && run.relicBag.length > 0)) {
      const sellHead = document.createElement('h4');
      sellHead.style.cssText = 'margin:10px 0 6px;color:var(--accent);';
      sellHead.textContent = isEn ? 'Sell from Satchel (50% value):' : 'Продать из рюкзака (за 50% цены):';
      extraEl.appendChild(sellHead);
      const sellGrid = document.createElement('div');
      sellGrid.className = 'shop-grid';
      run.bag.forEach((item, idx) => {
        const val = Math.max(15, Math.round((item.price || 50) * 0.5));
        const sb = document.createElement('button');
        sb.className = 'shop-item';
        sb.textContent = `${isEn ? 'Sell' : 'Продать'}: ${loc(item, 'name')} (+${val} 🪙)`;
        sb.onclick = () => {
          const realIdx = run.bag.indexOf(item);
          if (realIdx !== -1) {
            run.bag.splice(realIdx, 1);
            run.gold += val;
            sb.remove();
            descEl.textContent = isEn ? `Remaining: ${run.gold} 🪙.` : `Осталось: ${run.gold} 🪙.`;
            saveToSlot('auto');
          }
        };
        sellGrid.appendChild(sb);
      });
      (run.relicBag || []).forEach((rid) => {
        const rel = RELICS.find((x) => x.id === rid);
        if (!rel) return;
        const val = 40;
        const sb = document.createElement('button');
        sb.className = 'shop-item';
        sb.textContent = `${isEn ? 'Sell' : 'Продать'}: ${rel.icon} ${loc(rel, 'name')} (+${val} 🪙)`;
        sb.onclick = () => {
          const idx = run.relicBag.indexOf(rid);
          if (idx !== -1) {
            run.relicBag.splice(idx, 1);
            run.gold += val;
            sb.remove();
            descEl.textContent = isEn ? `Remaining: ${run.gold} 🪙.` : `Осталось: ${run.gold} 🪙.`;
            saveToSlot('auto');
          }
        };
        sellGrid.appendChild(sb);
      });
      extraEl.appendChild(sellGrid);
    }
    addChoice(choicesEl, t('shopContinue'), onDone);
    return;
  }

  // Сюжетное событие (25 уникальных, без повторов за забег)
  if (!Array.isArray(run.seenEvents)) run.seenEvents = [];
  let unseen = EVENTS.filter((e) => !run.seenEvents.includes(e.id));
  if (unseen.length === 0) { run.seenEvents = []; unseen = EVENTS; }
  const ev = unseen[Math.floor(Math.random() * unseen.length)];
  run.seenEvents.push(ev.id);
  iconEl.textContent = ev.icon;
  titleEl.textContent = loc(ev, 'title');
  descEl.textContent = loc(ev, 'desc');
  ev.choices.forEach((ch) => applyChoiceButton(choicesEl, ch, loc(ev, 'title'), ev.flag, onDone));
}

function applyChoiceButton(container, ch, sourceTitle, flagKey, onDone) {
  const run = GameState.run;
  const label = loc(ch, 'text');
  addChoice(container, label, () => {
    if (ch.align) run.align += ch.align;
    if (ch.gold) run.gold += ch.gold;
    if (ch.atk) run.atk += ch.atk;
    if (ch.maxHp) run.maxHp += ch.maxHp;
    if (ch.heal) run.hp = Math.max(1, Math.min(getDerivedStats(run).maxHp, run.hp + ch.heal));
    if (ch.talentPt) run.talentPoints += ch.talentPt;
    if (ch.relic) { const pool = RELICS.filter((r) => !run.relics.includes(r.id) && !(run.relicBag || []).includes(r.id)); if (pool.length) run.relics.push(pool[Math.floor(Math.random() * pool.length)].id); }
    if (ch.gear) run.bag.push({ ...EQUIPMENT_POOL[Math.floor(Math.random() * EQUIPMENT_POOL.length)] });
    if (flagKey && ch.setFlag !== undefined) run.flags[flagKey] = ch.setFlag;
    run.chronicle.push(`«${sourceTitle}»: ${label}`);
    saveToSlot('auto');
    onDone();
  });
}

function addChoice(container, text, onClick) {
  const btn = document.createElement('button'); btn.className = 'btn-secondary tilt-btn'; btn.textContent = text; btn.onclick = onClick; container.appendChild(btn);
  return btn;
}
