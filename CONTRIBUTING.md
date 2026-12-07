# Contributing · 기여 안내

OPEN KJU collects what people know about Kim Jong Un's publicly reported appearances: where things are, where an event really took place, and what it meant. You do not need to write code.

OPEN KJU는 김정은 공개활동에 대해 사람들이 아는 것을 모읍니다. 시설이 어디 있는지, 어떤 활동이 실제로 어디서 열렸는지, 어떤 맥락이었는지. 코드를 몰라도 기여할 수 있습니다.

한국어 안내는 [아래](#한국어)에 있습니다.

## Three ways to contribute

### 1. Coordinates: `data/gazetteer.manual.json`

About 57% of events are not on the map, mostly because the facility is missing from the gazetteer.

```bash
npm install
node scripts/geocode.mjs --report   # writes data/geocode-misses.txt: titles that could not be placed
```

Pick a facility from that list and add an entry (placeholder values shown):

```json
{"name": "시설 이름", "aliases": ["다른 표기"], "lat": 39.0000, "lng": 125.0000, "kind": "site", "src": "osm"}
```

- `name` is the spelling used in the portal's titles. `aliases` are other spellings that should match.
- `kind`: `site` (a facility), `area` (centroid of a district), `foreign` (outside the peninsula).
- `src`: `osm` if you took or checked the position on OpenStreetMap. Leave it out for an approximation; it will be shown as "needs review".
- Say in the pull request how you located it (OSM link, a published report, satellite imagery you can cite).

### 2. Event knowledge: `data/event-notes.json`

When you know something about a specific event that the record does not say (placeholder values shown):

```json
"p0000": {
  "place": "시설 이름",
  "note": "One or two factual sentences.",
  "sources": ["https://example.org/a-public-report"],
  "by": "your-github-handle"
}
```

- The key is the event `id` from `data/events/<year>.json`. In the app, select an event and look at the `e=` part of the URL.
- `place` (optional) must be a name that exists in the gazetteer; add it there first if needed. It puts the event on the map with the basis "Confirmed by contributors".
- `note` (optional) is shown in the event panel. Keep it short and factual.
- `sources` is required: at least one public link someone else can check.

### 3. No code: open an issue

Use the issue forms for a coordinate, a correction, or background knowledge. Someone will turn it into a change.

## Check your change

```bash
npm run data    # rebuild the snapshot from data/
npm run dev     # look at it on the map
```

## Rules

- **Public sources only.** State media reports, government publications, published research and journalism, open maps. No leaked, private or classified material, and nothing about private individuals.
- **Do not edit `data/events/`.** Those records are kept exactly as the source published them (the source's terms forbid alteration), and the next collection run overwrites the files. If a record is wrong, open a correction issue.
- **Mark uncertainty.** An approximate position is welcome if it is labelled as one.
- **Licensing.** Contributions to `data/gazetteer.manual.json` and `data/event-notes.json` are released under ODbL 1.0; code under PolyForm Noncommercial 1.0.0. See [data/LICENSE.md](data/LICENSE.md).

---

## 한국어

### 기여하는 세 가지 방법

**1. 좌표 — `data/gazetteer.manual.json`**

활동의 약 57%가 지도에 없습니다. 대부분 시설이 지명 사전에 없어서입니다. `node scripts/geocode.mjs --report` 를 실행하면 위치를 찾지 못한 제목이 `data/geocode-misses.txt` 에 나옵니다. 그중 시설을 골라 위 예시처럼 항목을 추가해 주세요.

- `name` 은 포털 제목에 쓰인 표기, `aliases` 는 같이 매칭할 다른 표기입니다.
- `kind`: `site`(시설), `area`(행정구역 중심), `foreign`(해외).
- `src`: OpenStreetMap에서 가져왔거나 대조했으면 `osm`. 근사값이면 비워 두면 "검수 필요"로 표시됩니다.
- PR에 위치를 어떻게 확인했는지(OSM 링크, 공개 보고서 등) 적어 주세요.

**2. 활동 지식 — `data/event-notes.json`**

기록에 없는 사실을 알고 있을 때 씁니다. 키는 `data/events/<연도>.json` 의 활동 `id` 입니다(앱에서 활동을 선택하면 주소의 `e=` 값).

- `place`(선택): 지명 사전에 있는 이름. 지도에 "기여자가 확인" 근거로 표시됩니다. 사전에 없으면 먼저 추가합니다.
- `note`(선택): 활동 패널에 표시되는 짧은 사실 설명.
- `sources`(필수): 다른 사람이 확인할 수 있는 공개 링크 하나 이상.

**3. 코드 없이 — 이슈로 제보**

좌표 제보, 오류 정정, 배경 지식 양식이 있습니다. 누군가 반영합니다.

### 확인 방법

`npm run data` 로 스냅샷을 다시 만들고 `npm run dev` 로 지도에서 확인합니다.

### 규칙

- **공개 자료만.** 북한 매체 보도, 정부 발간물, 공개된 연구·보도, 공개 지도. 유출·비공개·기밀 자료와 일반 개인에 관한 정보는 받지 않습니다.
- **`data/events/` 는 고치지 않습니다.** 출처의 이용 조건(내용 변경 금지)에 따라 원문 그대로 보관하며, 다음 수집 때 덮어쓰입니다. 기록이 틀렸다면 정정 이슈를 열어 주세요.
- **불확실하면 불확실하다고 적습니다.** 근사 좌표도 환영합니다.
- **라이선스.** `data/gazetteer.manual.json`, `data/event-notes.json` 기여분은 ODbL 1.0, 코드는 PolyForm Noncommercial 1.0.0으로 공개됩니다. [data/LICENSE.md](data/LICENSE.md) 참고.
