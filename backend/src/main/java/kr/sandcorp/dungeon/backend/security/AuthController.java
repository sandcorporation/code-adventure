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
import org.springframework.http.ResponseEntity;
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
    private final int deviceRevokeAfter;
    private final DeviceCookies devices;
    private final ClientAddress addresses;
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
            @Value("${dungeon.security.login.device-revoke-after}") int deviceRevokeAfter,
            DeviceCookies devices,
            ClientAddress addresses) {
        this.authentication = authentication;
        this.academies = academies;
        this.accounts = accounts;
        this.maxFailures = maxFailures;
        this.lockDuration = lockDuration;
        this.staffDelayStep = staffDelayStep;
        this.staffDelayMax = staffDelayMax;
        this.staffNewDeviceDelayMax = staffNewDeviceDelayMax;
        this.deviceRevokeAfter = deviceRevokeAfter;
        this.devices = devices;
        this.addresses = addresses;
    }

    @PostMapping("/api/auth/login")
    AccountView login(
            @RequestBody @jakarta.validation.Valid LoginRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        // 계정 기준으로 센다(학원 PC 여럿이 한 주소를 쓴다). 없는 아이디는 셀 계정이 없다.
        // 시도를 먼저 세고(한 문장, 원자적) 그 값으로 거절한다 — 한꺼번에 보내도 비밀번호를 검사받는 횟수가 한도를 넘지 못한다.
        // 강사·관리자는 계정 × 칸으로 센다: 그 계정으로 로그인에 성공한 브라우저의 서명 쿠키가 맞고 철회되지 않았으면 그 기기 칸,
        // 아니면 「처음 보는 기기」 칸 — 원격 주소별이라 학생 PC 하나가 아이디를 두드려도 막히는 것은 그 PC 주소의 칸뿐이다.
        Optional<AccountRow> account = accounts.findByUsername(body.username());
        long now = System.currentTimeMillis();
        String knownDevice = ""; // 기억하는 기기 번호(없으면 빈 값)
        String slot = ""; // 이 시도가 세어지는 칸
        int attempts = 0;
        if (account.isPresent()) {
            AccountRow row = account.get();
            boolean student = row.role() == Role.STUDENT;
            if (!student) {
                knownDevice = devices.verify(request, row).filter(id -> !accounts.deviceRevoked(row.id(), id)).orElse("");
                slot = knownDevice.isEmpty() ? addresses.newDeviceSlot(request) : knownDevice;
            }
            var attempt = student
                    ? accounts.beginStudentLoginAttempt(row.id(), maxFailures, now, now + lockDuration.toMillis())
                    : accounts.beginStaffLoginAttempt(
                            row.id(), slot, maxFailures, now, staffDelayStep.toMillis(),
                            (knownDevice.isEmpty() ? staffNewDeviceDelayMax : staffDelayMax).toMillis());
            if (attempt.isEmpty()) {
                // 학생은 잠금이 풀릴 때까지, 강사·관리자는 그 칸의 다음 시도 허용 시각까지: 비밀번호를 검사하지 않고 거절한다.
                // 강사·관리자는 막지 않고 시도 사이 간격만 늘린다(학생이 틀린 비밀번호로 수업 내내 못 들어가게 할 수 없게).
                // 어느 쪽이든 남은 시간을 Retry-After 로 알린다 — 화면이 설정(lock-duration)을 글로 박아 두지 않고 이 값을 읽는다.
                long retryMs = (student ? accounts.lockedUntil(row.id(), now) : accounts.nextLoginAt(row.id(), slot, now)).orElse(now) - now;
                response.setHeader("Retry-After", Long.toString(Math.max(1, (retryMs + 999) / 1000)));
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "로그인이 잠시 막혔다. 잠시 뒤에 다시 하거나 관리자에게 알려라");
            }
            attempts = attempt.getAsInt();
        }
        Authentication result;
        try {
            result = authentication.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
        } catch (BadCredentialsException e) {
            revokeIfBruteForced(account, knownDevice, attempts, response);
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
                accounts.clearStaffDevice(row.id(), slot);
                // 이 브라우저를 기억한다: 새 기기면 새 번호, 아는 기기면 같은 번호로 기간만 늘린다.
                response.addHeader(HttpHeaders.SET_COOKIE, devices.issue(row, knownDevice).toString());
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

    /** 기기 칸에서 기준을 넘게 틀렸다: 그 쿠키는 이미 비밀번호를 대입하는 데 쓰이고 있을 수 있다 — 철회해 처음 보는 기기(주소 칸)로 돌린다. */
    private void revokeIfBruteForced(Optional<AccountRow> account, String knownDevice, int attempts, HttpServletResponse response) {
        if (account.isEmpty() || knownDevice.isEmpty() || attempts <= deviceRevokeAfter) return;
        long id = account.get().id();
        accounts.revokeDevice(id, knownDevice);
        accounts.clearStaffDevice(id, knownDevice);
        response.addHeader(HttpHeaders.SET_COOKIE, devices.clear().toString());
    }

    @GetMapping("/api/me")
    AccountView me(@AuthenticationPrincipal AccountPrincipal me) {
        return me.view();
    }

    /**
     * 로그인했는지 조용히 묻는다: 로그인해 있으면 `/api/me` 와 같은 계정, 아니면 204. 화면이 처음 열릴 때 로그인 전이 정상인데
     * `/api/me` 의 401 은 브라우저 콘솔에 오류로 남아서 따로 둔다.
     */
    @GetMapping("/api/session")
    ResponseEntity<AccountView> session(@AuthenticationPrincipal AccountPrincipal me) {
        return me == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(me.view());
    }

    @GetMapping("/api/academy")
    AcademyView academy(@AuthenticationPrincipal AccountPrincipal me) {
        return academies.findById(me.academyId()).orElseThrow(() -> ApiException.notFound("학원"));
    }
}
