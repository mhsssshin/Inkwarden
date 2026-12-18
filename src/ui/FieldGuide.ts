import type { Game } from '../game/Game';
import type { LocaleKey } from '../game/data/locales';
import { portraitUrl, sprCanvas, type PortraitKey } from './Art';

export type GuideTab = 'basics' | 'inks' | 'shades' | 'bosses';
export const GUIDE_TABS: GuideTab[] = ['basics', 'inks', 'shades', 'bosses'];

/** chapter where each shade first appears (chapters.ts: NEWEST + the tutorial roster) */
const SHADES: { key: PortraitKey; ch: number }[] = [
  { key: 'wisp', ch: 1 },
  { key: 'spitter', ch: 1 },
  { key: 'lancer', ch: 2 },
  { key: 'weaver', ch: 3 },
  { key: 'nullifier', ch: 4 },
  { key: 'mirror', ch: 6 },
];
const BOSSES: { key: PortraitKey; ch: number }[] = [
  { key: 'serpent', ch: 5 },
  { key: 'moth', ch: 10 },
  { key: 'eraser', ch: 15 },
];

let lanternUrl = '';
const lantern = () => (lanternUrl ||= sprCanvas('lantern').toDataURL('image/png'));

// ---------------------------------------------------------------- diagrams (ink on paper, 220×92)
const INK = '#1c1917';
const RED = '#b91c1c';
const GOLD = '#b45309';
const brush = (d: string, w = 7) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="6" fill="${RED}" stroke="#fff4dc" stroke-width="1.5"/>`;
const path = (d: string, c = RED) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.4" stroke-dasharray="5 5" stroke-linecap="round"/>`;
const arrow = (x: number, y: number, a: number, c = RED) =>
  `<path d="M0 0 L-10 -6 L-10 6 Z" fill="${c}" transform="translate(${x} ${y}) rotate(${a})"/>`;
const shade = (x: number, y: number, s = 34) => `<image href="${portraitUrl('wisp', 56)}" x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}"/>`;
const svg = (body: string) => `<svg viewBox="0 0 220 92" aria-hidden="true">${body}</svg>`;

const DIAGRAM: Record<string, () => string> = {
  goal: () =>
    svg(
      `${shade(28, 30)}${shade(196, 66)}${path('M44 34 L92 44')}${arrow(96, 45, 12)}${path('M180 62 L130 52')}${arrow(126, 51, 192)}` +
        `<image href="${lantern()}" x="94" y="8" width="44" height="72"/>`,
    ),
  block: () =>
    svg(
      `${brush('M120 10 C126 34 116 58 124 84', 9)}${shade(152, 46, 38)}${path('M30 30 L104 40')}${arrow(108, 40, 8)}` +
        `<g stroke="${RED}" stroke-width="3" stroke-linecap="round"><path d="M100 30 l8 -6M100 50 l8 6"/></g>${shot(24, 29)}`,
    ),
  reflect: () =>
    svg(
      `${brush('M96 8 C102 32 92 60 100 86', 9)}${path('M24 70 L88 46')}${arrow(90, 45, -20)}${path('M90 44 L168 24', GOLD)}${arrow(172, 23, -14, GOLD)}` +
        `${shot(20, 72)}${shade(192, 22, 38)}<text x="150" y="66" font-family="Cinzel,serif" font-weight="900" font-size="22" fill="${GOLD}">×2.5</text>`,
    ),
  seal: () =>
    svg(
      `${shade(92, 36)}${shade(124, 30)}${shade(110, 58)}${brush('M110 6 C160 6 172 44 160 66 C146 90 80 92 62 66 C48 44 62 8 106 8', 6)}` +
        `<g fill="#d9a441">${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${110 + Math.cos(i) * 70}" cy="${46 + Math.sin(i * 1.7) * 40}" r="2.6"/>`).join('')}</g>`,
    ),
  ink: () =>
    svg(
      `${brush('M20 66 C50 50 70 76 104 58', 7)}<g fill="${INK}" opacity="0.35"><circle cx="130" cy="62" r="4"/><circle cx="146" cy="56" r="3"/></g>` +
        `<rect x="160" y="22" width="40" height="52" rx="10" fill="#fff4dc" stroke="${INK}" stroke-width="3"/><rect x="164" y="44" width="32" height="26" rx="6" fill="${INK}"/>` +
        `<text x="112" y="34" font-family="Cinzel,serif" font-weight="900" font-size="20" fill="${GOLD}">+30%</text>`,
    ),
};

/** the inner HTML of one guide tab */
export function guideTab(g: Game, tab: GuideTab): string {
  const t = (k: string, v?: Record<string, string | number>) => g.t(k as LocaleKey, v);
  if (tab === 'basics') {
    const cards = ['goal', 'block', 'reflect', 'seal', 'ink'].map(
      (k) => `<article class="g-card g-basic g-${k}">
        <div class="g-art">${DIAGRAM[k]()}</div>
        <h4>${t(`g_${k}_t`)}</h4>
        <p>${t(`g_${k}`)}</p>
      </article>`,
    );
    return `<div class="g-grid g-grid-basics">${cards.join('')}</div>`;
  }
  if (tab === 'inks') {
    const inks: { id: 'obsidian' | 'ember' | 'aether'; ch: number }[] = [
      { id: 'obsidian', ch: 1 },
      { id: 'ember', ch: 3 },
      { id: 'aether', ch: 6 },
    ];
    const cleared = g.save.data.cleared;
    return `<div class="g-grid g-grid-3">${inks
      .map(
        (k, i) => `<article class="g-card g-ink ${k.ch > cleared + 1 ? 'is-locked' : ''}">
          <div class="g-well" style="background-image:var(--well${i})"></div>
          <h4>${t(`ink_${k.id}`)}</h4>
          <div class="g-key">${i + 1}</div>
          <p>${t(`g_${k.id}`)}</p>
        </article>`,
      )
      .join('')}</div>`;
  }
  const list = tab === 'shades' ? SHADES : BOSSES;
  const seen = g.save.data.seen;
  return `<div class="g-grid ${tab === 'shades' ? 'g-grid-3' : 'g-grid-3 g-grid-boss'}">${list
    .map(({ key, ch }) => {
      const met = seen.includes(key);
      const name = t(tab === 'shades' ? `shade_${key}` : `boss_${key}`);
      return `<article class="g-card g-foe ${met ? '' : 'is-unmet'}">
        <img class="g-portrait" src="${portraitUrl(key)}" alt="">
        <div class="g-foe-text">
          <h4>${name}</h4>
          <span class="g-meta">${met ? t('guideMeet', { n: ch }) : `${t('guideUnknown')} · ${t('guideMeet', { n: ch })}`}</span>
          <p>${t(`g_${key}`)}</p>
        </div>
      </article>`;
    })
    .join('')}</div>`;
}
