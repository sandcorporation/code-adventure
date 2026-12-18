# #79 중간 상태 (#99 뒤에 다시 시작)

멈춘 까닭: 렌더 최적화(#99)가 같은 stage.ts·모형을 만진다. 이 브랜치는 병합하지 않고 참고만 한다.

## 한 것
- `assets/assets.yaml`: 팩 둘(kaykit-forest, kaykit-halloween-bits)과 1–3층 모형 ID 17개(ruined-*, cave-*, forest-*). 빌드 통과, `licenses/` 둘·THIRD_PARTY_NOTICES·glb·manifest 갱신.
- `web/src/assets.ts`: `AssetId` 는 문자열, 모형을 부를 때 자리(Role: floor·wall·prop·…)를 넘긴다. 벽 칸은 모형 크기에서 한 칸을 채우는 배율을 계산(얇은 벽 4배). `loadAssets(base, ids)`, `assetInfo(id)`.
- `web/src/regions.ts`·`regions.json`: 장소에 `props`, 3개 장소(ruined-entrance·echo-cave·forest-crossroads), 4–10층·fallback 은 `dungeon`(옛 모양, e2e 의 3D 색 시험이 이걸 쓴다). 팔레트에 `base`(벽 칸 밑 바닥색) 추가.
- `web/src/props.ts`: 벽(`#`) 칸 위 결정적 소품 배치(개수 4–9, 삼각형 예산 3200, 키 큰 소품은 북쪽 두 칸이 막힌 곳만). `Stage.props()`·`Stage.stats()`(renderer.info).
- 화면 캡처 스크립트는 워크트리 밖(scratchpad). dev 서버 5198 + playwright(swiftshader) + `#/level/<id>`. 잠긴 단계(020·040·060 보스)는 진도 localStorage 를 열어야 한다.

## 남은 것
- 시험 고치기: `web/test/regions.test.ts`(`assetIds` 제거, 새 장소 id·fallback `dungeon`), `contrast.ts`(`loadModelColors` 를 장소별 floor·wall 로, `measure` 의 벽 칸 = 밑바닥 `base` + 벽 절반, `base` 가 없으면 floor), 새 시험 둘(web/src 에 팩 경로 문자열 없음 · 장소의 모든 ID 가 manifest 에 있음), 소품이 걸을 수 있는 칸에 없다는 시험(1–10층 모든 단계).
- 조명: 층별 ambient/sun 조정(지금 값은 초안), 필요하면 hemisphere. 화면 확인: 1·2층 팔레트(1층은 아직 어둡고 갈색), 2층 벽 바위 덩어리가 단조로움.
- `assets/replace-candidates.md`(1–10층 + 보스), 바꾸기 전 삼각형(기준 main: 1층 첫 단계 장면 삼각형은 캡처로 재야 한다)·뒤 수치, 캡처 6장 + 비교 2장(`/tmp/code-adventure-79-shots/`), PR(제목 `… (#79)`, 본문 첫 줄 `Closes #79`).
- 예산 때문에 못 쓴 후보: wall_broken(784)·wall_cracked(2010)·rubble_large(788)·path_A~D(275–393) 는 replace-candidates 에 적는다. ruined-wall 은 지금 wall.gltf 와 같은 모형이라 바꿔야 한다(wall_sloped 는 지저분, wall_gated 는 창살처럼 보임).
