package kr.sandcorp.dungeon.backend.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import kr.sandcorp.dungeon.backend.classroom.ClassroomRepository;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import kr.sandcorp.dungeon.backend.security.SessionRenewer;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 학원 관리자만: 자기 학원의 계정을 만들고 관리한다. 다른 학원의 계정은 없는 것으로 답한다. */
@RestController
@RequestMapping("/api/accounts")
@PreAuthorize("hasRole('ACADEMY_ADMIN')")
class AccountController {
    record CreateRequest(
            @NotBlank String username,
            @NotBlank String password,
            @NotBlank String displayName,
            @NotNull Role role,
            List<Long> classroomIds) {}

    record UpdateRequest(String displayName, Boolean active) {}

    record PasswordRequest(@NotBlank String password) {}

    private final AccountRepository accounts;
    private final ClassroomRepository classrooms;
    private final PasswordEncoder encoder;
    private final SessionRenewer sessions;

    AccountController(
            AccountRepository accounts, ClassroomRepository classrooms, PasswordEncoder encoder, SessionRenewer sessions) {
        this.accounts = accounts;
        this.classrooms = classrooms;
        this.encoder = encoder;
        this.sessions = sessions;
    }

    @GetMapping
    List<AccountView> list(@AuthenticationPrincipal AccountPrincipal me, @RequestParam(required = false) Role role) {
        return accounts.listByAcademy(me.academyId(), role).stream().map(this::adminView).toList();
    }

    @GetMapping("/{id}")
    AccountView get(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long id) {
        return adminView(own(me, id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    AccountView create(@AuthenticationPrincipal AccountPrincipal me, @RequestBody @Valid CreateRequest body) {
        PasswordPolicy.checkUsername(body.username());
        PasswordPolicy.checkPassword(body.password());
        if (accounts.findByUsername(body.username()).isPresent()) {
            throw ApiException.conflict("이미 있는 아이디다");
        }
        List<Long> classroomIds = body.classroomIds() == null ? List.of() : body.classroomIds();
        for (long classroomId : classroomIds) {
            classrooms.findById(classroomId)
                    .filter(c -> c.academyId() == me.academyId())
                    .orElseThrow(() -> ApiException.notFound("반"));
        }
        long id = accounts.insert(
                me.academyId(), body.username(), encoder.encode(body.password()), body.displayName().strip(), body.role());
        for (long classroomId : classroomIds) classrooms.addMember(classroomId, id);
        return accounts.findById(id).orElseThrow().view();
    }

    @PatchMapping("/{id}")
    @Transactional
    AccountView update(
            @AuthenticationPrincipal AccountPrincipal me, @PathVariable long id, @RequestBody UpdateRequest body) {
        AccountRow target = own(me, id);
        if (body.active() != null) {
            if (!body.active() && target.id() == me.id()) {
                throw ApiException.conflict("자기 계정은 끌 수 없다");
            }
            accounts.setActive(id, body.active());
        }
        if (body.displayName() != null) {
            if (body.displayName().isBlank()) throw ApiException.badRequest("이름이 비어 있다");
            accounts.setDisplayName(id, body.displayName().strip());
        }
        return adminView(accounts.findById(id).orElseThrow());
    }

    @PutMapping("/{id}/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resetPassword(
            @AuthenticationPrincipal AccountPrincipal me,
            @PathVariable long id,
            @RequestBody @Valid PasswordRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        own(me, id);
        PasswordPolicy.checkPassword(body.password());
        // 그 계정에 이미 로그인한 세션은 모두 끊긴다(세션 무효 번호). 자기 비밀번호를 바꾼 쪽만 새 번호로 이어 간다.
        accounts.setPasswordHash(id, encoder.encode(body.password()));
        accounts.clearLoginFailures(id);
        if (id == me.id()) sessions.renew(request, response, accounts.findById(id).orElseThrow());
    }

    /** 로그인 시도 제한(학생 잠금·강사·관리자의 기기별 간격 전부)을 푼다. 안 걸렸으면 아무 일도 없다. */
    @PostMapping("/{id}/unlock")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unlock(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long id) {
        own(me, id);
        accounts.clearLoginFailures(id);
    }

    private AccountView adminView(AccountRow row) {
        AccountView v = row.view();
        boolean locked = accounts.isLimited(row.id(), System.currentTimeMillis());
        return new AccountView(v.id(), v.academyId(), v.username(), v.displayName(), v.role(), v.active(), locked);
    }

    private AccountRow own(AccountPrincipal me, long id) {
        return accounts.findById(id)
                .filter(a -> a.academyId() == me.academyId())
                .orElseThrow(() -> ApiException.notFound("계정"));
    }
}
