# 장소 모형 교체 후보

장소(`web/regions.json`)는 `assets/assets.yaml` 의 ID 로만 모형을 부른다. 바꿀 때는 그 ID 의 `generator` 칸을 고치되, 같은 ID 의 `description` 과 이 문서의 「지금 모형」 표도 같이 고쳐야 `cd assets && npm test` 가 초록이다. 그다음 `cd assets && npm run build` 로 다시 만든다(크기 맞춤·방향 정규화는 그대로 거친다). KayKit 무료판만 쓴다.

**`npm run build` 가 팩 받기에서 429 를 만나면** 다시 돌리거나 같은 이름의 zip 을 `assets/vendor/kaykit/<팩>.zip` 에 직접 받아 둔다(`pipeline/fetch-kaykit.mjs` 머리와 같은 길).

**같이 고칠 것: 설명 칸.** 모형을 바꾸면 `assets.yaml` 그 ID 의 `description`(예: 「1층 돌무더기」)도 새 모형에 맞게 고친다. `generator` 만 고치면 설명이 옛 모형을 말한 채 남는다. 시험은 `description` 이 비지 않았는지(`pipeline/catalog.mjs`)만 보고 말이 맞는지는 못 가리니, 사람이 이 칸을 본다.

**모형을 다시 만들면 dev 서버를 다시 띄운다.** 켜 둔 서버와 열어 둔 화면은 옛 모형을 쥐고 있어, 바꾼 모형이 보이지 않는다.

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

## 지금 쓰는 모형 (4–10층)

바닥·벽·벽 밑 바닥은 벽 칸·길 칸에, 소품은 벽 칸 위에, 장식 막힘 칸은 `P` 칸 위에 선다. 보스방은 각 층 장소 모형을 그대로 쓴다(보스 몬스터는 Skeletons 팩 `monster-skeleton`).

| 층 | 장소 | 칸 | ID | 지금 모형(팩) | 교체 후보 |
|---|---|---|---|---|---|
| 4 | 끝없는 회랑 | 바닥 | `corridor-floor` | `floor_tile_small` (Dungeon) | `floor_tile_large` (Dungeon) · 유료판·생성 모형 |
| 4 | 끝없는 회랑 | 벽 | `corridor-wall` | `wall_arched` (Dungeon) | `wall_archedwindow_open`(635삼각형), `wall_pillar` |
| 4 | 끝없는 회랑 | 벽 밑 바닥 | `corridor-base` | `floor_tile_large` (Dungeon) | 유료판·생성 모형 |
| 4 | 끝없는 회랑 | 소품 | `corridor-pillar` `corridor-torch` `corridor-banner` `corridor-shield` `corridor-candles` | `pillar_decorated` `torch_mounted` `banner_triple_red` `sword_shield_broken` `candle_triple` (Dungeon) | `pillar`(136삼각형), `banner_shield_red`(639삼각형), 조각상(무료판에 없음) |
| 4 | 끝없는 회랑 | 장식 막힘 칸 | `corridor-decor-barrier` `corridor-decor-stool` `corridor-decor-column` | `barrier_half` `stool` `barrier_colum_half` (Dungeon) | `barrier` `barrier_corner`, `chair` |
| 5 | 연금술 실험실 | 바닥 | `lab-floor` | `floor_tile_grate` (Dungeon) | `floor_tile_grate_open`, `floor_wood_large_dark` |
| 5 | 연금술 실험실 | 벽 | `lab-wall` | `wall_window_closed_scaffold` (Dungeon) | `wall_shelves`(1,582삼각형 — 합친 뒤 예산을 넘겨 쓰지 않음), `wall_window_open_scaffold` |
| 5 | 연금술 실험실 | 벽 밑 바닥 | `lab-base` | `floor_tile_large` (Dungeon) | 유료판·생성 모형 |
| 5 | 연금술 실험실 | 소품 | `lab-bottle-green` `lab-bottle-brown` `lab-bottle-labeled` `lab-shelf` `lab-table` | `bottle_A_green` `bottle_B_brown` `bottle_A_labeled_green` `shelf_small_candles` `table_medium_tablecloth` (Dungeon) | `table_medium_decorated_A`(1,186삼각형), `bottle_C_green`, 증류기·가마솥(무료판에 없음) — 생성 모형 |
| 5 | 연금술 실험실 | 장식 막힘 칸 | `lab-decor-barrel` `lab-decor-flasks` `lab-decor-box` | `barrel_large` `bottle_C_brown` `box_small` (Dungeon) | `keg_decorated`(2,058삼각형), `box_small_decorated`(928삼각형) |
| 6 | 주문서 도서관 | 바닥 | `library-floor` | `floor_wood_small_dark` (Dungeon) | `floor_wood_large`(밝은 나무) · 유료판·생성 모형 |
| 6 | 주문서 도서관 | 벽 | `library-wall` | `wall_window_closed` (Dungeon) | `wall_archedwindow_gated`, `wall_window_open` |
| 6 | 주문서 도서관 | 벽 밑 바닥 | `library-base` | `floor_wood_large_dark` (Dungeon) | `floor_wood_small_dark` · 유료판·생성 모형 |
| 6 | 주문서 도서관 | 소품 | `library-shelf` `library-books` `library-journal` `library-map` `library-lamp` | `shelf_B_large_decorated` `book_set` (Furniture Bits), `journal_open` `map_rolled` (RPG Tools Bits), `lamp_standing` (Furniture Bits) | `shelf_B_large_decorated`(482삼각형), `journal_closed`, `map`, `book_single` |
| 6 | 주문서 도서관 | 장식 막힘 칸 | `library-decor-books` `library-decor-table` `library-decor-stool` | `book_set` `table_low` `chair_stool_wood` (Furniture Bits) | `table_small`, `chair_stool` |
| 7 | 대장간 | 바닥 | `forge-floor` | `floor_dirt_large` (Dungeon) | `floor_dirt_small_A`~`D`, `floor_tile_large_rocks` · 유료판·생성 모형 |
| 7 | 대장간 | 벽 | `forge-wall` | `wall_window_open` (Dungeon) | `wall_window_open_scaffold`, `wall_half` |
| 7 | 대장간 | 벽 밑 바닥 | `forge-base` | `floor_tile_large` (Dungeon) | 유료판·생성 모형 |
| 7 | 대장간 | 소품 | `forge-anvil` `forge-hammer` `forge-tongs` `forge-grindstone` `forge-ingots` `forge-cog` | `anvil` `hammer` `tongs` `grindstone` (RPG Tools Bits), `Iron_Bars_Stack_Small` `Parts_Cog` (Resource Bits) | `axe`, `saw`, `Iron_Bars_Stack_Medium`(1,296삼각형), 용광로·불(무료판에 없음) — 생성 모형 |
| 7 | 대장간 | 장식 막힘 칸 | `forge-decor-bucket` `forge-decor-nuggets` `forge-decor-bricks` | `bucket_metal` (RPG Tools Bits), `Iron_Nuggets` `Stone_Bricks_Stack_Small` (Resource Bits) | `Iron_Bars_Stack_Small`(648삼각형), `Wood_Log_B` |
| 8 | 보물 창고 | 바닥 | `treasury-floor` | `floor_tile_large` (Dungeon) | `floor_tile_small_decorated`(390삼각형) · 유료판·생성 모형 |
| 8 | 보물 창고 | 벽 | `treasury-wall` | `wall_pillar` (Dungeon) | `wall_doorway_sides`, `wall_cracked`(2,010삼각형 — 쓰지 않음) |
| 8 | 보물 창고 | 소품 | `treasury-trunk` `treasury-coins` `treasury-gold` `treasury-keys` `treasury-shield` | `trunk_large_A` `coin_stack_small` (Dungeon), `Gold_Bars_Stack_Small` (Resource Bits), `keyring_hanging` `sword_shield_gold` (Dungeon) | `chest_gold`(1,568삼각형 — 진짜 상자와 헷갈려 쓰지 않음), `coin_stack_large`(1,776삼각형), `Gold_Bars_Stack_Large`(5,184삼각형), 보석(무료판에 없음) |
| 8 | 보물 창고 | 장식 막힘 칸 | `treasury-decor-coins` `treasury-decor-box` `treasury-decor-nuggets` | `coin_stack_medium` `box_small_decorated` (Dungeon), `Gold_Nuggets` (Resource Bits) | `coin_stack_small`, `Gold_Bars_Stack_Small` |
| 9 | 함정 기계실 | 바닥 | `trap-floor` | `floor_tile_big_grate` (Dungeon) | `floor_tile_extralarge_grates`(772삼각형), `floor_tile_grate` · 유료판·생성 모형 |
| 9 | 함정 기계실 | 벽 | `trap-wall` | `wall_gated` (Dungeon) | `wall_scaffold`, `wall_open_scaffold` |
| 9 | 함정 기계실 | 벽 밑 바닥 | `trap-base` | `floor_tile_large` (Dungeon) | 유료판·생성 모형 |
| 9 | 함정 기계실 | 소품 | `trap-cog` `trap-spikes` `trap-wrench` `trap-barrier` `trap-jerrycan` | `Parts_Cog` (Resource Bits), `floor_tile_big_spikes` (Dungeon), `wrench_A` (RPG Tools Bits), `barrier_column` (Dungeon), `Fuel_B_Jerrycan` (Resource Bits) | `Parts_Pile_Medium`(1,556삼각형), `screwdriver_A_long`, `Fuel_A_Barrel`, 톱니 장치·레버(무료판에 없음) — 생성 모형 |
| 9 | 함정 기계실 | 장식 막힘 칸 | `trap-decor-cog` `trap-decor-barrier` `trap-decor-barrel` | `Parts_Cog` (Resource Bits), `barrier_half` (Dungeon), `Fuel_B_Barrel` (Resource Bits) | `Parts_Pile_Small`(1,148삼각형), `barrier` |
| 10 | 골렘 공방 | 바닥 | `golem-floor` | `floor_tile_large_rocks` (Dungeon) | `floor_tile_large` · 유료판·생성 모형 |
| 10 | 골렘 공방 | 벽 | `golem-wall` | `wall_sloped` (Dungeon) | `wall_half_endcap_sloped`, `wall_pillar` |
| 10 | 골렘 공방 | 벽 밑 바닥 | `golem-base` | `floor_tile_large` (Dungeon) | 유료판·생성 모형 |
| 10 | 골렘 공방 | 소품 | `golem-chisel` `golem-mallet` `golem-blueprint` `golem-bricks` `golem-chunks` `golem-pickaxe` | `chisel` `mallet` `blueprint_stacked` (RPG Tools Bits), `Stone_Bricks_Stack_Medium` `Stone_Chunks_Small` (Resource Bits), `pickaxe` (RPG Tools Bits) | `blueprint`, `hammer`, `Stone_Brick`, `Stone_Chunks_Large`(1,578삼각형), 골렘(무료판에 없음) — 생성 모형 |
| 10 | 골렘 공방 | 장식 막힘 칸 | `golem-decor-chunks` `golem-decor-bricks` `golem-decor-bucket` | `Stone_Chunks_Small` `Stone_Bricks_Stack_Small` (Resource Bits), `bucket_metal` (RPG Tools Bits) | `Stone_Chunks_Large`, `Stone_Bricks_Stack_Large`(1,444삼각형) |

## 무료판에 없어 비는 곳

- 2층: 동굴 벽·종유석 같은 동굴 조각
- 5층: 연금술 소품
- 7층: 용광로
- 8층: 금·보석 장식 중 보석
- 9층: 톱니 장치·레버 함정
- 10층: 골렘
