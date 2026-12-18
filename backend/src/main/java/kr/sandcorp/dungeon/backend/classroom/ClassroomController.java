package kr.sandcorp.dungeon.backend.classroom;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import kr.sandcorp.dungeon.backend.account.AccountRepository;
import kr.sandcorp.dungeon.backend.account.AccountRow;
import kr.sandcorp.dungeon.backend.account.AccountView;
import kr.sandcorp.dungeon.backend.account.Role;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 반. 관리자는 학원의 모든 반을 만들고 관리한다. 강사는 자기가 속한 반의 구성원까지 본다.
 * 학생은 자기 반의 이름만 보고 구성원은 보지 못한다.
 */
@RestController
@RequestMapping("/api/classrooms")
class ClassroomController {
    record CreateRequest(@NotBlank String name) {}

    private final ClassroomRepository classrooms;
    private final AccountRepository accounts;

    ClassroomController(ClassroomRepository classrooms, AccountRepository accounts) {
        this.classrooms = classrooms;
        this.accounts = accounts;
    }

    @GetMapping
    List<ClassroomView> list(@AuthenticationPrincipal AccountPrincipal me) {
        return me.role() == Role.ACADEMY_ADMIN
                ? classrooms.listByAcademy(me.academyId())
                : classrooms.listForMember(me.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ACADEMY_ADMIN')")
    ClassroomView create(@AuthenticationPrincipal AccountPrincipal me, @RequestBody @Valid CreateRequest body) {
        String name = body.name().strip();
        if (classrooms.existsName(me.academyId(), name)) throw ApiException.conflict("이미 있는 반 이름이다");
        return classrooms.findById(classrooms.insert(me.academyId(), name)).orElseThrow();
    }

    @GetMapping("/{id}/members")
    @PreAuthorize("hasAnyRole('ACADEMY_ADMIN', 'INSTRUCTOR')")
    List<AccountView> members(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long id) {
        ClassroomView classroom = ownAcademy(me, id);
        if (me.role() == Role.INSTRUCTOR && !classrooms.isMember(classroom.id(), me.id())) {
            throw ApiException.forbidden("내 반이 아니다");
        }
        return classrooms.members(id).stream().map(AccountRow::view).toList();
    }

    @PutMapping("/{id}/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ACADEMY_ADMIN')")
    void addMember(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long id, @PathVariable long userId) {
        ownAcademy(me, id);
        accounts.findById(userId).filter(a -> a.academyId() == me.academyId()).orElseThrow(() -> ApiException.notFound("계정"));
        classrooms.addMember(id, userId);
    }

    @DeleteMapping("/{id}/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ACADEMY_ADMIN')")
    void removeMember(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long id, @PathVariable long userId) {
        ownAcademy(me, id);
        classrooms.removeMember(id, userId);
    }

    private ClassroomView ownAcademy(AccountPrincipal me, long id) {
        return classrooms.findById(id).filter(c -> c.academyId() == me.academyId()).orElseThrow(() -> ApiException.notFound("반"));
    }
}
