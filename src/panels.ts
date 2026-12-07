import type { Store } from './store';
import { CATEGORIES, CATEGORY_COLOR, METHODS, type Category, type Ev, type Loc, type LocMethod } from './types';
import { lang, setLang, t } from './i18n';
import { addDays, daysBetween, esc, fmtDate, quantile, todayIso } from './util';

const dot = (c: Category) => `<i class="dot" style="background:${CATEGORY_COLOR[c]}"></i>`;
const num = (n: number) => n.toLocaleString();
const srcLabel = (loc: Loc) => t(`src.${loc.source}`);

function eventRow(store: Store, e: Ev, selected: boolean): string {
  const loc = store.loc(e.loc);
  return `<li class="row${selected ? ' sel' : ''}" data-event="${e.id}">
    <span class="mono dim">${fmtDate(e.date)}</span>${dot(e.c)}
    <span class="row-title">${esc(e.t)}</span>
    ${loc ? `<span class="tag${e.lm === 'inferred' ? ' tag-warn' : ''}">${esc(loc.name)}</span>` : ''}
  </li>`;
}

// ── 상태바 ──────────────────────────────────────────────
export function renderStatus(el: HTMLElement, store: Store): void {
  const last = store.events[store.events.length - 1];
  const today = todayIso();
  const gap = last ? daysBetween(last.date, today) : 0;
  const lastLoc = last ? store.loc(last.loc) : null;
  const since = addDays(today, -30);
  const recent = store.events.filter((e) => e.date >= since);
  const top = new Map<string, number>();
  for (const e of recent) if (e.loc) top.set(e.loc, (top.get(e.loc) ?? 0) + 1);
  const top3 = [...top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const located = store.events.filter((e) => e.loc).length;
  const fetched = store.snapshot.meta.fetchedAt;
  const ageH = fetched ? Math.round((Date.now() - Date.parse(fetched)) / 3_600_000) : null;
  const stale = ageH !== null && ageH > 48;

  el.innerHTML = `
    <div class="brand">OPEN<span>KJU</span></div>
    <div class="stat stat-main" data-event="${last?.id ?? ''}" title="${t('status.lastOpen')}">
      <label>${t('status.last')}</label>
      <b class="mono ${gap >= 14 ? 'warn' : 'ok'}">D+${gap}</b>
      <span class="mono dim">${last ? fmtDate(last.date) : '-'}</span>
      <span class="stat-text">${last ? esc(last.t) : ''}</span>
      ${lastLoc ? `<span class="tag">${esc(lastLoc.name)}</span>` : `<span class="tag tag-mute">${t('status.noLoc')}</span>`}
    </div>
    <div class="stat">
      <label>${t('status.recent30')}</label>
      ${top3.length ? top3.map(([k, n]) => `<span class="tag" data-location="${esc(k)}">${esc(store.loc(k)!.name)} <b class="mono">${n}</b></span>`).join('') : `<span class="dim">${t('status.none')}</span>`}
      <span class="mono dim">${t('status.acts', { n: recent.length })}</span>
    </div>
    <div class="stat stat-right">
      <label>${t('status.data')}</label>
      <span class="mono">${t('status.count', { n: num(store.events.length) })}</span>
      <span class="mono dim">${t('status.coord', { p: ((located / store.events.length) * 100).toFixed(0) })}</span>
      <span class="mono ${stale ? 'warn' : 'dim'}" title="${t('status.fetchedTitle')}">${fetched ? t('status.fetched', { h: ageH! }) : t('status.noFetch')}</span>
    </div>
    <div class="stat stat-tools">
      <button class="tool" data-share title="${t('share.copy')}">${t('share.copy')}</button>
      <button class="tool mono" data-lang title="Language">${lang() === 'ko' ? 'EN' : '한국어'}</button>
    </div>`;
}

// ── 좌측: 레이어·필터 ───────────────────────────────────
export function renderSidebar(el: HTMLElement, store: Store): void {
  const s = store.state;
  const filtered = store.filtered();
  const byCat = new Map<Category, number>();
  // 분류 건수는 분류 필터를 제외한 나머지 조건 기준
  for (const e of store.events) {
    if (e.date < s.range[0] || e.date > s.range[1]) continue;
    if (s.person !== null && !e.p.includes(s.person)) continue;
    byCat.set(e.c, (byCat.get(e.c) ?? 0) + 1);
  }
  const byMethod = new Map<LocMethod | 'none', number>();
  for (const e of filtered) byMethod.set(e.lm ?? 'none', (byMethod.get(e.lm ?? 'none') ?? 0) + 1);

  const focus = document.activeElement?.id === 'q';
  const note = t('side.langNote');
  el.innerHTML = `
    <div class="side-block">
      <div class="panel-title">${t('side.search')}</div>
      <input id="q" type="search" placeholder="${t('side.placeholder')}" value="${esc(s.query)}" />
      ${s.person !== null ? `<div class="chip" data-clear-person>${esc(t('side.person', { name: store.snapshot.persons[s.person] }))} ✕</div>` : ''}
      <div class="count mono">${t('side.count', { n: num(filtered.length) })} <span class="dim">/ ${t('side.onMap', { n: num(store.mapped().length) })}</span></div>
    </div>
    <div class="side-block">
      <div class="panel-title">${t('side.layers')}</div>
      ${(['points', 'route', 'heat'] as const)
        .map((k) => `<label class="check"><input type="checkbox" data-layer="${k}" ${s.layers[k] ? 'checked' : ''}/> ${t(`layer.${k}`)}</label>`)
        .join('')}
    </div>
    <div class="side-block">
      <div class="panel-title">${t('side.category')} <span class="dim">${t('side.categoryNote')}</span></div>
      ${CATEGORIES.map(
        (c) => `<label class="check"><input type="checkbox" data-cat="${c}" ${s.categories.has(c) ? 'checked' : ''}/>
          ${dot(c)} ${t(`cat.${c}`)} <span class="mono dim num">${byCat.get(c) ?? 0}</span></label>`,
      ).join('')}
    </div>
    <div class="side-block">
      <div class="panel-title">${t('side.basis')}</div>
      ${METHODS.map(
        (m) => `<label class="check"><input type="checkbox" data-method="${m}" ${s.methods.has(m) ? 'checked' : ''}/>
          ${t(`method.${m}`)} <span class="mono dim num">${byMethod.get(m) ?? 0}</span></label>`,
      ).join('')}
      <div class="check dim">${t('side.unlocated')} <span class="mono num">${byMethod.get('none') ?? 0}</span></div>
    </div>
    <div class="side-block legend">
      <div class="panel-title">${t('legend.title')}</div>
      <div><i class="lg lg-site"></i> ${t('legend.site')}</div>
      <div><i class="lg lg-area"></i> ${t('legend.area')}</div>
      <div class="dim">${t('legend.note')}</div>
    </div>
    <div class="side-block sources">
      <div class="panel-title">${t('side.sources')}</div>
      ${store.snapshot.meta.sources.map((src) => `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.name)}</a><div class="dim">${esc(src.role)}</div>`).join('')}
      ${note ? `<div class="dim note">${note}</div>` : ''}
    </div>`;
  if (focus) {
    const q = el.querySelector<HTMLInputElement>('#q')!;
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
  }
}

export function bindSidebar(el: HTMLElement, store: Store): void {
  el.addEventListener('input', (ev) => {
    const target = ev.target as HTMLInputElement;
    if (target.id === 'q') store.set({ query: target.value });
  });
  el.addEventListener('change', (ev) => {
    const target = ev.target as HTMLInputElement;
    const s = store.state;
    if (target.dataset.layer) store.set({ layers: { ...s.layers, [target.dataset.layer]: target.checked } });
    else if (target.dataset.cat) {
      const next = new Set(s.categories);
      if (target.checked) next.add(target.dataset.cat as Category);
      else next.delete(target.dataset.cat as Category);
      store.set({ categories: next });
    } else if (target.dataset.method) {
      const next = new Set(s.methods);
      if (target.checked) next.add(target.dataset.method as LocMethod);
      else next.delete(target.dataset.method as LocMethod);
      store.set({ methods: next });
    }
  });
  el.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).closest('[data-clear-person]')) store.set({ person: null });
  });
}

// ── 우측: 인스펙터 ──────────────────────────────────────
export function renderInspector(el: HTMLElement, store: Store): void {
  const sel = store.state.selection;
  if (!sel) {
    el.innerHTML = `<div class="panel-title">${t('insp.title')}</div><div class="empty">${t('insp.empty')}</div>`;
    return;
  }
  if (sel.type === 'event') {
    const e = store.byId.get(sel.id);
    if (!e) return;
    const loc = store.loc(e.loc);
    el.innerHTML = `
      <div class="panel-title">${t('insp.title')} · ${t('insp.event')} <button class="close" data-close>✕</button></div>
      <h2>${dot(e.c)} ${esc(e.t)}</h2>
      <dl>
        <dt>${t('f.eventDate')}</dt><dd class="mono">${e.ed ? fmtDate(e.ed) : `<span class="dim">${t('f.unknownDate')}</span>`}</dd>
        <dt>${t('f.reportDate')}</dt><dd class="mono">${fmtDate(e.rd)}</dd>
        <dt>${t('f.category')}</dt><dd>${t(`cat.${e.c}`)} <span class="dim">${t('f.auto')}</span></dd>
        <dt>${t('f.location')}</dt><dd>${
          loc
            ? `<a data-location="${esc(e.loc!)}">${esc(loc.name)}</a> <span class="mono dim">${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}</span>
               <div class="${e.lm === 'inferred' ? 'warn' : 'dim'}">${t('f.basis')}: ${t(`method.${e.lm!}`)} · ${t(`kind.${loc.kind}`)} · ${t('f.coordWord')} ${srcLabel(loc)}</div>`
            : `<span class="dim">${t('f.unlocated')}</span>`
        }</dd>
        ${e.pl ? `<dt>${t('f.placeRaw')}</dt><dd>${esc(e.pl)}</dd>` : ''}
        ${e.n ? `<dt>${t('f.note')}</dt><dd>${esc(e.n)}${(e.ns ?? []).filter((u) => /^https?:\/\//.test(u)).map((u, i) => ` <a href="${esc(u)}" target="_blank" rel="noopener">${t('f.noteSource')} ${i + 1}</a>`).join('')}</dd>` : ''}
      </dl>
      ${e.p.length ? `<div class="sub">${t('insp.companions', { n: e.p.length })}</div><div class="chips">${e.p.map((i) => `<span class="chip" data-person="${i}">${esc(store.snapshot.persons[i])}</span>`).join('')}</div>` : ''}
      ${e.d ? `<div class="sub">${t('insp.body')}</div><pre class="detail">${esc(e.d)}</pre>` : ''}
      <div class="sub">${t('insp.source')}</div>
      <a href="${esc(store.snapshot.meta.sources[0].url)}" target="_blank" rel="noopener">${t('insp.sourceLink')}</a>`;
    return;
  }
  const loc = store.loc(sel.key);
  if (!loc) return;
  const here = store.filtered().filter((e) => e.loc === sel.key);
  const all = store.events.filter((e) => e.loc === sel.key);
  const companions = new Map<number, number>();
  for (const e of here) for (const p of e.p) companions.set(p, (companions.get(p) ?? 0) + 1);
  const topP = [...companions.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  el.innerHTML = `
    <div class="panel-title">${t('insp.title')} · ${t('insp.location')} <button class="close" data-close>✕</button></div>
    <h2>${esc(loc.name)}</h2>
    <dl>
      <dt>${t('f.kind')}</dt><dd>${t(`kind.${loc.kind}`)}</dd>
      <dt>${t('f.coords')}</dt><dd class="mono">${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}</dd>
      <dt>${t('f.coordSource')}</dt><dd>${loc.source === 'manual' ? `<span class="warn">${t('f.manualWarn')}</span>` : srcLabel(loc)}</dd>
      <dt>${t('f.activities')}</dt><dd class="mono">${t('f.actCount', { n: here.length })} <span class="dim">${t('f.actAll', { n: all.length })}</span></dd>
      ${all.length ? `<dt>${t('f.period')}</dt><dd class="mono">${fmtDate(all[0].date)} – ${fmtDate(all[all.length - 1].date)}</dd>` : ''}
    </dl>
    ${topP.length ? `<div class="sub">${t('insp.topCompanions')}</div><div class="chips">${topP.map(([i, n]) => `<span class="chip" data-person="${i}">${esc(store.snapshot.persons[i])} <b class="mono">${n}</b></span>`).join('')}</div>` : ''}
    <div class="sub">${t('insp.eventsHere', { n: here.length })}</div>
    <ul class="rows">${[...here].reverse().slice(0, 200).map((e) => eventRow(store, e, false)).join('')}</ul>`;
}

// ── 하단 패널 ───────────────────────────────────────────
export function renderRecent(el: HTMLElement, store: Store): void {
  const list = store.filtered();
  const sel = store.state.selection;
  const selId = sel?.type === 'event' ? sel.id : null;
  el.innerHTML = `<div class="panel-title">${t('recent.title')} <span class="dim mono">${t('recent.sub', { n: num(list.length) })}</span></div>
    <ul class="rows">${[...list].reverse().slice(0, 300).map((e) => eventRow(store, e, e.id === selId)).join('') || `<li class="empty">${t('recent.empty')}</li>`}</ul>`;
}

export function renderPersons(el: HTMLElement, store: Store): void {
  const counts = new Map<number, number>();
  for (const e of store.filtered()) for (const p of e.p) counts.set(p, (counts.get(p) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
  const max = top[0]?.[1] ?? 1;
  el.innerHTML = `<div class="panel-title">${t('persons.title')} <span class="dim">${t('persons.sub')}</span></div>
    <ul class="rows bars">${
      top
        .map(
          ([i, n]) => `<li class="row${store.state.person === i ? ' sel' : ''}" data-person="${i}">
            <span class="bar-name">${esc(store.snapshot.persons[i])}</span>
            <span class="bar"><i style="width:${((n / max) * 100).toFixed(1)}%"></i></span>
            <span class="mono num">${n}</span></li>`,
        )
        .join('') || `<li class="empty">${t('persons.empty')}</li>`
    }</ul>`;
}

export function renderGaps(el: HTMLElement, store: Store): void {
  // 전체 이력 기준: 연속된 활동일 사이의 공백
  const dates = [...new Set(store.events.map((e) => e.date))].sort();
  const gaps: { from: string; to: string; days: number }[] = [];
  for (let i = 1; i < dates.length; i++) gaps.push({ from: dates[i - 1], to: dates[i], days: daysBetween(dates[i - 1], dates[i]) });
  const sorted = gaps.map((g) => g.days).sort((a, b) => a - b);
  const current = dates.length ? daysBetween(dates[dates.length - 1], todayIso()) : 0;
  const pct = sorted.length ? (sorted.filter((d) => d < current).length / sorted.length) * 100 : 0;
  const longest = [...gaps].sort((a, b) => b.days - a.days).slice(0, 8);
  const d = (n: number | string) => t('days', { n });
  el.innerHTML = `<div class="panel-title">${t('gaps.title')} <span class="dim">${t('gaps.sub')}</span></div>
    <div class="kpis">
      <div><b class="mono ${current >= quantile(sorted, 0.95) ? 'warn' : 'ok'}">${d(current)}</b><label>${t('gaps.current')}</label></div>
      <div><b class="mono">${pct.toFixed(0)}%</b><label>${t('gaps.pct')}</label></div>
      <div><b class="mono">${d(quantile(sorted, 0.5).toFixed(0))}</b><label>${t('gaps.median')}</label></div>
      <div><b class="mono">${d(quantile(sorted, 0.95).toFixed(0))}</b><label>${t('gaps.p95')}</label></div>
    </div>
    <div class="sub">${t('gaps.longest')}</div>
    <ul class="rows">${longest
      .map(
        (g) => `<li class="row" data-range="${addDays(g.from, -30)},${addDays(g.to, 30)}">
          <span class="mono warn num-l">${d(g.days)}</span>
          <span class="mono dim">${fmtDate(g.from)} → ${fmtDate(g.to)}</span></li>`,
      )
      .join('')}</ul>
    <div class="note dim">${t('gaps.note')}</div>`;
}

// ── 지도 위 HUD: 타임랩스 재생 중 현재 시점과 가장 최근 활동 ──
export function renderHud(el: HTMLElement, store: Store): void {
  if (!store.state.playing) {
    el.hidden = true;
    return;
  }
  const list = store.filtered();
  const last = list[list.length - 1];
  const loc = last ? store.loc(last.loc) : null;
  el.hidden = false;
  el.innerHTML = `<div class="hud-date mono">${store.state.range[1].slice(0, 7).replace('-', '.')}</div>
    ${last ? `<div class="hud-event">${dot(last.c)}<span>${esc(last.t)}</span></div>` : ''}
    ${loc ? `<div class="hud-loc mono">${esc(loc.name)}</div>` : ''}`;
}

/** 목록·칩·도구 버튼 클릭을 한 곳에서 처리 */
export function bindGlobalClicks(root: HTMLElement, store: Store, onLang: () => void): void {
  root.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement;
    if (target.closest('[data-close]')) return store.set({ selection: null });
    if (target.closest('[data-lang]')) {
      setLang(lang() === 'ko' ? 'en' : 'ko');
      return onLang();
    }
    const share = target.closest<HTMLElement>('[data-share]');
    if (share) {
      const h = store.hash();
      const url = `${location.origin}${location.pathname}${h ? `#${h}` : ''}`;
      void navigator.clipboard?.writeText(url).then(() => {
        share.textContent = t('share.copied');
        window.setTimeout(() => (share.textContent = t('share.copy')), 1400);
      });
      return;
    }
    const person = target.closest<HTMLElement>('[data-person]');
    if (person) {
      const i = Number(person.dataset.person);
      return store.set({ person: store.state.person === i ? null : i });
    }
    const location_ = target.closest<HTMLElement>('[data-location]');
    if (location_) return store.set({ selection: { type: 'location', key: location_.dataset.location! } });
    const range = target.closest<HTMLElement>('[data-range]');
    if (range) {
      const [a, b] = range.dataset.range!.split(',');
      return store.set({ range: [a < store.bounds[0] ? store.bounds[0] : a, b > store.bounds[1] ? store.bounds[1] : b] });
    }
    const event = target.closest<HTMLElement>('[data-event]');
    if (event?.dataset.event) return store.set({ selection: { type: 'event', id: event.dataset.event } });
  });
}
