package kr.sandcorp.dungeon.backend.classroom;

import kr.sandcorp.dungeon.backend.account.Role;
import kr.sandcorp.dungeon.backend.classroom.ClassroomSettingRepository.ClassSettings;
import kr.sandcorp.dungeon.backend.classroom.ClassroomSettingRepository.Patch;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * 반 설정. 강사는 자기가 속한 반, 관리자는 자기 학원의 모든 반을 읽고 바꾼다.
 * 학생은 {@code /api/me/settings} 로 자기에게 적용되는 값(반 설정이 걸러진 것)만 읽는다.
 */
@RestController
class ClassroomSettingController {
    /** 학생이 읽는 값: 자기 반 설정이 허락하는가. 학생 자신의 끄기(브라우저에 저장)는 이 값과 따로 곱해진다. */
    record MySettings(boolean sound) {}

    private final ClassroomRepository classrooms;
    private final ClassroomSettingRepository settings;

    ClassroomSettingController(ClassroomRepository classrooms, ClassroomSettingRepository settings) {
        this.classrooms = classrooms;
        this.settings = settings;
    }

    @GetMapping("/api/classrooms/{id}/settings")
    @PreAuthorize("hasAnyRole('ACADEMY_ADMIN', 'INSTRUCTOR')")
    ClassSettings get(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long id) {
        return settings.find(accessible(me, id).id());
    }

    @PatchMapping("/api/classrooms/{id}/settings")
    @PreAuthorize("hasAnyRole('ACADEMY_ADMIN', 'INSTRUCTOR')")
    ClassSettings patch(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long id, @RequestBody Patch body) {
        return settings.update(accessible(me, id).id(), body);
    }

    @GetMapping("/api/me/settings")
    MySettings mine(@AuthenticationPrincipal AccountPrincipal me) {
        return new MySettings(settings.soundAllowed(me.id()));
    }

    /** 다른 학원의 반은 없는 것(404), 같은 학원이라도 강사가 속하지 않은 반은 403. */
    private ClassroomView accessible(AccountPrincipal me, long id) {
        ClassroomView c = classrooms.findById(id).filter(x -> x.academyId() == me.academyId()).orElseThrow(() -> ApiException.notFound("반"));
        if (me.role() == Role.INSTRUCTOR && !classrooms.isMember(c.id(), me.id())) throw ApiException.forbidden("내 반이 아니다");
        return c;
    }
}
