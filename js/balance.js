import { FORMULAS, CLASSES, TALENT_TREES, createRunState, getDerivedStats } from './state.js';
import { CombatEngine } from './combat.js';
import { loc, getLanguage } from './i18n.js';

let lastReport = null;
let isRunning = false;

export function initBalanceUI() {
  const sliders = [
    ['bsl-edmg', 'bval-edmg', 'enemyDmgMult'],
    ['bsl-ehp',  'bval-ehp',  'enemyHpMult'],
    ['bsl-heal', 'bval-heal', 'healMult'],
    ['bsl-shd',  'bval-shd',  'shieldMult']
  ];
  sliders.forEach(([slId, valId]) => {
    const sl = document.getElementById(slId), vl = document.getElementById(valId);
    if (sl && vl) sl.addEventListener('input', () => { vl.textContent = `${Number(sl.value).toFixed(2)}x`; });
  });
  document.getElementById('bal-apply')?.addEventListener('click', () => {
    sliders.forEach(([slId, , key]) => { const sl = document.getElementById(slId); if (sl) FORMULAS[key] = Number(sl.value); });
    const st = document.getElementById('bal-status');
    if (st) st.textContent = getLanguage() === 'en' ? 'Multipliers applied to active game.' : 'Коэффициенты применены к активной игре.';
  });
  document.getElementById('bal-reset')?.addEventListener('click', () => {
    sliders.forEach(([slId, valId, key]) => {
      FORMULAS[key] = 1.0;
      const sl = document.getElementById(slId), vl = document.getElementById(valId);
      if (sl) sl.value = '1'; if (vl) vl.textContent = '1.00x';
    });
  });
  document.getElementById('bal-run-btn')?.addEventListener('click', () => { if (!isRunning) runSimulation(); });
  document.getElementById('bal-export-csv')?.addEventListener('click', () => exportReport('csv'));
  document.getElementById('bal-export-json')?.addEventListener('click', () => exportReport('json'));
}

export async function runSimulation() {
  isRunning = true;
  const runsPerClass = Number(document.getElementById('bal-runs')?.value || 100);
  const strategy = document.getElementById('bal-strategy')?.value || 'optimal';
  const cfg = {
    edmg: Number(document.getElementById('bsl-edmg')?.value || 1),
    ehp:  Number(document.getElementById('bsl-ehp')?.value || 1),
    heal: Number(document.getElementById('bsl-heal')?.value || 1),
    shd:  Number(document.getElementById('bsl-shd')?.value || 1)
  };
  const classIds = Object.keys(CLASSES), totalRuns = runsPerClass * classIds.length;
  let done = 0;
  const progEl = document.getElementById('bal-progress'), statusEl = document.getElementById('bal-status');
  const results = {};

  const prevFormulas = {
    enemyDmgMult: FORMULAS.enemyDmgMult, enemyHpMult: FORMULAS.enemyHpMult,
    healMult: FORMULAS.healMult, shieldMult: FORMULAS.shieldMult
  };
  FORMULAS.enemyDmgMult = cfg.edmg; FORMULAS.enemyHpMult = cfg.ehp;
  FORMULAS.healMult = cfg.heal; FORMULAS.shieldMult = cfg.shd;

  try {
    for (const cid of classIds) {
      const stat = { classId: cid, name: loc(CLASSES[cid], 'name'), wins: 0, chapterClear: Array(10).fill(0), totalTurns: 0, totalBattles: 0, endHpPctSum: 0, avgChapterSum: 0 };
      for (let i = 0; i < runsPerClass; i++) {
        const outcome = simulateSingleRun(cid, strategy);
        if (outcome.won) stat.wins++;
        for (let c = 0; c < outcome.clearedChapters; c++) stat.chapterClear[c]++;
        stat.totalTurns += outcome.turns; stat.totalBattles += outcome.battles;
        stat.endHpPctSum += outcome.hpPctSum; stat.avgChapterSum += outcome.reachedChapter;
        done++;
        if (done % 5 === 0 || done === totalRuns) {
          if (progEl) progEl.style.width = `${Math.round((done / totalRuns) * 100)}%`;
          if (statusEl) statusEl.textContent = `${done} / ${totalRuns}`;
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      results[cid] = stat;
    }
    lastReport = { timestamp: new Date().toISOString(), runsPerClass, strategy, cfg, results };
    renderSimulationReport(lastReport);
  } finally {
    Object.assign(FORMULAS, prevFormulas);
    isRunning = false;
  }
}

/** Авто-прокачка талантов и авто-экипировка для бота в реальном прогоне */
function autoBuildHero(run, strategy) {
  const order = strategy === 'aggressive'
    ? [...TALENT_TREES.offense.nodes, ...TALENT_TREES.utility.nodes, ...TALENT_TREES.defense.nodes]
    : strategy === 'defensive'
      ? [...TALENT_TREES.defense.nodes, ...TALENT_TREES.utility.nodes, ...TALENT_TREES.offense.nodes]
      : [
          TALENT_TREES.offense.nodes[0], TALENT_TREES.defense.nodes[0], TALENT_TREES.utility.nodes[0],
          TALENT_TREES.offense.nodes[1], TALENT_TREES.defense.nodes[1], TALENT_TREES.offense.nodes[2],
          TALENT_TREES.defense.nodes[3], TALENT_TREES.offense.nodes[5], TALENT_TREES.defense.nodes[5],
          ...TALENT_TREES.utility.nodes.slice(1)
        ];
  while (run.talentPoints > 0) {
    const next = order.find((n) => !run.talents.includes(n.id));
    if (!next) break;
    run.talents.push(next.id);
    run.talentPoints--;
  }
  const gearScore = (eq) => (eq ? (eq.atk || 0) * 4 + (eq.hp || 0) * 0.5 + (eq.crit || 0) * 100 + (eq.shield || 0) * 1.5 : 0);
  while (run.bag.length) {
    const item = run.bag.pop();
    if (gearScore(item) > gearScore(run.equipment[item.slot])) run.equipment[item.slot] = item;
  }
}

function simulateSingleRun(classId, strategy) {
  const run = createRunState(classId);
  const engine = new CombatEngine({ headless: true, run });
  let turns = 0, battles = 0, hpPctSum = 0, clearedChapters = 0;

  for (let ch = 1; ch <= 10; ch++) {
    run.chapter = ch;
    const encounters = ['normal', 'normal', 'elite', 'boss'];
    for (const kind of encounters) {
      autoBuildHero(run, strategy);
      battles++;
      engine.startBattle(kind);
      let bTurn = 0;
      while (engine.active && bTurn < 60) {
        bTurn++; turns++;
        engine.executeHeadlessTurn(strategy);
      }
      if (run.hp <= 0 || engine.enemy.hp > 0) {
        return { won: false, reachedChapter: ch, clearedChapters, turns, battles, hpPctSum };
      }
      const derived = getDerivedStats(run);
      hpPctSum += (run.hp / Math.max(1, derived.maxHp)) * 100;
    }
    const derived = getDerivedStats(run);
    run.hp = Math.min(derived.maxHp, run.hp + Math.round(derived.maxHp * 0.35));
    clearedChapters = ch;
  }
  return { won: true, reachedChapter: 10, clearedChapters, turns, battles, hpPctSum };
}

function renderSimulationReport(rep) {
  const isEn = getLanguage() === 'en';
  const rows = Object.values(rep.results);
  const winRates = rows.map((r) => Math.round((r.wins / rep.runsPerClass) * 100));
  const spread = Math.max(...winRates) - Math.min(...winRates);
  const verdictEl = document.getElementById('bal-verdict');
  if (verdictEl) {
    const ok = winRates.every((w) => w >= 35 && w <= 58) && spread <= 12;
    verdictEl.textContent = ok
      ? (isEn ? `✅ Balance is in ideal range (35–58%, spread ${spread}%).` : `✅ Баланс в идеальном коридоре (35–58%, разброс ${spread}%).`)
      : (isEn ? `⚠️ Adjustment needed: win rates ${winRates.join('% / ')}%, spread ${spread}%.` : `⚠️ Требуется подстройка: винрейты ${winRates.join('% / ')}%, разброс ${spread}% (норма ≤12%).`);
  }
  const tblWrap = document.getElementById('bal-table-wrap');
  if (tblWrap) {
    const headers = isEn ? ['Class', 'Win Rate', 'Avg Ch.', 'Turns/Fight', 'Post-Fight HP'] : ['Класс', 'Винрейт', 'Ср. глава', 'Ходов/бой', 'HP после боя'];
    tblWrap.innerHTML = `<table class="bal-table"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
      rows.map((r) => `<tr><td>${r.name}</td><td><strong>${Math.round((r.wins / rep.runsPerClass) * 100)}%</strong></td><td>${(r.avgChapterSum / rep.runsPerClass).toFixed(1)}</td><td>${(r.totalTurns / Math.max(1, r.totalBattles)).toFixed(1)}</td><td>${Math.round(r.endHpPctSum / Math.max(1, r.totalBattles))}%</td></tr>`).join('')
    }</tbody></table>`;
  }
  const chartWrap = document.getElementById('bal-chart-wrap');
  if (chartWrap) {
    const colors = ['#e5a93c', '#b55cff', '#38c97a'], bars = [];
    for (let ch = 0; ch < 10; ch++) {
      const gx = 30 + ch * 64;
      rows.forEach((r, idx) => {
        const pct = (r.chapterClear[ch] / rep.runsPerClass) * 100, h = Math.max(2, pct * 1.1);
        bars.push(`<rect x="${gx + idx * 16}" y="${130 - h}" width="13" height="${h}" fill="${colors[idx]}" rx="2"><title>${r.name} — Ch.${ch + 1}: ${Math.round(pct)}%</title></rect>`);
      });
      bars.push(`<text x="${gx + 20}" y="146" fill="#a99f91" font-size="11" text-anchor="middle">${isEn ? 'Ch.' : 'Гл.'}${ch + 1}</text>`);
    }
    chartWrap.innerHTML = `<svg viewBox="0 0 690 155" style="width:100%;height:auto;display:block;">${bars.join('')}</svg>`;
  }
}

export function exportReport(format) {
  if (!lastReport) return;
  let content = '', mime = 'application/json';
  if (format === 'json') content = JSON.stringify(lastReport, null, 2);
  else {
    mime = 'text/csv;charset=utf-8';
    const header = 'Class,WinRatePct,Ch1,Ch2,Ch3,Ch4,Ch5,Ch6,Ch7,Ch8,Ch9,Ch10';
    const lines = Object.values(lastReport.results).map((r) => [r.name, Math.round((r.wins / lastReport.runsPerClass) * 100), ...r.chapterClear.map((c) => Math.round((c / lastReport.runsPerClass) * 100))].join(','));
    content = [header, ...lines].join('\n');
  }
  const blob = new Blob([content], { type: mime }), url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `ash-kurgan-balance.${format}`; a.click(); URL.revokeObjectURL(url);
}
