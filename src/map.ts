import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { Feature, FeatureCollection } from 'geojson';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Store } from './store';
import { CATEGORY_COLOR, type Category, type Ev } from './types';

const STYLE_URL = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const NARROW = window.matchMedia('(max-width: 820px)').matches;
const HOME = { center: [127.0, 39.75] as [number, number], zoom: NARROW ? 5.2 : 6.1 };
const ACCENT = '#35d0ba';

maplibregl.setWorkerUrl(workerUrl);

type FC = FeatureCollection;

/** 두 지점을 잇는 완만한 곡선(2차 베지어). 진행 방향의 오른쪽으로 휘므로 왕복 구간이 겹치지 않는다 */
function arc(a: [number, number], b: [number, number], steps = 24): [number, number][] {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180); // 경도 축소 보정
  const dx = (b[0] - a[0]) * k;
  const dy = b[1] - a[1];
  const bend = 0.18;
  const cx = (a[0] + b[0]) / 2 + (dy * bend) / k;
  const cy = (a[1] + b[1]) / 2 - dx * bend;
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]);
  }
  return out;
}
const emptyFc = (): FC => ({ type: 'FeatureCollection', features: [] });

export class MapView {
  private map: MlMap;
  private ready = false;
  private lastSelKey: string | null = null;

  constructor(
    el: HTMLElement,
    private store: Store,
  ) {
    this.map = new maplibregl.Map({
      container: el,
      style: STYLE_URL,
      center: HOME.center,
      zoom: HOME.zoom,
      attributionControl: { compact: true },
      dragRotate: false,
    });
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    this.map.on('load', () => {
      // 좁은 화면에서는 펼쳐진 출처 표기가 지도를 가리므로 접어 둔다 (ⓘ 버튼으로 펼침)
      if (NARROW) el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      this.setup();
    });
  }

  private setup(): void {
    const m = this.map;
    m.addSource('locs', { type: 'geojson', data: emptyFc() });
    m.addSource('route', { type: 'geojson', data: emptyFc(), lineMetrics: true });
    m.addSource('route-nodes', { type: 'geojson', data: emptyFc() });
    m.addSource('head', { type: 'geojson', data: emptyFc() });

    m.addLayer({
      id: 'heat',
      type: 'heatmap',
      source: 'locs',
      paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'n'], 1, 0.2, 40, 1],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 18, 9, 46],
        'heatmap-opacity': 0.55,
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.3, '#12506b', 0.6, '#35d0ba', 1, '#f2e9a0'],
      },
    });
    // 이동 경로: 구간별로 묶은 곡선. 굵기=이동 횟수, 밝기=최근성, 그라데이션은 출발(어두움)→도착(밝음)
    const routeWidth: ExpressionSpecification = ['interpolate', ['linear'], ['get', 'n'], 1, 1, 4, 2, 12, 4];
    const routeOpacity: ExpressionSpecification = ['interpolate', ['linear'], ['get', 'r'], 0, 0.18, 1, 0.95];
    m.addLayer({
      id: 'route-glow',
      type: 'line',
      source: 'route',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#f2a93b',
        'line-width': ['*', routeWidth, 4],
        'line-blur': 6,
        'line-opacity': ['*', routeOpacity, 0.22],
      },
    });
    m.addLayer({
      id: 'route',
      type: 'line',
      source: 'route',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-width': routeWidth,
        'line-opacity': routeOpacity,
        'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(242,169,59,0.08)', 0.6, '#f2a93b', 1, '#fff1c9'],
      },
    });
    m.addLayer({
      id: 'route-nodes',
      type: 'circle',
      source: 'route-nodes',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'n']], 1, 2, 8, 5],
        'circle-color': '#fff1c9',
        'circle-opacity': 0.9,
        'circle-stroke-color': '#f2a93b',
        'circle-stroke-width': 1,
      },
    });
    const radius: ExpressionSpecification = ['interpolate', ['linear'], ['sqrt', ['get', 'n']], 1, 4, 12, 24];
    m.addLayer({
      id: 'pts-area',
      type: 'circle',
      source: 'locs',
      filter: ['==', ['get', 'kind'], 'area'],
      paint: {
        'circle-radius': radius,
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.08,
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': 1.2,
        'circle-stroke-opacity': 0.8,
      },
    });
    m.addLayer({
      id: 'pts-site',
      type: 'circle',
      source: 'locs',
      filter: ['!=', ['get', 'kind'], 'area'],
      paint: {
        'circle-radius': radius,
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.5,
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': 1,
      },
    });
    m.addLayer({
      id: 'pts-sel',
      type: 'circle',
      source: 'locs',
      filter: ['==', ['get', 'key'], ''],
      paint: {
        'circle-radius': ['+', radius, 5],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
      },
    });
    // 선택 구간에서 가장 최근에 식별된 위치
    m.addLayer({
      id: 'head-halo',
      type: 'circle',
      source: 'head',
      paint: { 'circle-radius': 16, 'circle-color': '#fff1c9', 'circle-opacity': 0.14, 'circle-blur': 0.6 },
    });
    m.addLayer({
      id: 'head',
      type: 'circle',
      source: 'head',
      paint: {
        'circle-radius': 5,
        'circle-color': '#ffffff',
        'circle-stroke-color': '#f2a93b',
        'circle-stroke-width': 2,
      },
    });
    m.addLayer({
      id: 'labels',
      type: 'symbol',
      source: 'locs',
      minzoom: 5,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-offset': [0, 1.2],
        'text-anchor': 'top',
        'symbol-sort-key': ['-', ['get', 'n']],
      },
      paint: { 'text-color': '#c8d3dc', 'text-halo-color': '#0a0d10', 'text-halo-width': 1.4 },
    });

    for (const id of ['pts-site', 'pts-area']) {
      m.on('click', id, (e) => {
        const key = e.features?.[0]?.properties?.key as string | undefined;
        if (key) this.store.set({ selection: { type: 'location', key } });
      });
      m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
    }
    this.ready = true;
    this.render();
  }

  render(): void {
    if (!this.ready) return;
    const { store, map } = this;
    const { layers, selection } = store.state;
    const events = store.mapped();

    // 위치별 집계: 건수와 최다 분류
    const agg = new Map<string, { n: number; cats: Map<Category, number> }>();
    for (const e of events) {
      let a = agg.get(e.loc!);
      if (!a) agg.set(e.loc!, (a = { n: 0, cats: new Map() }));
      a.n++;
      a.cats.set(e.c, (a.cats.get(e.c) ?? 0) + 1);
    }
    const features: Feature[] = [];
    for (const [key, a] of agg) {
      const loc = store.loc(key);
      if (!loc) continue;
      const top = [...a.cats.entries()].sort((x, y) => y[1] - x[1])[0][0];
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [loc.lng, loc.lat] },
        properties: { key, name: loc.name, n: a.n, kind: loc.kind, color: CATEGORY_COLOR[top] ?? ACCENT },
      });
    }
    (map.getSource('locs') as GeoJSONSource).setData({ type: 'FeatureCollection', features });

    this.renderRoute(layers.route ? events : []);
    const headLoc = layers.route && events.length ? store.loc(events[events.length - 1].loc) : null;
    (map.getSource('head') as GeoJSONSource).setData(
      headLoc ? { type: 'Feature', geometry: { type: 'Point', coordinates: [headLoc.lng, headLoc.lat] }, properties: {} } : emptyFc(),
    );

    const vis = (on: boolean) => (on ? 'visible' : 'none');
    map.setLayoutProperty('heat', 'visibility', vis(layers.heat));
    for (const id of ['route', 'route-glow', 'route-nodes', 'head', 'head-halo']) map.setLayoutProperty(id, 'visibility', vis(layers.route));
    for (const id of ['pts-site', 'pts-area', 'labels']) map.setLayoutProperty(id, 'visibility', vis(layers.points));

    // 선택 강조 + 이동
    let selKey: string | null = null;
    if (selection?.type === 'location') selKey = selection.key;
    else if (selection?.type === 'event') selKey = store.byId.get(selection.id)?.loc ?? null;
    map.setFilter('pts-sel', ['==', ['get', 'key'], selKey ?? '']);
    if (selKey && selKey !== this.lastSelKey) {
      const loc = store.loc(selKey);
      if (loc && !map.getBounds().contains([loc.lng, loc.lat])) {
        map.flyTo({ center: [loc.lng, loc.lat], zoom: Math.max(map.getZoom(), loc.kind === 'foreign' ? 4 : 8), duration: 900 });
      }
    }
    this.lastSelKey = selKey;
  }

  /** 연속된 활동의 위치 변화를 구간(출발→도착)별로 묶어 곡선으로 그린다 */
  private renderRoute(events: Ev[]): void {
    const { store, map } = this;
    const segs = new Map<string, { a: string; b: string; n: number; last: number }>();
    const nodes = new Map<string, number>();
    let prev: Ev | null = null;
    for (const e of events) {
      if (prev && prev.loc !== e.loc) {
        const id = `${prev.loc}>${e.loc}`;
        const s = segs.get(id);
        if (s) {
          s.n++;
          s.last = e.ts;
        } else segs.set(id, { a: prev.loc!, b: e.loc!, n: 1, last: e.ts });
        nodes.set(prev.loc!, (nodes.get(prev.loc!) ?? 0) + 1);
        nodes.set(e.loc!, (nodes.get(e.loc!) ?? 0) + 1);
      }
      prev = e;
    }
    const t0 = events[0]?.ts ?? 0;
    const span = Math.max(1, (events[events.length - 1]?.ts ?? 1) - t0);
    const lines: Feature[] = [];
    for (const s of segs.values()) {
      const A = store.loc(s.a);
      const B = store.loc(s.b);
      if (!A || !B) continue;
      lines.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: arc([A.lng, A.lat], [B.lng, B.lat]) },
        properties: { n: s.n, r: (s.last - t0) / span },
      });
    }
    // 오래된 구간을 먼저 그려 최근 구간이 위에 오게 한다
    lines.sort((x, y) => (x.properties!.r as number) - (y.properties!.r as number));
    (map.getSource('route') as GeoJSONSource).setData({ type: 'FeatureCollection', features: lines });
    (map.getSource('route-nodes') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: [...nodes].flatMap(([key, n]): Feature[] => {
        const loc = store.loc(key);
        return loc ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [loc.lng, loc.lat] }, properties: { n } }] : [];
      }),
    });
  }

  /** 카메라를 즉시 옮긴다 (영상 촬영용) */
  jumpTo(center: [number, number], zoom: number): void {
    this.map.jumpTo({ center, zoom });
  }

  /** 지도 좌표 → 지도 영역 안의 픽셀 위치 */
  project(lng: number, lat: number): { x: number; y: number } {
    const p = this.map.project([lng, lat]);
    return { x: p.x, y: p.y };
  }

  /** 타일 로딩과 렌더링이 모두 끝나면 resolve */
  idle(timeoutMs = 4000): Promise<void> {
    return new Promise((resolve) => {
      if (!this.ready) return void this.map.once('idle', () => resolve());
      const timer = window.setTimeout(resolve, timeoutMs);
      this.map.once('idle', () => {
        window.clearTimeout(timer);
        resolve();
      });
      this.map.triggerRepaint();
    });
  }

  resetView(): void {
    this.map.flyTo({ ...HOME, duration: 700 });
  }
}
