package kr.sandcorp.dungeon.backend.dex;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.Stars;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class DexRepository {
    /** 열린 카드: id 와 열린 때(ISO-8601). */
    public record Found(String cardId, String foundAt) {}

    private final JdbcClient jdbc;
    private final DexCards cards;
    private final ProgressRepository progress;

    DexRepository(JdbcClient jdbc, DexCards cards, ProgressRepository progress) {
        this.jdbc = jdbc;
        this.cards = cards;
        this.progress = progress;
    }

    /**
     * 이 학생이 받은 별로 열려야 할 카드를 적는다(이미 열린 카드는 그대로, 열린 때도 안 바뀐다). 제출을 저장한 뒤와 도감을 읽을 때 부른다 —
     * 도감이 생기기 전에 받은 별도 이때 카드가 된다. 별은 늘기만 하므로 한 번 열린 카드는 닫히지 않는다.
     */
    public void sync(long userId) {
        Map<String, Stars> stars = progress.starsFor(userId);
        String now = Instant.now().toString();
        for (DexCards.Card c : cards.all()) {
            Stars s = stars.get(c.levelId());
            if (s == null || !has(s, c.star())) continue;
            jdbc.sql("INSERT OR IGNORE INTO student_dex (user_id, card_id, found_at) VALUES (:u, :c, :now)")
                    .param("u", userId)
                    .param("c", c.id())
                    .param("now", now)
                    .update();
        }
    }

    public List<Found> found(long userId) {
        return jdbc.sql("SELECT card_id, found_at FROM student_dex WHERE user_id = :u ORDER BY found_at, card_id")
                .param("u", userId)
                .query((rs, n) -> new Found(rs.getString("card_id"), rs.getString("found_at")))
                .list();
    }

    private static boolean has(Stars s, String star) {
        return switch (star) {
            case "escape" -> s.escape();
            case "treasure" -> s.treasure();
            default -> s.code();
        };
    }
}
