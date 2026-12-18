package kr.sandcorp.dungeon.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@TestPropertySource(properties = "dungeon.brand.contact-email=owner@example.invalid")
class SourceOfferApiTest extends ApiTestBase {
    @Autowired MockMvc mvc;

    @Test
    void installedContactAppearsInTheNoticeBeforeLogin() throws Exception {
        String text = mvc.perform(get("/api/source-offer")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(text).contains("owner@example.invalid").doesNotContain("{{연락처}}").doesNotContain("소스 요청 연락처: 배포 전에");
    }
}
