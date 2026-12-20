package kr.sandcorp.dungeon.backend.db;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * SQLite 파일 하나(`<data-dir>/dungeon.db`). 외래 키·WAL·잠금 대기를 연결마다 켠다.
 * 트랜잭션은 시작할 때 쓰기 잠금을 잡는다(`transaction_mode=IMMEDIATE`): 읽은 뒤 쓰는 트랜잭션 둘이 겹치면 늦은 쪽이
 * 잠금 대기(`busy_timeout`)도 없이 SQLITE_BUSY_SNAPSHOT 으로 곧장 500 이 되기 때문이다(계정 만들기 둘이 동시에 오면 재현).
 */
@Configuration
class DataSourceConfig {

    @Bean(destroyMethod = "close")
    DataSource dataSource(@Value("${dungeon.data-dir}") String dataDir) throws IOException {
        Path dir = Path.of(dataDir).toAbsolutePath();
        Files.createDirectories(dir);
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl("jdbc:sqlite:" + dir.resolve("dungeon.db") + "?foreign_keys=on&journal_mode=WAL&busy_timeout=5000&transaction_mode=IMMEDIATE");
        config.setMaximumPoolSize(4);
        return new HikariDataSource(config);
    }
}
