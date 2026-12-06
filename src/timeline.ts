import type { Store } from './store';
import { CATEGORIES, CATEGORY_COLOR, type Category } from './types';
import { t } from './i18n';
import { addDays, fmtDate, todayIso } from './util';

const monthKey = (iso: string) => iso.slice(0, 7);

function monthList(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number);
  const [ey, em] = to.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
const lastDay = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};

/** 타임랩스: 최근 TRAIL일 구간을 유지한 채 끝 날짜를 전진시킨다 */
export const TRAIL_DAYS = 365;
const STEP_DAYS = 9;
const FRAME_MS = 60;

export class Player {
  private timer: number | null = null;
  constructor(private store: Store) {}

  toggle(): void {
    if (this.store.state.playing) this.stop();
    else this.start();
  }

  start(): void {
    const { store } = this;
    // 끝까지 가 있으면 처음부터, 아니면 현재 위치에서 이어서
    let end = store.state.range[1] >= store.bounds[1] ? addDays(store.bounds[0], 30) : store.state.range[1];
    store.set({ playing: true, selection: null, range: [addDays(end, -TRAIL_DAYS), end] });
    this.timer = window.setInterval(() => {
      end = addDays(end, STEP_DAYS);
      if (end >= store.bounds[1]) {
        end = store.bounds[1];
        store.set({ range: [addDays(end, -TRAIL_DAYS), end] });
        this.stop();
        return;
      }
      store.set({ range: [addDays(end, -TRAIL_DAYS), end] });
    }, FRAME_MS);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    if (this.store.state.playing) this.store.set({ playing: false });
  }
}

/** 월별 활동 히스토그램. 드래그로 기간 선택, 더블클릭으로 전체 */
export class Timeline {
  private months: string[];
  private svg!: SVGSVGElement;
  private label!: HTMLElement;
  private playBtn!: HTMLButtonElement;
  private drag: { start: number } | null = null;

  constructor(
    private el: HTMLElement,
    private store: Store,
    private player: Player,
  ) {
    this.months = monthList(monthKey(store.bounds[0]), monthKey(store.bounds[1]));
    this.build();
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.play !== undefined) return player.toggle();
      if (b.dataset.days !== undefined) {
        player.stop();
        const days = Number(b.dataset.days);
        const end = todayIso();
        store.set({ range: days ? [addDays(end, -days), end] : [...store.bounds] });
      }
    });
  }

  /** 머리글과 SVG를 만든다 (언어가 바뀌면 다시 호출) */
  build(): void {
    const { el, store } = this;
    el.innerHTML = `
      <div class="tl-head">
        <button class="tl-play" data-play></button>
        <span class="panel-title">${t('tl.title')}</span>
        <span class="tl-range mono"></span>
        <span class="tl-presets">
          <button data-days="90">${t('tl.90')}</button><button data-days="365">${t('tl.1y')}</button>
          <button data-days="1826">${t('tl.5y')}</button><button data-days="0">${t('tl.all')}</button>
        </span>
      </div>
      <svg class="tl-svg" preserveAspectRatio="none"></svg>`;
    this.svg = el.querySelector('svg')!;
    this.label = el.querySelector('.tl-range')!;
    this.playBtn = el.querySelector('.tl-play')!;
    this.svg.addEventListener('pointerdown', (e) => {
      this.player.stop();
      this.drag = { start: this.indexAt(e) };
      this.svg.setPointerCapture(e.pointerId);
      this.applyDrag(e);
    });
    this.svg.addEventListener('pointermove', (e) => this.drag && this.applyDrag(e));
    this.svg.addEventListener('pointerup', () => (this.drag = null));
    this.svg.addEventListener('dblclick', () => store.set({ range: [...store.bounds] }));
    new ResizeObserver(() => this.render()).observe(this.svg);
  }

  private indexAt(e: PointerEvent): number {
    const r = this.svg.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * this.months.length);
    return Math.max(0, Math.min(this.months.length - 1, i));
  }

  private applyDrag(e: PointerEvent): void {
    const i = this.indexAt(e);
    const a = Math.min(i, this.drag!.start);
    const b = Math.max(i, this.drag!.start);
    const end = lastDay(this.months[b]);
    this.store.set({ range: [`${this.months[a]}-01`, end > this.store.bounds[1] ? this.store.bounds[1] : end] });
  }

  render(): void {
    const { store, months } = this;
    const { range, categories, person, query, playing } = store.state;
    // 기간 필터만 제외하고 나머지 필터를 적용해 전체 구간의 분포를 보여준다
    const q = query.trim();
    const counts = new Map<string, Record<Category, number>>();
    for (const e of store.events) {
      if (!categories.has(e.c)) continue;
      if (person !== null && !e.p.includes(person)) continue;
      if (q && !e.t.includes(q) && !(e.d?.includes(q) ?? false)) continue;
      const k = monthKey(e.date);
      let c = counts.get(k);
      if (!c) counts.set(k, (c = { military: 0, diplomacy: 0, politics: 0, economy: 0, society: 0, other: 0 }));
      c[e.c]++;
    }
    const W = this.svg.clientWidth || 800;
    const H = this.svg.clientHeight || 70;
    const axisH = 14;
    const plotH = H - axisH;
    const bw = W / months.length;
    let max = 1;
    for (const c of counts.values()) max = Math.max(max, CATEGORIES.reduce((s, k) => s + c[k], 0));

    const clampIdx = (i: number, fallback: number) => (i < 0 ? fallback : i);
    const a = clampIdx(months.indexOf(monthKey(range[0])), 0);
    const b = clampIdx(months.indexOf(monthKey(range[1])), months.length - 1);
    const selX = a * bw;
    const selW = (Math.max(a, b) - a + 1) * bw;

    let bars = '';
    let axis = '';
    months.forEach((m, i) => {
      const c = counts.get(m);
      const inSel = i >= a && i <= b;
      if (c) {
        let y = plotH;
        for (const k of CATEGORIES) {
          if (!c[k]) continue;
          const h = (c[k] / max) * (plotH - 4);
          y -= h;
          bars += `<rect x="${(i * bw + 0.5).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${CATEGORY_COLOR[k]}" opacity="${inSel ? 0.9 : 0.25}"/>`;
        }
      }
      const labelYear = W >= 520 || Number(m.slice(0, 4)) % 2 === 0; // 좁으면 격년만 표기
      if (m.endsWith('-01')) {
        axis += `<line x1="${i * bw}" y1="0" x2="${i * bw}" y2="${plotH}" class="tl-grid"/>${labelYear ? `<text x="${i * bw + 3}" y="${H - 3}" class="tl-tick">${m.slice(0, 4)}</text>` : ''}`;
      }
    });
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.svg.innerHTML = `${axis}<rect x="${selX}" y="0" width="${selW}" height="${plotH}" class="tl-sel"/>${bars}<line x1="0" y1="${plotH}" x2="${W}" y2="${plotH}" class="tl-base"/>`;
    this.label.textContent = `${fmtDate(range[0])} – ${fmtDate(range[1])}`;
    this.playBtn.textContent = playing ? '❚❚' : '▶';
    this.playBtn.title = playing ? t('tl.pause') : t('tl.play');
    this.playBtn.setAttribute('aria-label', this.playBtn.title);
    this.playBtn.classList.toggle('on', playing);
  }
}
