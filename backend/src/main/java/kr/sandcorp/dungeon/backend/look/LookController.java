package kr.sandcorp.dungeon.backend.look;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import kr.sandcorp.dungeon.backend.look.LookRepository.Look;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 모험가 꾸미기(투구·망토·색). 로그인한 계정 자기 것만 읽고 쓴다. 모은 별이 문턱 미만인 값은 고를 수 없고(403),
 * 모르는 값은 400 이다. 별은 쓰지 않는다 — 모은 별 수를 문턱과 견줄 뿐이다.
 */
@RestController
@RequestMapping("/api/look")
class LookController {
    record LookRequest(@NotBlank @Size(max = 32) String helmet, @NotBlank @Size(max = 32) String cape, @NotBlank @Size(max = 32) String color) {}

    /** 고른 모양과, 그 값을 정한 때 센 모은 별 수. */
    record LookResponse(String helmet, String cape, String color, int stars) {}

    private final LookRepository looks;
    private final Cosmetics cosmetics;

    LookController(LookRepository looks, Cosmetics cosmetics) {
        this.looks = looks;
        this.cosmetics = cosmetics;
    }

    @GetMapping
    LookResponse get(@AuthenticationPrincipal AccountPrincipal me) {
        return response(me.id(), looks.find(me.id()).orElseGet(this::defaultLook));
    }

    @PutMapping
    LookResponse put(@AuthenticationPrincipal AccountPrincipal me, @RequestBody @Valid LookRequest body) {
        int stars = looks.totalStars(me.id());
        Look look = new Look(body.helmet(), body.cape(), body.color());
        for (Map.Entry<String, String> pick : Map.of("helmet", look.helmet(), "cape", look.cape(), "color", look.color()).entrySet()) {
            Cosmetics.Slot slot = cosmetics.slot(pick.getKey()).orElseThrow();
            Integer need = slot.unlockAt().get(pick.getValue());
            if (need == null) throw ApiException.badRequest("알 수 없는 모양이다: " + pick.getKey());
            if (stars < need) throw ApiException.forbidden("아직 잠긴 모양이다: 별 " + need + "개부터");
        }
        looks.save(me.id(), look);
        return response(me.id(), look);
    }

    private Look defaultLook() {
        return new Look(def("helmet"), def("cape"), def("color"));
    }

    private String def(String slot) {
        return cosmetics.slot(slot).orElseThrow().defaultOption();
    }

    private LookResponse response(long userId, Look look) {
        return new LookResponse(look.helmet(), look.cape(), look.color(), looks.totalStars(userId));
    }
}
