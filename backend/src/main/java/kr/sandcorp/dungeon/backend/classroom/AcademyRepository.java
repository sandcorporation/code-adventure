package kr.sandcorp.dungeon.backend.classroom;

import java.time.Instant;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class AcademyRepository {
    public record AcademyView(long id, String name) {}

    private final JdbcClient jdbc;

    AcademyRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<AcademyView> findById(long id) {
        return jdbc.sql("SELECT id, name FROM academy WHERE id = :id")
                .param("id", id)
                .query((rs, n) -> new AcademyView(rs.getLong("id"), rs.getString("name")))
                .optional();
    }

    public long insert(String name) {
        var keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO academy (name, created_at) VALUES (:n, :t)")
                .param("n", name)
                .param("t", Instant.now().toString())
                .update(keys);
        return keys.getKey().longValue();
    }
}
