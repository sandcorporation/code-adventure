package kr.sandcorp.dungeon.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BackendApplication {
    public static void main(String[] args) throws Exception {
        // `java -jar app.jar backup <파일|->`: 서버를 띄우지 않고 실행 중인 서버의 DB 에서 일관된 백업을 뜬다(docs/install.md).
        if (args.length > 0 && args[0].equals("backup")) {
            kr.sandcorp.dungeon.backend.db.DbBackup.run(java.util.Arrays.copyOfRange(args, 1, args.length), System.getenv().getOrDefault("DUNGEON_DATA_DIR", "./data"));
            return;
        }
        // `java -jar app.jar unlock <아이디>`: 서버 셸에서 그 계정의 로그인 제한을 푼다(관리자가 묶였을 때, docs/install.md).
        if (args.length > 0 && args[0].equals("unlock")) {
            boolean done = kr.sandcorp.dungeon.backend.db.LoginUnlock.run(java.util.Arrays.copyOfRange(args, 1, args.length), System.getenv().getOrDefault("DUNGEON_DATA_DIR", "./data"));
            if (!done) System.exit(1);
            return;
        }
        SpringApplication.run(BackendApplication.class, args);
    }
}
