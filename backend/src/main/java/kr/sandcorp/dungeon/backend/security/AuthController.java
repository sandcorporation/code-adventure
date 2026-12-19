package kr.sandcorp.dungeon.backend.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import java.util.Optional;
import kr.sandcorp.dungeon.backend.account.AccountRepository;
import kr.sandcorp.dungeon.backend.account.AccountRow;
import kr.sandcorp.dungeon.backend.account.AccountView;
import kr.sandcorp.dungeon.backend.account.Role;
import kr.sandcorp.dungeon.backend.classroom.AcademyRepository;
import kr.sandcorp.dungeon.backend.classroom.AcademyRepository.AcademyView;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AuthController {
    record LoginRequest(@NotBlank String username, @NotBlank String password) {}

    private final AuthenticationManager authentication;
    private final AcademyRepository academies;
    private final AccountRepository accounts;
    private final int maxFailures;
    private final Duration lockDuration;
    private final Duration staffDelayStep;
    private final Duration staffDelayMax;
    /** 늦추는 동안 서버 스레드를 묶는 수를 막는다. 자리가 없으면 늦추지 않고 바로 검사한다(막지는 않는다). */
    private final java.util.concurrent.Semaphore delaySlots = new java.util.concurrent.Semaphore(16);
    private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

    AuthController(
            AuthenticationManager authentication,
            AcademyRepository academies,
            AccountRepository accounts,
            @Value("${dungeon.security.login.max-failures}") int maxFailures,
            @Value("${dungeon.security.login.lock-duration}") Duration lockDuration,
            @Value("${dungeon.security.login.staff-delay-step}") Duration staffDelayStep,
            @Value("${dungeon.security.login.staff-delay-max}") Duration staffDelayMax) {
        this.authentication = authentication;
        this.academies = academies;
        this.accounts = accounts;
        this.maxFailures = maxFailures;
        this.lockDuration = lockDuration;
        this.staffDelayStep = staffDelayStep;
        this.staffDelayMax = staffDelayMax;
    }

    @PostMapping("/api/auth/login")
    AccountView login(
            @RequestBody @jakarta.validation.Valid LoginRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        // 계정 기준으로만 센다(학원 PC 여럿이 한 주소를 쓴다). 없는 아이디는 셀 계정이 없다.
        // 시도를 먼저 세고(한 문장, 원자적) 그 값으로 거절한다 — 한꺼번에 보내도 비밀번호를 검사받는 횟수가 한도를 넘지 못한다.
        Optional<AccountRow> account = accounts.findByUsername(body.username());
        long now = System.currentTimeMillis();
        if (account.isPresent()) {
            var attempt = accounts.beginLoginAttempt(account.get().id(), maxFailures, now, now + lockDuration.toMillis());
            if (attempt.isEmpty()) {
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "로그인이 잠시 막혔다. 잠시 뒤에 다시 하거나 관리자에게 알려라");
            }
            // 강사·관리자는 막지 않고 한도를 넘긴 시도부터 점점 늦춘다(학생이 틀린 비밀번호로 수업 내내 못 들어가게 할 수 없게).
            if (account.get().role() != Role.STUDENT && attempt.getAsInt() > maxFailures) delay(attempt.getAsInt() - maxFailures);
        }
        Authentication result;
        try {
            result = authentication.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
        } catch (BadCredentialsException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "아이디나 비밀번호가 맞지 않다");
        } catch (AuthenticationServiceException e) {
            throw e;
        } catch (AuthenticationException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "아이디나 비밀번호가 맞지 않다");
        }
        account.ifPresent(a -> accounts.clearLoginFailures(a.id()));
        // 로그인 전에 쥐고 있던 세션 아이디를 버린다(세션 고정 공격 방지).
        if (request.getSession(false) != null) request.changeSessionId();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(result);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return ((AccountPrincipal) result.getPrincipal()).view();
    }

    private void delay(int over) {
        long ms = Math.min(staffDelayMax.toMillis(), staffDelayStep.toMillis() << Math.min(over - 1, 20));
        if (ms <= 0 || !delaySlots.tryAcquire()) return;
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            delaySlots.release();
        }
    }

    @GetMapping("/api/me")
    AccountView me(@AuthenticationPrincipal AccountPrincipal me) {
        return me.view();
    }

    @GetMapping("/api/academy")
    AcademyView academy(@AuthenticationPrincipal AccountPrincipal me) {
        return academies.findById(me.academyId()).orElseThrow(() -> ApiException.notFound("학원"));
    }
}
