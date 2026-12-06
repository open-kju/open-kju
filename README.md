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

No collected data is stored in this repository. The seed scripts fetch it from public sources and build everything locally.

| Source | Used for |
|---|---|
| Ministry of Unification (South Korea), North Korea Info Portal: public activity log | Events, dates, companions |
| Ministry of Unification, North Korea Info Portal: map | Place names and coordinates (~45k) |
| OpenStreetMap (© OpenStreetMap contributors, ODbL) | Cross-checking coordinates of sites missing from the portal |
| Natural Earth (public domain) | Country outline in the share image |

Check the terms of each source before you redistribute anything built from it. `data/gazetteer.manual.json` is hand-maintained: entries with `"src": "osm"` were checked against OpenStreetMap, the rest are approximations.

## Run it

Requires Node.js 24+.

```bash
npm install
npm run seed     # first time: fetch events + gazetteer, geocode, export (a few minutes)
npm run dev      # http://localhost:5173
```

`npm run update` re-fetches the current year and rebuilds the snapshot and the share image.

The portal may not be reachable from every network. If a fetch fails, the scripts stop without touching the previous snapshot.

## How it works

```
seed-activities.mjs ─┐
seed-gazetteer.mjs  ─┼─> data/kju.db (SQLite) ─> geocode.mjs ─> export.mjs ─> public/data/snapshot.json ─> static SPA
gazetteer.manual.json┘                                              og.mjs ─> public/og.png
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

The most useful contribution is **coordinates**: run `node scripts/geocode.mjs --report`, pick facilities from `data/geocode-misses.txt`, and add them to `data/gazetteer.manual.json` with a source. Corrections to existing coordinates are just as welcome.

## License

MIT. See [LICENSE](LICENSE). Data from the sources above is not covered by this license.

---

## 한국어

OPEN KJU는 북한 매체가 **보도한** 김정은의 공개활동을 지도와 타임라인으로 보여줍니다.

- 2012년 이후 공개활동 전체를 지도와 월별 타임라인으로 탐색
- 14년간의 이동을 곡선으로 재생하는 타임랩스
- 마지막 식별 후 경과일과 과거 공백 분포(잠행 분석)
- 수행원 기준 필터, 주소에 담기는 공유 가능한 상태, 한국어·영어, 모바일 지원

**한계**: 실시간이 아니며 위치 서비스도 아닙니다. 지도에 표시되는 활동은 전체의 약 43%이고, 그중 일부는 행사 유형으로 추정한 위치입니다. 화면에는 항상 위치 근거와 좌표 출처가 표시됩니다. 분야는 제목 키워드 기반 자동 분류입니다.

**데이터**: 수집한 자료는 저장소에 포함하지 않습니다. `npm run seed` 가 통일부 북한정보포털에서 공개활동과 지명 사전을 받아 로컬에서 만듭니다. 파생물을 재배포하기 전에 각 출처의 이용 조건을 확인하세요.

**기여**: 좌표가 가장 필요합니다. `node scripts/geocode.mjs --report` 로 미매칭 목록을 뽑아 `data/gazetteer.manual.json` 에 출처와 함께 추가해 주세요.
