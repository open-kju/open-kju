# Data terms · 데이터 이용 조건

The files in this folder are **not** covered by the code license. Two different sets of terms apply.

이 폴더의 파일에는 코드 라이선스가 적용되지 않습니다. 파일에 따라 조건이 다릅니다.

## 1. Portal records · 포털 기록

`events/*.json`, `gazetteer.portal.json`

- **Source · 출처**: Ministry of Unification (Republic of Korea), North Korea Info Portal · 통일부 북한정보포털 — <https://nkinfo.unikorea.go.kr>
  - 김정은 위원장 공개활동 동향 (`events/`)
  - 북한지도 지명 정보 (`gazetteer.portal.json`)
- **Copyright · 저작권**: Ministry of Unification · 통일부. This project does not own these records and cannot relicense them.
- **Terms · 조건** (the portal's copyright policy, <https://nkinfo.unikorea.go.kr/nkp/pge/view.do?menuId=COPYRIGHTPOLICY>, read on 2026-12-07):
  - Free to use for **non-commercial** purposes · 비영리 목적이면 자유롭게 이용 가능
  - **Credit the source** · 출처 표시 필수
  - **Do not alter the content**, other than correcting simple errors · 단순 오류 정정 외 내용 변경 금지
  - For commercial use, consult the Ministry of Unification first · 상업적 이용은 통일부와 사전 협의

To respect the no-alteration term, titles, dates, body text and names in `events/` are stored exactly as the portal published them. Anything this project adds (coordinates, categories, contributor notes) lives in separate files or separate fields and never overwrites the original text. If you find an error in a record, report it; do not edit `events/` by hand, because the next collection run overwrites it.

변경 금지 조건을 지키기 위해 `events/` 의 제목·날짜·본문·인명은 포털이 게시한 그대로 보관합니다. 이 프로젝트가 덧붙이는 정보(좌표, 분류, 기여자 메모)는 별도 파일이나 별도 필드에 두고 원문을 덮어쓰지 않습니다. `events/` 는 다음 수집 때 덮어쓰이므로 직접 고치지 말고 제보해 주세요.

## 2. Community records · 기여자 기록

`gazetteer.manual.json`, `event-notes.json`

- **License · 라이선스**: [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- Part of the coordinates were checked against or taken from OpenStreetMap (© OpenStreetMap contributors, ODbL), so this file has to carry the same license.
- By contributing to these files you agree to release your contribution under ODbL 1.0.

좌표 일부를 OpenStreetMap(© OpenStreetMap contributors, ODbL)과 대조하거나 가져왔기 때문에 같은 라이선스를 따릅니다. 이 파일들에 기여하면 기여 내용을 ODbL 1.0으로 공개하는 데 동의하는 것입니다.
