import './style.css';
import { MapView } from './map';
import { Store } from './store';
import { Player, Timeline } from './timeline';
import type { Snapshot } from './types';
import { lang, t } from './i18n';
import {
  bindGlobalClicks,
  bindSidebar,
  renderGaps,
  renderHud,
  renderInspector,
  renderPersons,
  renderRecent,
  renderSidebar,
  renderStatus,
} from './panels';

const $ = (id: string) => document.getElementById(id)!;

async function boot(): Promise<void> {
  document.documentElement.lang = lang();
  const res = await fetch(`${import.meta.env.BASE_URL}data/snapshot.json`);
  if (!res.ok) throw new Error(t('fatal.snapshot', { s: res.status }));
  const store = new Store((await res.json()) as Snapshot);

  const app = $('app');
  const map = new MapView($('map-canvas'), store);
  const player = new Player(store);
  const timeline = new Timeline($('timeline'), store, player);
  bindSidebar($('sidebar'), store);

  // 전체 이력 기준이거나 언어에만 의존하는 부분: 처음과 언어 전환 때만 그린다
  const renderStatic = () => {
    renderStatus($('statusbar'), store);
    renderGaps($('panel-gaps'), store);
    for (const b of $('tabs').querySelectorAll<HTMLButtonElement>('button')) {
      b.textContent = t(`tab.${b.dataset.tab as 'recent' | 'persons' | 'gaps' | 'filter'}`);
    }
  };
  bindGlobalClicks(app, store, () => {
    renderStatic();
    timeline.build();
    store.refresh();
  });

  // 모바일 하단 탭: 한 번에 패널 하나만 보여준다
  $('tabs').addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-tab]');
    if (!btn) return;
    app.dataset.tab = btn.dataset.tab;
    for (const b of $('tabs').querySelectorAll('button')) b.classList.toggle('on', b === btn);
  });

  const render = () => {
    app.classList.toggle('has-sel', store.state.selection !== null);
    app.classList.toggle('playing', store.state.playing);
    renderSidebar($('sidebar'), store);
    renderInspector($('inspector'), store);
    renderRecent($('panel-recent'), store);
    renderPersons($('panel-persons'), store);
    renderHud($('hud'), store);
    timeline.render();
    map.render();
  };
  store.subscribe(render);
  renderStatic();
  render();

  // 홍보 영상 촬영 등 외부 스크립트가 화면을 프레임 단위로 제어할 수 있게 노출
  (window as unknown as { __kju: unknown }).__kju = { store, map, player };
}

boot().catch((err: unknown) => {
  $('app').innerHTML = `<div class="fatal">${err instanceof Error ? err.message : String(err)}</div>`;
});
