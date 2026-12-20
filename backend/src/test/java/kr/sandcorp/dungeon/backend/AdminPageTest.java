package kr.sandcorp.dungeon.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

/** 관리자 화면은 경로 기반(/admin)이라, 백엔드가 그 경로를 index.html 로 넘겨야 설치본에서 열린다. */
class AdminPageTest extends ApiTestBase {
    @Autowired
    MockMvc mvc;

    @Test
    void adminServesIndexHtml() throws Exception {
        mvc.perform(get("/admin")).andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString("id=\"app\"")));
    }

    @Test
    void adminWithTrailingSlashServesIndexHtml() throws Exception {
        mvc.perform(get("/admin/")).andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString("id=\"app\"")));
    }

    @Test
    void otherUnknownPathsStay404() throws Exception {
        mvc.perform(get("/no-such-page")).andExpect(status().isNotFound());
    }

    @Test
    void unknownPageShowsKoreanNotFoundNotWhitelabel() throws Exception {
        String body = mvc.perform(get("/login").accept("text/html")).andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        org.junit.jupiter.api.Assertions.assertTrue(body.contains("없는 주소"), body);
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("Whitelabel"), body);
    }
}
