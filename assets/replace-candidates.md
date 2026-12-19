# 장소 모형 교체 후보

장소(`web/regions.json`)는 `assets/assets.yaml` 의 ID 로만 모형을 부른다. 바꿀 때는 그 ID 의 `generator` 칸만 고치고 `cd assets && npm run build` 로 다시 만든다(크기 맞춤·방향 정규화는 그대로 거친다). KayKit 무료판만 쓴다.

**이 문서의 표는 손으로 쓴 것이다.** `npm run build` 가 다시 만들지 않으니, `assets.yaml` 의 모형이나 `web/regions.json` 의 장소를 바꾸면 이 표(지금 모형·교체 후보)도 손으로 같이 고친다. 「지금 모형」 칸은 `cd assets && npm test`(`pipeline/replace-candidates.test.mjs`)가 `assets.yaml` 과 대조해 어긋나면 실패한다. 한 칸에 ID 여럿이면 모형을 같은 순서로 적는다. 교체 후보로 바꿔도 같은 길이다: `assets.yaml` 과 이 표의 「지금 모형」 칸을 함께 고치면 시험이 초록이고, 한쪽만 고치면 빨강이다(음성 대조는 지금 모형 값에 기대지 않아 따로 고칠 것이 없다).

## 지금 쓰는 모형 (1–3층)

| 층 | 장소 | 칸 | ID | 지금 모형(팩) | 교체 후보 |
|---|---|---|---|---|---|
| 1 | 무너진 입구 | 바닥 | `ruined-floor` | `floor_tile_small_broken_A` (Dungeon) | `floor_tile_large` (Dungeon) · 유료판·생성 모형 |
| 1 | 무너진 입구 | 벽 | `ruined-wall` | `wall_broken` (Dungeon, 784삼각형) | `wall_cracked`(2,010삼각형) — 삼각형이 많아 합친 뒤 예산을 넘기지 않는 변형만, `column` |
| 1 | 무너진 입구 | 벽 밑 바닥 | `ruined-base` | `floor_tile_large` (Dungeon) | 유료판·생성 모형 |
| 1 | 무너진 입구 | 소품 | `ruined-rubble` `ruined-barrel` `ruined-box` | `rubble_half` `barrel_small` `box_large` (Dungeon) | `rubble_large`(788삼각형) |
| 1 | 무너진 입구 | 소품 | `pillar` `torch` | 기존 고정 모형(Dungeon) | `pillar_decorated` (Dungeon) |
| 2 | 메아리 동굴 | 바닥 | `cave-floor` | `floor_dirt_large_rocky` (Dungeon) | 유료판·생성 모형 |
| 2 | 메아리 동굴 | 벽 | `cave-wall` | `Rock_1_G_Color1` (Forest) | 동굴 벽 조각(무료판에 없음) — 생성 모형 |
| 2 | 메아리 동굴 | 소품 | `cave-rock-a` `cave-rock-b` `cave-rubble` | `Rock_1_A` `Rock_3_A` (Forest), `rubble_half` (Dungeon) | `floor_dirt_small_weeds`, 종유석·광석(무료판에 없음) |
| 3 | 갈림길 숲 | 바닥 | `forest-floor` | `floor_dirt` (Halloween Bits) | `path_A`~`path_D`(275–393삼각형) 길 조각 |
| 3 | 갈림길 숲 | 벽 | `forest-wall` | `Bush_4_A_Color1` (Forest) | `Bush_2_A`, 나무 울타리 |
| 3 | 갈림길 숲 | 소품 | `forest-tree` `forest-bush` `forest-rock` `forest-grass` `forest-signpost` | `Tree_1_A` `Bush_2_A` `Rock_2_A` `Grass_1_A` (Forest), `post` (Halloween Bits) | 나무 변형 `Tree_2_A` 등, 갈림길 팻말 모형 |

## 장식 막힘 칸·보스방·숨은 던전 모형 (1–3층)

장식 막힘 칸 `P` 위에 서는 낮은 소품(높이 0.5 이하)과, 같은 층 첫 단계와 구별되는 보스방·숨은 던전의 바닥·소품이다. 모두 KayKit 무료판이고 `generator.file` 만 바꾸면 된다.

| 층 | 쓰임 | ID | 지금 모형(팩) |
|---|---|---|---|
| 1 | 장식 막힘 칸 | `decor-desk` `decor-barrel` `decor-pillar` | `table_small` `barrel_small` `column` (Dungeon) |
| 2 | 장식 막힘 칸 | `cave-decor-keg` `cave-decor-crates` `cave-decor-rock` | `keg` `box_stacked` (Dungeon), `Rock_3_A_Color1` (Forest) |
| 3 | 장식 막힘 칸 | `forest-decor-sapling` `forest-decor-bench` `forest-decor-fence` | `Tree_1_A_Color1` (Forest), `bench` `fence_pillar` (Halloween Bits) |
| 1–3 | 보스방 | `boss-floor` `boss-banner` `boss-pillar` | `floor_tile_small_decorated` `banner_red` `pillar_decorated` (Dungeon) |
| 1–3 | 숨은 던전 | `hidden-floor` `hidden-candles` `hidden-lantern` `hidden-coins` | `floor_tile_small_weeds_A` `candle_triple` (Dungeon), `lantern_standing` (Halloween Bits), `coin_stack_large` (Dungeon) |

## 4–10층·보스 후보 (만들지 않음)

| 층 | 장소 | 후보(KayKit 무료판) | 무료판에 없는 것 |
|---|---|---|---|
| 4 | 끝없는 회랑 | Dungeon: `wall_arched`, `pillar_decorated`, `torch_mounted`, `banner_shield_red`, `floor_tile_large` | — |
| 5 | 연금술 실험실 | Dungeon: `bottle_A_green`, `bottle_B_brown`, `shelf_small_candles`, `table_medium_decorated_A` | 증류기·가마솥 같은 연금술 장비 |
| 6 | 주문서 도서관 | Furniture: `shelf_B_large_decorated`, `book_set`, `book_single` + RPG Tools: `journal_open`, `map_rolled` | — |
| 7 | 대장간 | RPG Tools: `anvil`, `hammer`, `tongs`, `grindstone` + Resource: `Iron_Bars_Stack_Medium`, `Parts_Cog` | 용광로·불 |
| 8 | 보물 창고 | Dungeon: `chest_gold`, `coin_stack_large`, `crates_stacked`, `keyring_hanging` + Resource: `Gold_Bars_Stack_Large` | 보석 |
| 9 | 함정 기계실 | Dungeon: `floor_tile_big_spikes`, `floor_tile_grate_open` + Resource: `Parts_Cog` + Platformer 무료판 | 톱니 장치·레버 함정 |
| 10 | 골렘 공방 | RPG Tools: `chisel`, `hammer`, `blueprint`, `anvil` + Resource: `Stone_Brick`, `Stone_Chunks_Large` | 골렘 |
| 보스 | 각 층 보스방 | 그 층 장소 모형을 그대로 쓴다. 보스 몬스터는 Skeletons 팩(`monster-skeleton`) | 10층 골렘, 층마다 다른 보스 |

## 무료판에 없어 비는 곳

- 2층: 동굴 벽·종유석 같은 동굴 조각
- 5층: 연금술 소품
- 7층: 용광로
- 8층: 금·보석 장식 중 보석
- 9층: 톱니 장치·레버 함정
- 10층: 골렘
