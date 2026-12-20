package kr.sandcorp.dungeon.backend.look;

import java.time.Instant;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class LookRepository {
    /** 고른 모양: 칸(투구·망토·색)마다 값 id 하나. */
    public record Look(String helmet, String cape, String color) {}

    private final JdbcClient jdbc;

    LookRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Look> find(long userId) {
        return jdbc.sql("SELECT helmet, cape, color FROM student_look WHERE user_id = :u")
                .param("u", userId)
                .query((rs, n) -> new Look(rs.getString("helmet"), rs.getString("cape"), rs.getString("color")))
                .optional();
    }

    public void save(long userId, Look look) {
        jdbc.sql("""
                        INSERT INTO student_look (user_id, helmet, cape, color, updated_at) VALUES (:u, :h, :c, :k, :now)
                        ON CONFLICT (user_id) DO UPDATE SET helmet = :h, cape = :c, color = :k, updated_at = :now
                        """)
                .param("u", userId)
                .param("h", look.helmet())
                .param("c", look.cape())
                .param("k", look.color())
                .param("now", Instant.now().toString())
                .update();
    }

    /** 모은 별 수(탈출·보물·코드 별을 센다). 꾸미기 문턱이 이 값을 본다. 별은 쓰지 않는다. */
    public int totalStars(long userId) {
        return jdbc.sql("SELECT COALESCE(SUM(star_escape + star_treasure + star_code), 0) FROM level_progress WHERE user_id = :u")
                .param("u", userId)
                .query(Integer.class)
                .single();
    }
}
