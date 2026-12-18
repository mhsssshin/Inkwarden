import type { Game } from '../game/Game';
import { CHAPTERS, CHAPTER_COUNT } from '../game/data/chapters';
import type { LocaleKey } from '../game/data/locales';
import { BLESSING_COST, BRUSHES, REKINDLE_COST, UPGRADES, upgradeCost, type BrushId } from '../game/data/upgrades';
import type { InkType } from '../game/types';
import type { ParchmentRenderer } from './ParchmentRenderer';
import { GUIDE_TABS, guideTab, type GuideTab } from './FieldGuide';

const ICON = {
  soundOn:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  soundOff:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>',
  video:
    '<svg class="ico-ad" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="15" height="14" rx="2.5" fill="currentColor"/><path d="M17 10l5-3v10l-5-3z" fill="currentColor"/><path d="M8 9.2v5.6l4.4-2.8z" fill="#F5EFE0"/></svg>',
  leaf: '<svg class="ico-leaf" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c6 5 6 13 0 20C6 15 6 7 12 2z" fill="#D97706" stroke="#92400e" stroke-width="1.4"/><path d="M12 5v15" stroke="#92400e" stroke-width="1.2"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="currentColor"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2.2" fill="none"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5c3-1 5.5-.6 8 1.2 2.5-1.8 5-2.2 8-1.2v14.5c-3-1-5.5-.6-8 1.2-2.5-1.8-5-2.2-8-1.2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 5.7v14.5" stroke="currentColor" stroke-width="2"/></svg>',
  skull:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c-4.4 0-8 3.2-8 7.5 0 2.5 1.2 4.3 3 5.4V19h10v-3.1c1.8-1.1 3-2.9 3-5.4C20 6.2 16.4 3 12 3z" fill="currentColor"/><circle cx="9" cy="11" r="2" fill="#F5EFE0"/><circle cx="15" cy="11" r="2" fill="#F5EFE0"/></svg>',
};

type Screen = 'title' | 'menu' | 'pause' | 'revive' | 'result' | 'guide' | 'none';

/**
 * DOM overlay UI: title, scriptorium (chapters / upgrades / brushes / blessing),
 * pause, rekindle, results, ad spinner and touch HUD buttons.
 */
export class ScriptoriumUI {
  private root: HTMLElement;
  private hud: HTMLElement;
  private screenEl: HTMLElement;
  private spinner: HTMLElement;
  private toastEl: HTMLElement;
  private screen: Screen = 'none';
  private adBusy = false;
  /** ad failures hide ad buttons for the rest of the screen */
  private adFailed = false;
  private menuChapter = 1;
  private resetArmed = 0;
  private guideFrom: 'title' | 'pause' = 'title';
  private guideTab: GuideTab = 'basics';
  private resultKind: 'clear' | 'defeat' | 'endless' | 'victory' = 'clear';
  renderer: ParchmentRenderer | null = null;

  constructor(private game: Game) {
    const root = document.getElementById('ui');
    if (!root) throw new Error('UI root missing');
    this.root = root;
    root.innerHTML = '';
    this.hud = el('div', 'hud');
    this.screenEl = el('div', 'screen');
    this.spinner = el('div', 'spinner-veil');
    this.spinner.innerHTML = `<div class="spinner"><div class="brush-spin"></div><span>${game.t('adLoading')}</span></div>`;
    this.toastEl = el('div', 'toast');
    root.append(this.hud, this.screenEl, this.spinner, this.toastEl);
    this.buildHud();
  }

  // ================================================================ HUD
  private buildHud(): void {
    const g = this.game;
    this.hud.innerHTML = `
      <div class="hud-tr">
        <button class="icon-btn" data-act="mute" aria-label="mute"></button>
        <button class="icon-btn" data-act="pause" aria-label="pause">${ICON.pause}</button>
      </div>
      <div class="inkwells">
        ${[0, 1, 2]
          .map(
            (i) => `<button class="inkwell ink-${i}" data-ink="${i}">
              <span class="well"><span class="liquid"></span></span>
              <span class="ink-name"></span>
              <span class="key">${i + 1}</span>
              <span class="lock">${ICON.lock}<em></em></span>
            </button>`,
          )
          .join('')}
      </div>
      <button class="wipe-btn" data-act="wipe">${g.t('wipe')}</button>
    `;
    this.hud.addEventListener('pointerdown', (e) => {
      const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      g.audio.resume();
      const act = t.dataset.act;
      if (t.dataset.ink !== undefined) g.selectInk(Number(t.dataset.ink) as InkType);
      else if (act === 'mute') g.toggleMute();
      else if (act === 'pause') g.pause();
      else if (act === 'wipe') g.wipe();
    });
  }

  refreshHud(): void {
    const g = this.game;
    const playing = g.state === 'playing' || g.state === 'paused' || g.state === 'revive';
    this.hud.classList.toggle('show', playing && !g.debugHideHud && !this.renderer?.cinematic);
    const mute = this.hud.querySelector('[data-act="mute"]') as HTMLElement;
    mute.innerHTML = g.save.data.muted ? ICON.soundOff : ICON.soundOn;
    mute.classList.toggle('off', g.save.data.muted);
    const names: LocaleKey[] = ['ink_obsidian', 'ink_ember', 'ink_aether'];
    this.hud.querySelectorAll<HTMLButtonElement>('.inkwell').forEach((b) => {
      const i = Number(b.dataset.ink) as InkType;
      const ok = g.inkAvailable(i);
      b.classList.toggle('active', g.selectedInk === i);
      b.classList.toggle('locked', !ok);
      (b.querySelector('.ink-name') as HTMLElement).textContent = g.t(names[i]);
      (b.querySelector('.lock em') as HTMLElement).textContent = g.t('unlockAt', { n: i === 1 ? 3 : 6 });
    });
    const wipe = this.hud.querySelector('.wipe-btn') as HTMLElement;
    wipe.textContent = g.t('wipe');
  }

  // ================================================================ helpers
  private show(screen: Screen, html: string, cls = ''): void {
    this.screen = screen;
    this.screenEl.className = `screen show ${cls}`;
    this.screenEl.innerHTML = html;
    this.screenEl.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (this.adBusy || b.disabled) return;
        this.game.audio.resume();
        this.game.audio.play('ui');
        this.onAction(b.dataset.act ?? '', b);
      }),
    );
  }

  hideScreen(): void {
    this.screen = 'none';
    this.screenEl.className = 'screen';
    this.screenEl.innerHTML = '';
  }

  toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('show');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('show');
  }

  banner(text: string, sub?: string, color?: string): void {
    this.renderer?.showBanner(text, sub, color);
  }

  bannerBusy(): boolean {
    const b = this.renderer?.banner;
    return !!b && b.t < b.dur - 0.3;
  }

  private goldChip(): string {
    return `<div class="gold-chip">${ICON.leaf}<b>${this.game.save.data.gold}</b></div>`;
  }

  private adButton(act: string, label: string, extra = ''): string {
    if (!this.game.sdk.adsAvailable || this.adFailed) {
      return `<button class="btn ad-btn unavailable" disabled data-act="none">${ICON.video}<span>${this.game.t('adUnavailable')}</span></button>`;
    }
    return `<button class="btn ad-btn ${extra}" data-act="${act}">${ICON.video}<span>${label}</span><i class="ad-tag">${this.game.t('adLabel')}</i></button>`;
  }

  /** Request an ad with an input-blocking spinner; game audio + sim pause while it plays. */
  runAd(type: 'midgame' | 'rewarded', onReward: () => void, onSkip: () => void = () => {}): void {
    const g = this.game;
    if (this.adBusy) return;
    this.adBusy = true;
    this.spinner.classList.add('show');
    g.input?.release();
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      this.adBusy = false;
      this.spinner.classList.remove('show');
      g.audio.setAdMute(false);
      g.engine.resumeFromAd();
      if (ok) onReward();
      else {
        if (type === 'rewarded') {
          this.adFailed = true;
          this.toast(g.t('adUnavailable'));
        }
        onSkip();
      }
    };
    g.sdk.requestAd(type, {
      onStart: () => {
        g.audio.setAdMute(true);
        g.engine.pauseForAd();
      },
      onFinish: () => done(true),
      onError: () => done(false),
    });
  }

  // ================================================================ screens
  showTitle(): void {
    const g = this.game;
    this.adFailed = false;
    g.setState('title');
    const d = g.save.data;
    const touch = matchMedia('(pointer: coarse)').matches;
    const playLabel = d.cleared === 0 ? g.t('play') : d.cleared >= CHAPTER_COUNT ? g.t('play') : g.t('continueCh', { n: g.nextChapter });
    this.show(
      'title',
      `
      <div class="title-wrap">
        <div class="logo">
          <div class="logo-main">${g.t('title')}</div>
          <div class="logo-sub">${g.t('subtitle')}</div>
        </div>
        <button class="btn btn-primary btn-play" data-act="play">${playLabel}</button>
        <div class="title-row">
          <button class="btn btn-ghost" data-act="menu">${g.t('scriptorium')}</button>
          <button class="btn btn-ghost btn-guide" data-act="guide">${ICON.book}${g.t('howToPlay')}</button>
          <button class="btn btn-ghost ${d.cleared >= CHAPTER_COUNT ? '' : 'locked'}" data-act="endless" ${d.cleared >= CHAPTER_COUNT ? '' : 'disabled'} title="${g.t('endlessLocked')}">
            ${d.cleared >= CHAPTER_COUNT ? '' : ICON.lock}${g.t('endless')}
          </button>
        </div>
        ${d.bestScore > 0 ? `<div class="title-best">${g.t('best')} ${d.bestScore.toLocaleString()}${d.endlessBest ? ` · ${g.t('endless')} ${g.t('waveEndless', { w: d.endlessBest })}` : ''}</div>` : ''}
      </div>
      <button class="icon-btn corner-mute ${d.muted ? 'off' : ''}" data-act="mute-title">${d.muted ? ICON.soundOff : ICON.soundOn}</button>
      <div class="controls-hint">${touch ? g.t('controlsTouch') : g.t('controlsDesk')}</div>
    `,
      'title-screen',
    );
  }

  showMenu(): void {
    const g = this.game;
    g.setState('menu');
    this.adFailed = false;
    if (this.menuChapter < 1 || this.menuChapter > g.nextChapter) this.menuChapter = g.nextChapter;
    this.renderMenu();
  }

  private renderMenu(): void {
    const g = this.game;
    const d = g.save.data;
    const endlessOpen = d.cleared >= CHAPTER_COUNT;
    const sel = this.menuChapter;
    const tiles = CHAPTERS.map((c) => {
      const open = c.id <= g.nextChapter;
      const stars = d.stars[c.id - 1] ?? 0;
      return `<button class="ch-tile ${open ? '' : 'locked'} ${sel === c.id ? 'sel' : ''} ${c.boss ? 'boss' : ''}" data-act="pick" data-ch="${c.id}" ${open ? '' : 'disabled'}>
          <span class="ch-num">${open ? c.id : ICON.lock}</span>
          ${c.boss && open ? `<span class="ch-boss">${ICON.skull}</span>` : ''}
          <span class="ch-stars">${[0, 1, 2].map((i) => `<i class="${i < stars ? 'on' : ''}">${ICON.star}</i>`).join('')}</span>
        </button>`;
    }).join('');
    const ups = UPGRADES.map((u) => {
      const lv = d.levels[u.id];
      const maxed = lv >= u.max;
      const cost = upgradeCost(u, lv);
      return `<div class="up-row">
          <div class="up-info"><b>${g.t(`up_${u.id}` as LocaleKey)}</b><span>${g.t(`upd_${u.id}` as LocaleKey)}</span></div>
          <div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>
          <button class="btn btn-buy" data-act="up" data-id="${u.id}" ${maxed || d.gold < cost ? 'disabled' : ''}>${maxed ? g.t('max') : `${ICON.leaf}${cost}`}</button>
        </div>`;
    }).join('');
    const brushes = BRUSHES.map((b) => {
      const owned = d.brushes.includes(b.id);
      const eq = d.brush === b.id;
      const btn = eq
        ? `<button class="btn btn-small" disabled>${g.t('equipped')}</button>`
        : owned
          ? `<button class="btn btn-small" data-act="equip" data-id="${b.id}">${g.t('equip')}</button>`
          : `<button class="btn btn-small btn-buy" data-act="brush" data-id="${b.id}" ${d.gold < b.cost ? 'disabled' : ''}>${ICON.leaf}${b.cost}</button>`;
      return `<div class="brush-card ${eq ? 'eq' : ''}">
          <div class="brush-art b-${b.id}"></div>
          <b>${g.t(`brush_${b.id}` as LocaleKey)}</b>
          <span>${g.t(`brushd_${b.id}` as LocaleKey)}</span>
          ${btn}
        </div>`;
    }).join('');
    const blessing = g.blessing
      ? `<div class="bless-on">✦ ${g.t('blessingActive')}</div>`
      : `<div class="bless-btns">
          ${this.adButton('bless-ad', g.t('watchAd'), 'btn-small')}
          <button class="btn btn-small btn-buy" data-act="bless-gold" ${d.gold < BLESSING_COST ? 'disabled' : ''}>${ICON.leaf}${BLESSING_COST}</button>
        </div>`;
    this.show(
      'menu',
      `
      <div class="panel menu-panel">
        <header class="menu-head">
          <h2>${g.t('scriptorium')}</h2>
          ${this.goldChip()}
          <button class="icon-btn ${d.muted ? 'off' : ''}" data-act="mute-menu">${d.muted ? ICON.soundOff : ICON.soundOn}</button>
        </header>
        <div class="menu-body">
          <section class="col-left">
            <h3>${g.t('chapterSelect')}</h3>
            <div class="ch-grid">${tiles}</div>
            <button class="btn btn-endless ${endlessOpen ? '' : 'locked'} ${sel === 0 ? 'sel' : ''}" data-act="pick" data-ch="0" ${endlessOpen ? '' : 'disabled'}>
              ${endlessOpen ? '∞' : ICON.lock} ${g.t('endless')}${endlessOpen ? (d.endlessBest ? ` · ${g.t('best')} ${d.endlessBest}` : '') : ''}
            </button>
            <div class="bless-card">
              <div class="bless-txt"><b>✦ ${g.t('blessing')}</b><span>${g.t('blessingDesc')}</span></div>
              ${blessing}
            </div>
          </section>
          <section class="col-right">
            <h3>${g.t('upgrades')}</h3>
            <div class="ups">${ups}</div>
            <h3>${g.t('brushes')}</h3>
            <div class="brushes">${brushes}</div>
          </section>
        </div>
        <footer class="menu-foot">
          <button class="btn btn-ghost" data-act="title">${g.t('back')}</button>
          <button class="btn btn-ghost btn-reset" data-act="reset">${this.resetArmed > Date.now() ? g.t('resetConfirm') : g.t('reset')}</button>
          <button class="btn btn-primary btn-begin" data-act="begin">${sel === 0 ? g.t('startEndless') : g.t('start', { n: sel })}</button>
        </footer>
      </div>`,
      'menu-screen',
    );
  }

  showPause(): void {
    const g = this.game;
    const d = g.save.data;
    const tog = (act: string, label: string, on: boolean) =>
      `<button class="btn toggle ${on ? 'on' : ''}" data-act="${act}"><span>${label}</span><b>${on ? g.t('on') : g.t('off')}</b></button>`;
    this.show(
      'pause',
      `<div class="panel modal">
        <h2>${g.t('paused')}</h2>
        <button class="btn btn-primary" data-act="resume">${g.t('resume')}</button>
        <div class="toggles">
          ${tog('t-sound', g.t('sound'), !d.muted)}
          ${tog('t-music', g.t('music'), d.musicOn)}
          ${tog('t-shake', g.t('shake'), d.shake)}
        </div>
        <button class="btn btn-ghost btn-guide" data-act="guide-pause">${ICON.book}${g.t('howToPlay')}</button>
        <div class="row">
          <button class="btn btn-ghost" data-act="restart">${g.t('restart')}</button>
          <button class="btn btn-ghost" data-act="quit">${g.t('quit')}</button>
        </div>
        <p class="small">${g.input?.lastType === 'touch' ? g.t('controlsTouch') : g.t('controlsDesk')}</p>
      </div>`,
      'modal-screen',
    );
  }

  /** the field guide: how to defend and attack, the inks, every shade and boss */
  showGuide(from: 'title' | 'pause', tab: GuideTab = this.guideTab): void {
    const g = this.game;
    this.guideFrom = from;
    this.guideTab = tab;
    const tabs = GUIDE_TABS.map(
      (k) => `<button class="g-tab ${k === tab ? 'on' : ''}" data-act="gtab" data-tab="${k}">${g.t(`guide${k[0].toUpperCase()}${k.slice(1)}` as LocaleKey)}</button>`,
    ).join('');
    this.show(
      'guide',
      `<div class="panel menu-panel guide-panel">
        <div class="menu-head">
          <h2>${g.t('howToPlay')}</h2>
          <nav class="g-tabs">${tabs}</nav>
        </div>
        <div class="g-body">${guideTab(g, tab)}</div>
        <div class="menu-foot">
          <p class="g-controls">${g.input?.lastType === 'touch' || matchMedia('(pointer: coarse)').matches ? g.t('controlsTouch') : g.t('controlsDesk')}</p>
          <button class="btn btn-primary" data-act="guide-back">${g.t('back')}</button>
        </div>
      </div>`,
      'menu-screen guide-screen',
    );
  }

  private closeGuide(): void {
    if (this.guideFrom === 'pause') this.showPause();
    else this.showTitle();
  }

  hidePause(): void {
    if (this.screen === 'pause') this.hideScreen();
  }

  showRevive(): void {
    const g = this.game;
    const d = g.save.data;
    this.show(
      'revive',
      `<div class="panel modal revive">
        <h2>${g.t('rekindleTitle')}</h2>
        <p>${g.t('rekindleDesc')}</p>
        <div class="choice">
          ${this.adButton('rekindle-ad', g.t('rekindleAd'))}
          <button class="btn btn-alt" data-act="rekindle-gold" ${d.gold < REKINDLE_COST ? 'disabled' : ''}>${ICON.leaf}<span>${g.t('rekindleGold', { n: REKINDLE_COST })}</span></button>
          <button class="btn btn-alt" data-act="end-chapter"><span>${g.t('endChapter')}</span></button>
        </div>
      </div>`,
      'modal-screen dim',
    );
  }

  showResult(kind: 'clear' | 'defeat' | 'endless' | 'victory'): void {
    this.resultKind = kind;
    this.adFailed = false;
    // a defeat banks its gold straight away (no reward choice)
    if (kind === 'defeat') this.game.claimReward(1);
    this.renderResult();
  }

  private renderResult(): void {
    const g = this.game;
    const r = g.run;
    const res = g.lastResult;
    const kind = this.resultKind;
    const title =
      kind === 'victory' ? g.t('victoryAll') : kind === 'clear' ? (CHAPTERS[g.chapterNum - 1].boss ? g.t('bossDefeated') : g.t('clear')) : kind === 'endless' ? g.t('endlessOver') : g.t('defeat');
    const stars =
      kind === 'clear' || kind === 'victory'
        ? `<div class="stars big">${[0, 1, 2].map((i) => `<i class="${i < res.stars ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.22}s">${ICON.star}</i>`).join('')}</div>`
        : '';
    const stat = (k: LocaleKey, v: string | number) => `<div class="stat"><span>${g.t(k)}</span><b>${v}</b></div>`;
    const stats = `
      ${kind === 'endless' ? stat('wavesSurvived', r.waves) : ''}
      ${stat('kills', r.kills)}
      ${stat('perfects', r.perfects)}
      ${stat('seals', r.seals)}
      ${stat('bestCombo', r.bestCombo)}
      ${stat('score', r.score.toLocaleString())}`;
    const offerChoice = !res.claimed && (kind === 'clear' || kind === 'victory' || kind === 'endless');
    let buttons = '';
    if (offerChoice) {
      buttons = `<div class="choice two">
          ${this.adButton('double', g.t('double'))}
          <button class="btn btn-alt" data-act="claim">${ICON.leaf}<span>${g.t('claim')}</span></button>
        </div>`;
    } else if (kind === 'clear' || kind === 'victory') {
      const hasNext = g.chapterNum < CHAPTER_COUNT;
      buttons = `<div class="row">
          <button class="btn btn-ghost" data-act="menu">${g.t('toScriptorium')}</button>
          <button class="btn btn-ghost" data-act="retry">${g.t('retry')}</button>
          ${hasNext ? `<button class="btn btn-primary" data-act="next">${g.t('next')}</button>` : `<button class="btn btn-primary" data-act="endless">${g.t('endless')}</button>`}
        </div>`;
    } else {
      buttons = `<div class="row">
          <button class="btn btn-ghost" data-act="menu">${g.t('toScriptorium')}</button>
          <button class="btn btn-primary" data-act="retry">${g.t('retry')}</button>
        </div>`;
    }
    this.show(
      'result',
      `<div class="panel modal result ${kind}">
        <h2>${title}</h2>
        ${kind === 'victory' ? `<p class="sub">${g.t('victorySub')}</p>` : ''}
        ${stars}
        ${res.newBest ? `<div class="new-best">${g.t('newBest')}</div>` : ''}
        <div class="stats">${stats}</div>
        <div class="reward">${ICON.leaf}<b>+${res.reward}</b><span>${g.t('goldEarned')}</span>${res.claimed ? '' : ''}</div>
        ${buttons}
      </div>`,
      'modal-screen dim',
    );
  }

  // ================================================================ actions
  private onAction(act: string, b: HTMLElement): void {
    const g = this.game;
    const d = g.save.data;
    switch (act) {
      case 'play':
        this.hideScreen();
        g.startChapter(g.nextChapter);
        break;
      case 'menu':
        this.showMenu();
        break;
      case 'title':
        this.showTitle();
        break;
      case 'endless':
        this.hideScreen();
        g.startChapter('endless');
        break;
      case 'mute-title':
        g.toggleMute();
        this.showTitle();
        break;
      case 'mute-menu':
        g.toggleMute();
        this.renderMenu();
        break;
      case 'pick': {
        this.menuChapter = Number(b.dataset.ch);
        this.renderMenu();
        break;
      }
      case 'begin':
        this.hideScreen();
        g.startChapter(this.menuChapter === 0 ? 'endless' : this.menuChapter);
        break;
      case 'up': {
        const u = UPGRADES.find((x) => x.id === b.dataset.id);
        if (!u) break;
        const lv = d.levels[u.id];
        const cost = upgradeCost(u, lv);
        if (lv >= u.max || d.gold < cost) {
          this.toast(g.t('notEnough'));
          break;
        }
        d.gold -= cost;
        d.levels[u.id] = lv + 1;
        g.save.save();
        g.audio.play('unlock');
        this.renderMenu();
        break;
      }
      case 'brush': {
        const br = BRUSHES.find((x) => x.id === b.dataset.id);
        if (!br || d.gold < br.cost) {
          this.toast(g.t('notEnough'));
          break;
        }
        d.gold -= br.cost;
        d.brushes.push(br.id);
        d.brush = br.id;
        g.save.save();
        g.audio.play('unlock');
        this.renderMenu();
        break;
      }
      case 'equip':
        d.brush = b.dataset.id as BrushId;
        g.save.save();
        this.renderMenu();
        break;
      case 'bless-ad':
        this.runAd('rewarded', () => {
          g.blessing = true;
          g.audio.play('unlock');
          this.toast(g.t('rewardBlessing'));
          this.renderMenu();
        }, () => this.renderMenu());
        break;
      case 'bless-gold':
        if (g.buyBlessing()) {
          g.audio.play('unlock');
          this.toast(g.t('rewardBlessing'));
        } else this.toast(g.t('notEnough'));
        this.renderMenu();
        break;
      case 'reset':
        if (this.resetArmed > Date.now()) {
          g.save.reset();
          g.applySettings();
          this.resetArmed = 0;
          this.menuChapter = 1;
        } else this.resetArmed = Date.now() + 3000;
        this.renderMenu();
        break;
      case 'guide':
        this.showGuide('title', 'basics');
        break;
      case 'guide-pause':
        this.showGuide('pause', 'basics');
        break;
      case 'gtab':
        this.showGuide(this.guideFrom, (b.dataset.tab as GuideTab) ?? 'basics');
        break;
      case 'guide-back':
        this.closeGuide();
        break;
      case 'resume':
        g.resume();
        break;
      case 't-sound':
        g.toggleMute();
        this.showPause();
        break;
      case 't-music':
        d.musicOn = !d.musicOn;
        g.audio.setMusic(d.musicOn);
        g.save.save();
        this.showPause();
        break;
      case 't-shake':
        d.shake = !d.shake;
        g.engine.shakeEnabled = d.shake;
        g.save.save();
        this.showPause();
        break;
      case 'restart':
        this.hideScreen();
        g.engine.resume();
        g.startChapter(g.endless ? 'endless' : g.chapterNum);
        break;
      case 'quit':
        g.quitToMenu();
        this.showMenu();
        break;
      case 'rekindle-ad':
        this.runAd('rewarded', () => {
          g.run.rewardedUsed = true;
          this.hideScreen();
          g.rekindle();
        }, () => this.showRevive());
        break;
      case 'rekindle-gold':
        if (g.rekindleWithGold()) this.hideScreen();
        else this.toast(g.t('notEnough'));
        break;
      case 'end-chapter':
        this.hideScreen();
        g.finishDefeat();
        break;
      case 'double':
        this.runAd('rewarded', () => {
          g.run.rewardedUsed = true;
          g.claimReward(2);
          g.fx.goldFlakes(640, 420, 40, 300);
          this.renderResult();
        }, () => this.renderResult());
        break;
      case 'claim':
        g.claimReward(1);
        this.renderResult();
        break;
      case 'retry':
        this.hideScreen();
        g.startChapter(g.endless ? 'endless' : g.chapterNum);
        break;
      case 'next': {
        const go = () => {
          this.hideScreen();
          g.startChapter(Math.min(CHAPTER_COUNT, g.chapterNum + 1));
        };
        // midgame ad only at a natural break, every 2+ chapters, never right after a rewarded ad
        if (g.chaptersSinceMidgame >= 2 && !g.run.rewardedUsed && g.sdk.adsAvailable) {
          g.chaptersSinceMidgame = 0;
          this.runAd('midgame', go, go);
        } else go();
        break;
      }
      default:
        break;
    }
  }

  /** keyboard shortcuts that belong to the UI layer */
  onKey(code: string): boolean {
    if (this.adBusy) return true;
    const g = this.game;
    if (this.screen === 'guide') {
      if (code === 'Escape' || code === 'KeyP' || code === 'Backspace') this.closeGuide();
      else if (code === 'ArrowRight' || code === 'ArrowLeft') {
        const i = GUIDE_TABS.indexOf(this.guideTab) + (code === 'ArrowRight' ? 1 : -1);
        this.showGuide(this.guideFrom, GUIDE_TABS[(i + GUIDE_TABS.length) % GUIDE_TABS.length]);
      }
      return true;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (g.state === 'playing') {
        g.pause();
        return true;
      }
      if (g.state === 'paused') {
        g.resume();
        return true;
      }
    }
    if ((code === 'Enter' || code === 'Space') && this.screen === 'title') {
      this.onAction('play', this.screenEl);
      return true;
    }
    return false;
  }

  get busy(): boolean {
    return this.adBusy;
  }

  get currentScreen(): Screen {
    return this.screen;
  }
}

function el(tag: string, cls: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}
