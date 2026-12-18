package kr.sandcorp.dungeon.backend.notice;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

@ExtendWith(OutputCaptureExtension.class)
class SourceOfferWarningTest {
    private static final String WARNING = "소스 요청 연락처가 정해지지 않았다";

    @Test
    void emptyContactWarnsOnceWithoutPrintingAValue(CapturedOutput out) {
        new SourceOfferController("  ").run(null);
        assertThat(out.getAll().split(WARNING, -1)).hasSize(2);
        assertThat(out.getAll()).doesNotContain("배포 전에 채운다");
    }

    @Test
    void placeholderLeftAsIsWarns(CapturedOutput out) {
        SourceOfferController c = new SourceOfferController("");
        assertThat(c.contactMissing()).isTrue();
    }

    @Test
    void realContactDoesNotWarn(CapturedOutput out) {
        new SourceOfferController("owner@example.invalid").run(null);
        assertThat(out.getAll()).doesNotContain(WARNING);
    }
}
