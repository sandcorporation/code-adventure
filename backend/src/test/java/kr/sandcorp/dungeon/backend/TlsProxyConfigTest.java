package kr.sandcorp.dungeon.backend;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.test.context.TestPropertySource;

/**
 * DUNGEON_TLS_PROXY 하나가 쿠키의 Secure 와 프록시가 보낸 X-Forwarded-* 신뢰를 함께 정한다.
 * `true` 일 때만 켜진다 — `false`·비어 있음·그 밖의 값이면 둘 다 꺼진다(헤더를 아무나 보낼 수 있어서).
 */
class TlsProxyConfigTest extends ApiTestBase {
    @Autowired Environment env;

    @Test
    void offByDefault() {
        assertThat(env.getProperty("server.forward-headers-strategy", "none")).isEqualTo("none");
        assertThat(env.getProperty("server.servlet.session.cookie.secure", "false")).isEqualTo("false");
    }
}

@TestPropertySource(properties = "DUNGEON_TLS_PROXY=false")
class TlsProxyFalseConfigTest extends ApiTestBase {
    @Autowired Environment env;

    @Test
    void falseTurnsBothOff() {
        assertThat(env.getProperty("server.forward-headers-strategy", "none")).isEqualTo("none");
        assertThat(env.getProperty("server.servlet.session.cookie.secure", "false")).isEqualTo("false");
    }
}

@TestPropertySource(properties = "DUNGEON_TLS_PROXY=true")
class TlsProxyTrueConfigTest extends ApiTestBase {
    @Autowired Environment env;

    @Test
    void trueTurnsBothOn() {
        assertThat(env.getProperty("server.forward-headers-strategy")).isEqualTo("framework");
        assertThat(env.getProperty("server.servlet.session.cookie.secure")).isEqualTo("true");
    }
}
