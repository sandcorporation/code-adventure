-- 반마다 기능 켜고 끄기. 행이 없는 반은 기본값(소리 켬, 칸 넷 꺼짐)으로 읽는다.
-- slot_1~4 는 묶음 3 기능의 자리: 이름은 그 기능이 정해지면 붙이고, 그때까지 꺼 둔다.
CREATE TABLE classroom_setting (
    classroom_id INTEGER PRIMARY KEY REFERENCES classroom (id) ON DELETE CASCADE,
    sound        INTEGER NOT NULL DEFAULT 1 CHECK (sound IN (0, 1)),
    slot_1       INTEGER NOT NULL DEFAULT 0 CHECK (slot_1 IN (0, 1)),
    slot_2       INTEGER NOT NULL DEFAULT 0 CHECK (slot_2 IN (0, 1)),
    slot_3       INTEGER NOT NULL DEFAULT 0 CHECK (slot_3 IN (0, 1)),
    slot_4       INTEGER NOT NULL DEFAULT 0 CHECK (slot_4 IN (0, 1)),
    updated_at   TEXT    NOT NULL
);
