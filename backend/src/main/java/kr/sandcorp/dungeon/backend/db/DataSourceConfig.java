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

/** SQLite 파일 하나(`<data-dir>/dungeon.db`). 외래 키·WAL·잠금 대기를 연결마다 켠다. */
@Configuration
class DataSourceConfig {

    @Bean(destroyMethod = "close")
    DataSource dataSource(@Value("${dungeon.data-dir}") String dataDir) throws IOException {
        Path dir = Path.of(dataDir).toAbsolutePath();
        Files.createDirectories(dir);
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl("jdbc:sqlite:" + dir.resolve("dungeon.db") + "?foreign_keys=on&journal_mode=WAL&busy_timeout=5000");
        config.setMaximumPoolSize(4);
        return new HikariDataSource(config);
    }
}
