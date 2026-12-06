import { CATEGORIES, METHODS, type Category, type Ev, type Loc, type LocMethod, type Snapshot } from './types';
import { lang } from './i18n';

export type Selection = { type: 'event'; id: string } | { type: 'location'; key: string } | null;
type LayerKey = 'points' | 'route' | 'heat';

export interface State {
  range: [string, string]; // YYYY-MM-DD 양끝 포함
  categories: Set<Category>;
  methods: Set<LocMethod>;
  person: number | null;
  query: string;
  layers: Record<LayerKey, boolean>;
  selection: Selection;
  playing: boolean; // 타임랩스 재생 중
}

type Listener = () => void;
const DEFAULT_LAYERS: Record<LayerKey, boolean> = { points: true, route: true, heat: false };
const LAYER_CODE: Record<LayerKey, string> = { points: 'p', route: 'r', heat: 'h' };

export class Store {
  readonly snapshot: Snapshot;
  readonly events: Ev[]; // 기준일 오름차순
  readonly byId = new Map<string, Ev>();
  readonly bounds: [string, string];
  state: State;
  private listeners = new Set<Listener>();
  private cache: Ev[] | null = null;

  constructor(snapshot: Snapshot) {
    this.snapshot = snapshot;
    this.events = snapshot.events
      .map((e) => {
        const date = e.ed ?? e.rd;
        return { ...e, date, ts: Date.parse(date) };
      })
      .sort((a, b) => a.ts - b.ts);
    for (const e of this.events) this.byId.set(e.id, e);
    const today = new Date().toISOString().slice(0, 10);
    this.bounds = [this.events[0]?.date ?? today, today];
    this.state = {
      range: [...this.bounds],
      categories: new Set(CATEGORIES),
      methods: new Set(METHODS),
      person: null,
      query: '',
      layers: { ...DEFAULT_LAYERS },
      selection: null,
      playing: false,
    };
    this.readHash();
  }

  subscribe(fn: Listener): void {
    this.listeners.add(fn);
  }

  set(patch: Partial<State>): void {
    this.state = { ...this.state, ...patch };
    this.cache = null;
    for (const fn of this.listeners) fn();
    if (!this.state.playing) this.writeHash();
  }

  /** 화면 전체를 다시 그리게 한다 (언어 전환 등 상태 밖의 변화) */
  refresh(): void {
    this.set({});
  }

  loc(key: string | null): Loc | null {
    return key ? (this.snapshot.locations[key] ?? null) : null;
  }

  /** 현재 필터를 통과한 이벤트 (기준일 오름차순) */
  filtered(): Ev[] {
    if (this.cache) return this.cache;
    const { range, categories, person, query } = this.state;
    const q = query.trim();
    this.cache = this.events.filter(
      (e) =>
        e.date >= range[0] &&
        e.date <= range[1] &&
        categories.has(e.c) &&
        (person === null || e.p.includes(person)) &&
        (q === '' || e.t.includes(q) || (e.d?.includes(q) ?? false) || (this.loc(e.loc)?.name.includes(q) ?? false)),
    );
    return this.cache;
  }

  /** 지도에 올릴 이벤트: 필터 통과 + 좌표 있음 + 위치 판정 방식 허용 */
  mapped(): Ev[] {
    return this.filtered().filter((e) => e.loc && e.lm && this.state.methods.has(e.lm));
  }

  // ── 주소(#해시)와 상태 동기화: 특정 장면을 링크로 공유할 수 있게 한다 ──
  /** 기본값과 다른 항목만 담은 해시 문자열 */
  hash(): string {
    const s = this.state;
    const p = new URLSearchParams();
    if (s.range[0] !== this.bounds[0] || s.range[1] !== this.bounds[1]) p.set('r', `${s.range[0]}~${s.range[1]}`);
    if (s.categories.size !== CATEGORIES.length) p.set('c', [...s.categories].join('.'));
    if (s.methods.size !== METHODS.length) p.set('m', [...s.methods].join('.'));
    if (s.person !== null) p.set('p', this.snapshot.persons[s.person]);
    if (s.query.trim()) p.set('q', s.query.trim());
    const layers = (Object.keys(LAYER_CODE) as LayerKey[]).filter((k) => s.layers[k]);
    if (layers.length !== 2 || !s.layers.points || !s.layers.route) p.set('l', layers.map((k) => LAYER_CODE[k]).join(''));
    if (s.selection?.type === 'event') p.set('e', s.selection.id);
    if (s.selection?.type === 'location') p.set('at', s.selection.key);
    if (new URLSearchParams(location.hash.slice(1)).has('lang')) p.set('lang', lang());
    return p.toString();
  }

  private writeHash(): void {
    const h = this.hash();
    const next = h ? `#${h}` : location.pathname + location.search;
    if ((location.hash || '') !== (h ? `#${h}` : '')) history.replaceState(null, '', next);
  }

  private readHash(): void {
    const p = new URLSearchParams(location.hash.slice(1));
    const s = this.state;
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const r = p.get('r')?.split('~');
    if (r?.length === 2 && iso.test(r[0]) && iso.test(r[1]) && r[0] <= r[1]) s.range = [r[0], r[1]];
    const pick = <T extends string>(raw: string | null, all: readonly T[]): Set<T> | null =>
      raw === null ? null : new Set(raw.split('.').filter((x): x is T => (all as readonly string[]).includes(x)));
    s.categories = pick(p.get('c'), CATEGORIES) ?? s.categories;
    s.methods = pick(p.get('m'), METHODS) ?? s.methods;
    const person = p.get('p');
    if (person) {
      const i = this.snapshot.persons.indexOf(person);
      if (i >= 0) s.person = i;
    }
    s.query = p.get('q') ?? '';
    const l = p.get('l');
    if (l !== null) s.layers = { points: l.includes('p'), route: l.includes('r'), heat: l.includes('h') };
    const e = p.get('e');
    const at = p.get('at');
    if (e && this.byId.has(e)) s.selection = { type: 'event', id: e };
    else if (at && this.snapshot.locations[at]) s.selection = { type: 'location', key: at };
  }
}
