import { CHAPTERS, CLASSES, GameState, createRunState, saveToSlot, loadFromSlot, eraseRunSaves, loadSettings, saveSettings, syncCloudSaves } from './state.js';
import { Audio } from './audio.js';
import { VFX } from './vfx.js';
import { Combat } from './combat.js';
import { Platform } from './platform.js';
import { renderMap, openNodeScreen, openPrologueScreen, openChapterScroll, openBossConfrontation, openBossAftermath, openEpilogueScreen } from './map.js';
import { initBalanceUI } from './balance.js';
import { initUI, showScreen, renderClassSelector, updateTopHUD, updateCombatUI, updateContinueButton } from './ui.js';
import { t, loc, setLanguage, onLanguageChange, getLanguage } from './i18n.js';

let selectedClass = 'vityaz';

window.addEventListener('error', (ev) => {
  console.error('[AshKurgan Error]', ev.message);
  const b = document.getElementById('error-banner');
  if (b) { b.hidden = false; b.textContent = `${t('errorPrefix')}: ${ev.message}`; }
});

async function runLoader() {
  const bar = document.getElementById('loading-bar'), pct = document.getElementById('loading-pct'), bio = document.getElementById('loading-biome');
  const titles = [t('loading1'), t('loading2'), t('loading3')];
  for (let i = 1; i <= 3; i++) {
    if (bio) bio.textContent = titles[i - 1];
    if (bar) bar.style.width = `${i * 33}%`;
    if (pct) pct.textContent = `${i * 33}%`;
    await new Promise((r) => setTimeout(r, 140));
  }
  if (bar) bar.style.width = '100%'; if (pct) pct.textContent = '100%';
  const screen = document.getElementById('loading-screen');
  if (screen) { screen.classList.add('fade-out'); setTimeout(() => screen.remove(), 520); }
}

/** Открывает карту главы (или межглавный сюжетный свиток в начале новой главы) */
function goToMap(withIntroScroll = false) {
  const run = GameState.run, ch = CHAPTERS[run.chapter - 1] || CHAPTERS[0];
  VFX.setBiome(ch.biome, run.chapter);
  Audio.setMusicMode('ambient');
  updateTopHUD();

  if (withIntroScroll) {
    showScreen('screen-node');
    openChapterScroll(() => goToMap(false));
    return;
  }

  showScreen('screen-map');
  Platform.setBannerVisible(true);
  renderMap((node) => {
    if (node.type === 'boss') {
      showScreen('screen-node');
      openBossConfrontation((preBuff) => {
        Platform.setBannerVisible(false);
        showScreen('screen-combat');
        VFX.resize();
        Combat.startBattle('boss', preBuff);
      });
    } else if (node.type === 'combat' || node.type === 'elite') {
      Platform.setBannerVisible(false);
      showScreen('screen-combat');
      VFX.resize();
      Combat.startBattle(node.type === 'combat' ? 'normal' : 'elite');
    } else {
      showScreen('screen-node');
      openNodeScreen(node, () => goToMap(false));
    }
  });
}

/** Применяет сохранённые настройки к DOM и контролам формы */
function applySavedSettings() {
  const s = loadSettings(), root = document.documentElement;
  root.setAttribute('data-cb', s.colorblind); root.setAttribute('data-font', s.fontSize);
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('set-quality', s.quality); setVal('set-cb', s.colorblind); setVal('set-font', s.fontSize); setVal('set-lang', s.lang);
  setVal('set-music', Math.round(s.musicVol * 100)); setVal('set-sfx', Math.round(s.sfxVol * 100));
  const vm = document.getElementById('val-music'), vs = document.getElementById('val-sfx');
  if (vm) vm.textContent = `${Math.round(s.musicVol * 100)}%`; if (vs) vs.textContent = `${Math.round(s.sfxVol * 100)}%`;
  if (s.lang !== getLanguage()) setLanguage(s.lang);
}

async function bootstrap() {
  Platform.setMuteHandler((muted) => Audio.setAdMuted(muted));
  await Platform.init();
  await syncCloudSaves();
  applySavedSettings();
  await VFX.init();
  Platform.setBannerVisible(true);
  initBalanceUI();
  initUI({
    onLoadRun: () => {
      Combat.active = false; clearTimeout(Combat.autoTimer);
      Audio.init();
      goToMap(false);
    },
    onReturnMenu: () => {
      Combat.active = false; clearTimeout(Combat.autoTimer);
      if (GameState.run && !GameState.run.dead) saveToSlot('auto');
      Audio.setMusicMode('ambient');
      showScreen('screen-menu');
      Platform.setBannerVisible(true);
    }
  });
  updateContinueButton();

  const rerenderClasses = () => renderClassSelector(selectedClass, (id) => { selectedClass = id; rerenderClasses(); });
  rerenderClasses();

  // Реактивное обновление открытого экрана при смене языка RU/EN
  window.addEventListener('ashkurgan:statsChanged', () => {
    if (Combat.active) updateCombatUI(Combat, (idx) => Combat.useSkill(idx));
  });

  onLanguageChange(() => {
    rerenderClasses();
    updateContinueButton();
    if (GameState.run) {
      updateTopHUD();
      if (Combat.active) updateCombatUI(Combat, (idx) => Combat.useSkill(idx));
      else if (document.getElementById('screen-map')?.classList.contains('active')) goToMap(false);
    }
  });

  // Быстрая кнопка переключения языка RU / EN в главном меню
  document.getElementById('btn-lang-quick')?.addEventListener('click', () => {
    const next = getLanguage() === 'ru' ? 'en' : 'ru';
    GameState.settings.lang = next;
    saveSettings();
    const sel = document.getElementById('set-lang');
    if (sel) sel.value = next;
    setLanguage(next);
  });

  // Кнопка повторного чтения свитка текущей главы в верхнем HUD
  document.getElementById('btn-story-recap')?.addEventListener('click', () => {
    if (!GameState.run || Combat.active) return;
    goToMap(true);
  });

  // Продолжить последний поход из автосейва в один клик
  document.getElementById('btn-continue-run')?.addEventListener('click', () => {
    Audio.init();
    const loaded = loadFromSlot('auto');
    if (loaded) goToMap(false);
    else updateContinueButton();
  });

  // Старт похода открывает интерактивный 3-шаговый Пролог с Вещим Вороном
  document.getElementById('btn-start-run')?.addEventListener('click', () => {
    Audio.init();
    GameState.run = createRunState(selectedClass);
    GameState.run.chronicle.push(t('runStarted', { name: loc(CLASSES[selectedClass], 'name') }));
    saveToSlot('auto');
    VFX.setBiome(CHAPTERS[0].biome, 1);
    Audio.setMusicMode('ambient');
    updateTopHUD();
    showScreen('screen-node');
    openPrologueScreen(() => goToMap(false));
  });

  const isDevHost = (!Platform.isVK && !Platform.isPikabu) || window.location.search.includes('dev=1');
  const toggleBal = () => { if (!isDevHost) return; const m = document.getElementById('modal-balance'); if (m) m.hidden = !m.hidden; };
  document.getElementById('btn-balance-menu')?.addEventListener('click', toggleBal);
  document.getElementById('btn-balance-hud')?.addEventListener('click', toggleBal);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyB') { e.preventDefault(); toggleBal(); }
  });

  document.getElementById('btn-autobattle')?.addEventListener('click', () => Combat.toggleAutoBattle());
  document.getElementById('btn-autospeed')?.addEventListener('click', () => Combat.cycleAutoSpeed());
  document.getElementById('btn-ultimate')?.addEventListener('click', () => Combat.useUltimate());
  document.getElementById('btn-tutorial')?.addEventListener('click', () => showInfoModal(t('helpTitle'), t('helpBody')));

  Combat.setCallbacks({
    onUpdateUI: (c) => updateCombatUI(c, (idx) => Combat.useSkill(idx)),
    onEnemyHit: (isCrit) => {
      const p = document.getElementById('enemy-portrait'); if (!p) return;
      p.classList.add('hit-shake'); if (isCrit) p.classList.add('crit-flash');
      setTimeout(() => p.classList.remove('hit-shake', 'crit-flash'), 280);
    },
    onHeroHit: () => {
      const p = document.getElementById('hero-portrait'); if (!p) return;
      p.classList.add('hit-shake'); setTimeout(() => p.classList.remove('hit-shake'), 280);
    },
    onVictory: (wasBoss) => {
      const run = GameState.run;
      if (wasBoss) {
        showScreen('screen-node');
        openBossAftermath(async () => {
          if (run.chapter >= 10) {
            Platform.setBannerVisible(true);
            openEpilogueScreen(() => showScreen('screen-menu'));
            return;
          }
          run.chapter++; run.map = null; saveToSlot('auto');
          await Platform.showInterstitial();
          goToMap(true);
        });
        return;
      }
      goToMap(false);
    },
    onDefeat: () => {
      const run = GameState.run;
      const canRevive = Platform.canShowRewarded() && run && (run.revivedChapter || 0) < run.chapter;
      const finishDefeat = async () => {
        eraseRunSaves(run);
        GameState.run = null;
        await Platform.showInterstitial();
        showScreen('screen-menu');
        Platform.setBannerVisible(true);
      };
      if (canRevive) {
        showInfoModal(t('defeatTitle'), t('defeatReviveMsg'), finishDefeat, {
          label: t('adReviveBtn'),
          onAction: async (btn, closeModal) => {
            btn.disabled = true;
            const ok = await Platform.showRewarded();
            if (ok) { closeModal(); Combat.reviveHero(); }
            else { btn.disabled = false; }
          }
        });
      } else {
        showInfoModal(t('defeatTitle'), t('defeatMsg'), finishDefeat);
      }
    }
  });

  await runLoader();
  Platform.notifyGameStarted();
}

function showInfoModal(title, body, onClose = null, extraAction = null) {
  const m = document.getElementById('modal-info');
  if (!m) return;
  document.getElementById('info-modal-title').textContent = title;
  document.getElementById('info-modal-body').textContent = body;
  const ok = document.getElementById('info-modal-ok');
  const adBtn = document.getElementById('info-modal-ad');
  const closeBtn = m.querySelector('.btn-close');
  const closeAndFinish = () => { m.hidden = true; if (onClose) onClose(); };
  if (ok) ok.onclick = closeAndFinish;
  if (closeBtn) closeBtn.onclick = closeAndFinish;
  if (adBtn) {
    if (extraAction) {
      adBtn.hidden = false;
      adBtn.disabled = false;
      adBtn.textContent = extraAction.label;
      adBtn.onclick = () => extraAction.onAction(adBtn, () => { m.hidden = true; });
    } else {
      adBtn.hidden = true;
      adBtn.onclick = null;
    }
  }
  m.hidden = false;
}

window.addEventListener('DOMContentLoaded', bootstrap);
