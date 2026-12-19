package kr.sandcorp.dungeon.backend.account;

import kr.sandcorp.dungeon.backend.classroom.AcademyRepository;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 설치 때 정한 값으로 첫 학원과 학원 관리자를 만든다. 관리자가 이미 있으면 아무것도 하지 않는다.
 * 비밀번호의 기본값은 없다: 값이 비어 있으면 만들지 않고 알린다.
 *
 * <p>복구: {@code DUNGEON_ADMIN_RESET=true} 이면 아이디가 {@code DUNGEON_ADMIN_USERNAME} 인 학원 관리자의 비밀번호를
 * {@code DUNGEON_ADMIN_PASSWORD} 로 다시 정하고 로그인 잠금·틀린 횟수를 지운다(서버를 만질 수 있는 사람만 하는 일).
 * 그 아이디가 학원 관리자가 아니면 아무것도 바꾸지 않고 뜨지 않는다.
 */
@Component
class BootstrapAdmin implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(BootstrapAdmin.class);

    private final AccountRepository accounts;
    private final AcademyRepository academies;
    private final PasswordEncoder encoder;
    private final String academyName;
    private final String username;
    private final String password;
    private final String displayName;
    private final boolean reset;

    BootstrapAdmin(
            AccountRepository accounts,
            AcademyRepository academies,
            PasswordEncoder encoder,
            @Value("${dungeon.bootstrap.academy-name:}") String academyName,
            @Value("${dungeon.bootstrap.admin-username:}") String username,
            @Value("${dungeon.bootstrap.admin-password:}") String password,
            @Value("${dungeon.bootstrap.admin-display-name:}") String displayName,
            @Value("${dungeon.bootstrap.admin-reset:false}") Boolean reset) {
        this.accounts = accounts;
        this.academies = academies;
        this.encoder = encoder;
        this.academyName = academyName;
        this.username = username;
        this.password = password;
        this.displayName = displayName;
        this.reset = Boolean.TRUE.equals(reset); // 환경 변수가 빈 문자열이면 null
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (reset) {
            resetAdmin();
            return;
        }
        if (accounts.anyAdmin()) return;
        boolean hasUser = !username.isBlank();
        boolean hasPassword = !password.isBlank();
        if (!hasUser && !hasPassword) {
            log.warn("학원 관리자 계정이 없다. DUNGEON_ADMIN_USERNAME 과 DUNGEON_ADMIN_PASSWORD 를 정해 다시 띄운다(docs/install.md).");
            return;
        }
        if (hasUser != hasPassword) {
            throw new IllegalStateException("DUNGEON_ADMIN_USERNAME 과 DUNGEON_ADMIN_PASSWORD 는 함께 정해야 한다");
        }
        try {
            PasswordPolicy.checkUsername(username);
            PasswordPolicy.checkPassword(password);
        } catch (ApiException e) {
            throw new IllegalStateException("첫 관리자 설정이 올바르지 않다: " + e.getMessage());
        }
        long academyId = academies.insert(academyName.isBlank() ? "학원" : academyName);
        accounts.insert(academyId, username, encoder.encode(password), displayName.isBlank() ? username : displayName, Role.ACADEMY_ADMIN);
        log.info("첫 학원 관리자 '{}' 를 만들었다.", username);
    }

    private void resetAdmin() {
        if (username.isBlank() || password.isBlank()) {
            throw new IllegalStateException("DUNGEON_ADMIN_RESET 에는 DUNGEON_ADMIN_USERNAME 과 DUNGEON_ADMIN_PASSWORD 가 함께 필요하다");
        }
        try {
            PasswordPolicy.checkPassword(password);
        } catch (ApiException e) {
            throw new IllegalStateException("관리자 비밀번호 다시 정하기가 올바르지 않다: " + e.getMessage());
        }
        AccountRow admin = accounts.findByUsername(username)
                .filter(a -> a.role() == Role.ACADEMY_ADMIN)
                .orElseThrow(() -> new IllegalStateException("DUNGEON_ADMIN_RESET: 아이디 '" + username + "' 인 학원 관리자가 없다"));
        accounts.setPasswordHash(admin.id(), encoder.encode(password));
        accounts.clearLoginFailures(admin.id());
        log.warn("학원 관리자 '{}' 의 비밀번호를 다시 정하고 잠금을 풀었다. DUNGEON_ADMIN_RESET 과 비밀번호 줄을 .env 에서 지운다.", username);
    }
}
