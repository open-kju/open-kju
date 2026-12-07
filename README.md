# OPEN KJU

**Live: [openkju.org](https://openkju.org)**

An open-source dashboard that tracks Kim Jong Un's **publicly reported** appearances: where he was seen, who stood next to him, and how long it has been since the last sighting.

공개 자료만으로 김정은의 공개활동을 추적하는 오픈소스 대시보드입니다. 한국어 설명은 [아래](#한국어)에 있습니다.

- **Map + timeline** of every reported appearance since 2012
- **Timelapse** that replays 14 years of movements as arcs on the map
- **Absence counter** (days since last seen) with the historical distribution of gaps
- **Companions**: filter the whole history by who accompanied him
- **Shareable state**: filters, range and selection live in the URL hash
- Korean and English interface, desktop and mobile layouts

## What this is not

- **Not real-time.** North Korean state media usually reports an event a day later, often without a precise place. Everything here is after the fact.
- **Not a location service.** About 43% of events can be placed on the map at all. Of those, some are placed by a named facility, some only by district centroid, and some are inferred from the event type (for example, a plenary meeting is assumed to be at the Party headquarters). The interface always shows which.
- **Not an official classification.** Categories (military, diplomacy, …) are assigned by keyword rules on the title.

## Data

The records are in this repository, so a fresh clone works offline.

| Path | What | Source and terms |
|---|---|---|
| `data/events/<year>.json` | Every reported appearance: dates, title, body, companions. One record per line, stored exactly as published | Ministry of Unification (South Korea), North Korea Info Portal: public activity log. Non-commercial use, credit required, no alteration |
| `data/gazetteer.portal.json` | ~45k place names with coordinates | Ministry of Unification, North Korea Info Portal: map. Same terms |
| `data/gazetteer.manual.json` | Hand-maintained coordinates for sites the portal lacks. Entries with `"src": "osm"` were checked against OpenStreetMap, the rest are approximations | Contributors. ODbL 1.0 (© OpenStreetMap contributors for the OSM-derived part) |
| `data/event-notes.json` | Per-event knowledge from contributors: confirmed place, background, sources | Contributors. ODbL 1.0 |

Natural Earth (public domain) provides the country outline in the share image. Full terms: [data/LICENSE.md](data/LICENSE.md).

## Run it

Requires Node.js 24+.

```bash
npm install
npm run dev      # http://localhost:5173
```

That is all. On first run the snapshot is built from the records in `data/`; no network access is needed.

| Command | What it does |
|---|---|
| `npm run data` | Rebuild the snapshot from `data/` after you edit coordinates or notes |
| `npm run update` | Fetch this year's records from the portal, then rebuild (also rewrites `data/events/`) |
| `npm run seed` | Fetch everything from scratch, including the gazetteer (a few minutes) |

The portal may not be reachable from every network. If a fetch fails, the scripts stop without touching the previous snapshot. You do not need the portal to run or contribute.

## How it works

```
portal ─> seed-activities.mjs ─> data/events/*.json ─┐
portal ─> seed-gazetteer.mjs ──> gazetteer.portal.json ┤
contributors ─> gazetteer.manual.json, event-notes.json ┼─> geocode.mjs ─> export.mjs ─> public/data/snapshot.json ─> static SPA
                                                        │                      og.mjs ─> public/og.png
                       (SQLite data/kju.db is a local working copy, rebuilt from the files above)
```

- **Frontend**: Vite, TypeScript, MapLibre GL. No framework, no backend. The site reads one static JSON file.
- **Geocoding** (`scripts/geocode.mjs`): matches place text and titles against the gazetteer, folding North/South spelling differences (릉라 ↔ 능라). Run with `--report` to list events that could not be placed.
- **Coordinate checks** (`scripts/verify-coords.mjs`): compares the manual gazetteer with OpenStreetMap.

### URL state

`#r=2014-08-04~2014-11-13&lang=en` opens the 41-day absence of 2014 in English.
Keys: `r` range, `c` categories, `m` location basis, `p` companion, `q` search, `l` layers (`p`/`r`/`h`), `e` event, `at` location, `lang`.

### Deploying

Any static host works: `npm run build` and serve `dist/`. Set `VITE_SITE_URL` (in `.env.local` or your host's settings) so share previews point at your domain.

`scripts/daily.sh` runs update + `vercel deploy --prod`; call it from cron or launchd to keep a deployment fresh.

## Contributing

This repository is meant to be the place where what people know about these appearances gets collected. See [CONTRIBUTING.md](CONTRIBUTING.md).

- **Coordinates**: 57% of events are not on the map yet. Add a facility to `data/gazetteer.manual.json` with a source, or fix one that is off.
- **Event knowledge**: you know where an event actually took place, or what it was about? Add it to `data/event-notes.json` with a source.
- **No code needed**: open an issue with the form and someone will add it.

## License

- **Code**: [PolyForm Noncommercial 1.0.0](LICENSE.md). Free for any non-commercial use; commercial use is not permitted.
- **Data**: separate terms, see [data/LICENSE.md](data/LICENSE.md). Portal records are non-commercial, credit required, no alteration. Contributor records are ODbL 1.0.

---

## 한국어

OPEN KJU는 북한 매체가 **보도한** 김정은의 공개활동을 지도와 타임라인으로 보여줍니다.

- 2012년 이후 공개활동 전체를 지도와 월별 타임라인으로 탐색
- 14년간의 이동을 곡선으로 재생하는 타임랩스
- 마지막 식별 후 경과일과 과거 공백 분포(잠행 분석)
- 수행원 기준 필터, 주소에 담기는 공유 가능한 상태, 한국어·영어, 모바일 지원

**한계**: 실시간이 아니며 위치 서비스도 아닙니다. 지도에 표시되는 활동은 전체의 약 43%이고, 그중 일부는 행사 유형으로 추정한 위치입니다. 화면에는 항상 위치 근거와 좌표 출처가 표시됩니다. 분야는 제목 키워드 기반 자동 분류입니다.

**데이터**: 기록이 저장소에 들어 있어 클론하면 바로 실행됩니다. `npm install && npm run dev` 만 하면 `data/` 의 기록으로 스냅샷을 만들며 네트워크가 필요 없습니다. 공개활동(`data/events/`)과 지명 사전(`data/gazetteer.portal.json`)은 통일부 북한정보포털 자료로, 비영리 이용·출처 표시·내용 변경 금지 조건을 따릅니다. 좌표나 메모를 고친 뒤에는 `npm run data` 로 다시 만듭니다.

**기여**: 이 저장소는 김정은 공개활동에 대해 각자 아는 것을 모으는 곳입니다. 자세한 방법은 [CONTRIBUTING.md](CONTRIBUTING.md)에 있습니다.

- **좌표**: 아직 지도에 올리지 못한 활동이 57%입니다. `data/gazetteer.manual.json` 에 시설 좌표를 출처와 함께 추가하거나 틀린 좌표를 고쳐 주세요.
- **활동 지식**: 어떤 활동이 실제로 어디서 열렸는지, 어떤 맥락인지 안다면 `data/event-notes.json` 에 근거와 함께 적어 주세요.
- **코드 없이**: 이슈 양식으로 제보하면 대신 반영합니다.

**라이선스**: 코드는 [PolyForm Noncommercial 1.0.0](LICENSE.md)(비영리 이용만 허용), 데이터는 [data/LICENSE.md](data/LICENSE.md)의 조건을 따릅니다.
