package kr.sandcorp.dungeon.backend.classroom;

import java.time.Instant;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 반 설정(기능 켜고 끄기). 행이 없는 반은 {@link ClassSettings#DEFAULT}. */
@Repository
public class ClassroomSettingRepository {
    /** 반 하나의 설정. {@code slotN} 은 묶음 3 기능의 자리(아직 이름 없음, 기본 꺼짐). */
    public record ClassSettings(boolean sound, boolean slot1, boolean slot2, boolean slot3, boolean slot4) {
        public static final ClassSettings DEFAULT = new ClassSettings(true, false, false, false, false);
    }

    /** 바꿀 칸만 채운다(null 은 그대로 둔다). */
    public record Patch(Boolean sound, Boolean slot1, Boolean slot2, Boolean slot3, Boolean slot4) {
        ClassSettings applyTo(ClassSettings s) {
            return new ClassSettings(
                    sound != null ? sound : s.sound(),
                    slot1 != null ? slot1 : s.slot1(),
                    slot2 != null ? slot2 : s.slot2(),
                    slot3 != null ? slot3 : s.slot3(),
                    slot4 != null ? slot4 : s.slot4());
        }
    }

    private final JdbcClient jdbc;

    ClassroomSettingRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public ClassSettings find(long classroomId) {
        return jdbc.sql("SELECT sound, slot_1, slot_2, slot_3, slot_4 FROM classroom_setting WHERE classroom_id = :c")
                .param("c", classroomId)
                .query((rs, n) -> new ClassSettings(
                        rs.getInt("sound") == 1, rs.getInt("slot_1") == 1, rs.getInt("slot_2") == 1, rs.getInt("slot_3") == 1, rs.getInt("slot_4") == 1))
                .optional()
                .orElse(ClassSettings.DEFAULT);
    }

    /** 읽고 합쳐 쓰는 한 걸음. 반환은 바뀐 뒤의 설정. */
    public ClassSettings update(long classroomId, Patch patch) {
        ClassSettings next = patch.applyTo(find(classroomId));
        jdbc.sql("INSERT INTO classroom_setting (classroom_id, sound, slot_1, slot_2, slot_3, slot_4, updated_at)"
                        + " VALUES (:c, :s, :a, :b, :d, :e, :t)"
                        + " ON CONFLICT (classroom_id) DO UPDATE SET sound = :s, slot_1 = :a, slot_2 = :b, slot_3 = :d, slot_4 = :e, updated_at = :t")
                .param("c", classroomId)
                .param("s", next.sound() ? 1 : 0)
                .param("a", next.slot1() ? 1 : 0)
                .param("b", next.slot2() ? 1 : 0)
                .param("d", next.slot3() ? 1 : 0)
                .param("e", next.slot4() ? 1 : 0)
                .param("t", Instant.now().toString())
                .update();
        return next;
    }

    /**
     * 이 사람이 속한 반 중 소리를 끈 반이 하나라도 있으면 false. 반이 없거나 행이 없으면(기본) true.
     * 여러 반에 든 학생은 한 반이라도 껐으면 조용하다.
     */
    public boolean soundAllowed(long userId) {
        return jdbc.sql("SELECT COUNT(*) FROM classroom_member m JOIN classroom_setting s ON s.classroom_id = m.classroom_id"
                                + " WHERE m.user_id = :u AND s.sound = 0")
                        .param("u", userId)
                        .query(Long.class)
                        .single()
                == 0;
    }
}
