# #79 조사 메모 (구현 전에 멈춤)

코드는 바꾸지 않았다. 구현을 다시 시작할 때 읽을 조사 결과.

## 상태
- 기준: main 09fb389. 이슈 #79 에는 2026-12-18 「보류」 댓글이 있고, 본문은 그 뒤(12-19)에 다시 쓰였다. 본문을 따른다.
- 층 = 챕터. `web/regions.json` 의 `chapters` 가 층 1–10 → 장소 id 를 고른다(지금은 `ruined-entrance`·`echo-cave` 둘뿐).

## 지금 구조(바꿀 곳)
- `web/src/regions.ts`: 장소 = `models.{floor,wall}`(AssetId) + `palette`(테마 3D 색 덮어쓰기) + `light` + `fog`.
- `web/src/assets.ts`: `AssetId` 유니온·`SPECS`·`TINT` 가 모형 목록의 코드 쪽. 새 모형 ID 는 여기에도 더해야 한다. 바닥·벽은 팩 질감 × 테마 토큰(`floor`·`wall`)으로 칠해져 회녹색이 된다(기준 화면과 가장 큰 격차 ①).
- `web/src/stage.ts`: 칸마다 바닥, `#` 칸에 벽(반투명 `WALL_OPACITY` 0.5, 높이 0.5칸). 소품을 놓는 자리가 아직 없다. 조명은 환경광+해 하나, 그림자 없음(격차 ③).
- `web/test/contrast.ts`·`regions.test.ts`: 바닥·벽·상자·출구·주인공 질감 평균색으로 장소별 대비를 잰다. 장소가 쓰는 모형을 바꾸면 `loadModelColors` 가 읽는 ID(floor·wall·chest·exit-stairs·hero)도 장소별로 읽도록 손봐야 한다.
- `assets/`: `assets.yaml` ID → `generator`(kaykit | shape) → 정규화(+X, 칸 크기, tint) → `web/public/assets/models/<id>.glb` + `manifest.json` + `THIRD_PARTY_NOTICES.md`(build 가 씀). 팩은 `assets/vendor/kaykit/<팩id>/` (gitignored)에 있어야 build 가 돈다.

## 팩 받기
`assets/pipeline/fetch-kaykit.mjs` 는 `pack.page` 의 itch.io 무료 다운로드 흐름을 쓴다. 쪽 주소를 확인했다(전부 HTTP 200):

| 팩 | 쪽 | 받은 판(zip 안 폴더 이름) |
|---|---|---|
| Forest Nature | https://kaylousberg.itch.io/kaykit-forest | KayKit_Forest_Nature_Pack_1.0_FREE |
| Halloween Bits | https://kaylousberg.itch.io/halloween-bits | KayKit_HalloweenBits_1.0_FREE |
| Furniture Bits | https://kaylousberg.itch.io/furniture-bits | KayKit_Furniture_Bits_1.0_FREE |
| RPG Tools Bits | https://kaylousberg.itch.io/rpg-tools-bits | KayKit_RPGToolsBits_1.0_FREE |
| Resource Bits | https://kaylousberg.itch.io/resource-bits | KayKit_ResourceBits_1.0_FREE |
| Platformer | https://kaylousberg.itch.io/kaykit-platformer | (받아 보지 않음) |
| Space Base Bits | https://kaylousberg.itch.io/space-base-bits | (받아 보지 않음) |
| Fantasy Weapons Bits | https://kaylousberg.itch.io/fantasy-weapons-bits | KayKit_FantasyWeaponsBits_1.0_FREE |

모두 `License.txt` 가 CC0 1.0(Kay Lousberg) — `licenses/kaykit-<팩>.txt` 로 복사해 `assets.yaml` packs 에 넣는다. 각 팩 안 모형은 `Assets/gltf/*.gltf`(Forest·Halloween·Furniture·RPG Tools·Resource 확인). 파일 이름은 이슈 지시서 표의 후보가 모두 존재한다.

## 구현 순서(정한 것)
1. 격차 ①: 장소가 바닥·벽 질감을 그대로 쓰게(`palette` 의 floor·wall 을 흰색 쪽으로) → 벽·길·소품 색이 갈린다. 대비 시험 기준(길/벽 ≥ 1.2)을 지켜야 한다.
2. 격차 ②: 장소 표에 `props`(모형 ID 목록)·밀도를 더하고, 단계 번호를 씨앗으로 한 결정적 배치. 놓는 자리는 판 밖 테두리 한 겹과 `#` 칸 위만. 걸을 수 있는 칸(`.`·`S`·`E`·`T`·문·함정·몬스터 칸) 제외. 시험: 1–10층 전 단계에서 소품 칸이 걸을 수 있는 칸과 겹치지 않음.
3. 격차 ③: 장소별 조명(`light`·`fog`)을 층 분위기로 다르게. 그림자는 켜지 않았으니 먼저 은은한 그림자가 필요한지 화면에서 본다.
4. `assets.yaml` 에 층별 ID 를 더하고(바닥·벽·소품), `generator` 만 바꿔 교체 가능. 무료판으로 모자란 곳은 `assets/replace-candidates.md` 표(장소, ID, 지금 쓰는 무료 모형, 바꿀 후보)에 적는다 — 알려진 빈 곳: 2층 동굴 전용 조각, 5층 연금술 소품, 7층 화로, 8층 금화·보석, 9층 톱니·지렛대 함정, 10층 골렘.
5. 시험 둘: `web/src` 에 팩 경로 문자열 없음(`kaykit`·`Assets/gltf`·`.gltf` 등 grep), 모든 장소 모형 ID(바닥·벽·소품)가 assets.yaml(과 manifest)에 있음.
6. 화면: dev 서버(`cd web && npx vite --port 5199`)로 층마다 첫 단계(`level-001`, `021`, `041` … `181`) 10장 + 1·5층을 기준 화면과 나란히 2장 → `/tmp/code-adventure-79-shots/`. 기준 화면은 저장소에 올리지 않는다.
7. PR 로 연다(라이선스 구성 요소 추가): 제목 `<제목> (#79)`, 본문 첫 줄 `Closes #79`. 검사 초록·지적 없음까지 고친 뒤 보고, 병합은 조율자.

## 주의
- 정규화 파이프라인이 모든 모형을 한 칸 안(`maxFootprint 1.0`)으로 줄이므로 기둥·나무 같은 큰 소품은 `size` 값으로 칸 안에 맞춘다. 한도: 소품 삼각형 6000, 높이 1.5칸.
- `web/test/model-height`·`facing`·`no-hardcoded-colors` 가 web 변경에 닿는다(색은 `regions.json`/`theme.json` 에만, CSS·TS 에 직접 쓰지 않는다).
- `.github/workflows/` 는 건드리지 않는다.
