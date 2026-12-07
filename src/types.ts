export type Category = 'military' | 'diplomacy' | 'politics' | 'economy' | 'society' | 'other';
export type LocKind = 'site' | 'area' | 'foreign';
export type LocMethod = 'community' | 'place' | 'title' | 'inferred';

export interface RawEvent {
  id: string;
  rd: string; // 보도일
  ed: string | null; // 실제 활동일
  t: string;
  d: string | null;
  pl: string | null;
  loc: string | null;
  lm: LocMethod | null;
  c: Category;
  p: number[];
  n?: string; // 기여자 메모
  ns?: string[]; // 메모의 근거 링크
}

export interface Loc {
  name: string;
  lat: number;
  lng: number;
  kind: LocKind;
  source: 'portal' | 'manual' | 'osm';
}

export interface Snapshot {
  meta: {
    generatedAt: string;
    fetchedAt: string | null;
    sources: { name: string; url: string; role: string }[];
  };
  persons: string[];
  locations: Record<string, Loc>;
  events: RawEvent[];
}

/** 화면에서 쓰는 이벤트: 기준일(date)을 미리 계산해 둔다 */
export interface Ev extends RawEvent {
  date: string; // 활동일이 있으면 활동일, 없으면 보도일
  ts: number;
}

export const CATEGORY_COLOR: Record<Category, string> = {
  military: '#ff5d5d',
  diplomacy: '#b693ff',
  politics: '#f2a93b',
  economy: '#35d0ba',
  society: '#5aa8ff',
  other: '#7d8a96',
};
export const CATEGORIES = Object.keys(CATEGORY_COLOR) as Category[];
export const METHODS: LocMethod[] = ['community', 'place', 'title', 'inferred'];
