package kr.sandcorp.dungeon.backend.dex;

import java.util.List;
import kr.sandcorp.dungeon.backend.dex.DexRepository.Found;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 도감. 로그인한 계정 자기 것만 읽는다. 열린 카드의 id 와 열린 때만 준다 — 못 만난 카드는 응답에 없다(글은 화면이 이야기 파일에서 읽고 가린다).
 * 카드를 여는 일은 제출 재판정 뒤에 서버가 하고(ProgressController), 화면이 열었다고 알리는 길은 없다.
 */
@RestController
@RequestMapping("/api/dex")
class DexController {
    record DexResponse(List<Found> found, int total) {}

    private final DexRepository dex;
    private final DexCards cards;

    DexController(DexRepository dex, DexCards cards) {
        this.dex = dex;
        this.cards = cards;
    }

    @GetMapping
    DexResponse get(@AuthenticationPrincipal AccountPrincipal me) {
        dex.sync(me.id());
        return new DexResponse(dex.found(me.id()), cards.all().size());
    }
}
