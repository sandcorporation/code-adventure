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
import org.springframework.http.HttpHeaders;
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
    private final Duration staffNewDeviceDelayMax;
    private final DeviceCookies devices;
    private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

    AuthController(
            AuthenticationManager authentication,
            AcademyRepository academies,
            AccountRepository accounts,
            @Value("${dungeon.security.login.max-failures}") int maxFailures,
            @Value("${dungeon.security.login.lock-duration}") Duration lockDuration,
            @Value("${dungeon.security.login.staff-delay-step}") Duration staffDelayStep,
            @Value("${dungeon.security.login.staff-delay-max}") Duration staffDelayMax,
            @Value("${dungeon.security.login.staff-new-device-delay-max}") Duration staffNewDeviceDelayMax,
            DeviceCookies devices) {
        this.authentication = authentication;
        this.academies = academies;
        this.accounts = accounts;
        this.maxFailures = maxFailures;
        this.lockDuration = lockDuration;
        this.staffDelayStep = staffDelayStep;
        this.staffDelayMax = staffDelayMax;
        this.staffNewDeviceDelayMax = staffNewDeviceDelayMax;
        this.devices = devices;
    }

    @PostMapping("/api/auth/login")
    AccountView login(
            @RequestBody @jakarta.validation.Valid LoginRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        // 계정 기준으로 센다(학원 PC 여럿이 한 주소를 쓴다). 없는 아이디는 셀 계정이 없다.
        // 시도를 먼저 세고(한 문장, 원자적) 그 값으로 거절한다 — 한꺼번에 보내도 비밀번호를 검사받는 횟수가 한도를 넘지 못한다.
        // 강사·관리자는 계정 × 기기로 센다: 그 계정으로 로그인에 성공한 브라우저의 서명 쿠키가 맞으면 그 기기 칸, 아니면 누구나 두드릴 수 있는
        // 「처음 보는 기기」 칸을 쓴다 — 학생이 아이디를 두드려도 막히는 것은 그 칸뿐이라 쿠키 있는 강사 브라우저는 들어간다.
        Optional<AccountRow> account = accounts.findByUsername(body.username());
        long now = System.currentTimeMillis();
        String device = DeviceCookies.NEW_DEVICE;
        if (account.isPresent()) {
            AccountRow row = account.get();
            boolean student = row.role() == Role.STUDENT;
            if (!student) device = devices.verify(request, row).orElse(DeviceCookies.NEW_DEVICE);
            var attempt = student
                    ? accounts.beginStudentLoginAttempt(row.id(), maxFailures, now, now + lockDuration.toMillis())
                    : accounts.beginStaffLoginAttempt(
                            row.id(), device, maxFailures, now, staffDelayStep.toMillis(),
                            (device.isEmpty() ? staffNewDeviceDelayMax : staffDelayMax).toMillis());
            if (attempt.isEmpty()) {
                // 학생은 잠금이 풀릴 때까지, 강사·관리자는 그 기기 칸의 다음 시도 허용 시각까지: 비밀번호를 검사하지 않고 거절한다.
                // 강사·관리자는 막지 않고 시도 사이 간격만 늘린다(학생이 틀린 비밀번호로 수업 내내 못 들어가게 할 수 없게).
                if (!student) {
                    long retryMs = accounts.nextLoginAt(row.id(), device, now).orElse(now) - now;
                    response.setHeader("Retry-After", Long.toString(Math.max(1, (retryMs + 999) / 1000)));
                }
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "로그인이 잠시 막혔다. 잠시 뒤에 다시 하거나 관리자에게 알려라");
            }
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
        if (account.isPresent()) {
            AccountRow row = account.get();
            if (row.role() == Role.STUDENT) {
                accounts.clearLoginFailures(row.id());
            } else {
                accounts.clearStaffDevice(row.id(), device);
                // 이 브라우저를 기억한다: 새 기기면 새 번호, 아는 기기면 같은 번호로 기간만 늘린다.
                response.addHeader(HttpHeaders.SET_COOKIE, devices.issue(row, device).toString());
            }
        }
        // 로그인 전에 쥐고 있던 세션 아이디를 버린다(세션 고정 공격 방지).
        if (request.getSession(false) != null) request.changeSessionId();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(result);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return ((AccountPrincipal) result.getPrincipal()).view();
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
