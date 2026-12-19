package kr.sandcorp.dungeon.backend.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 로그인 제한의 「처음 보는 기기」 칸을 가르는 원격 주소. 기본은 연결의 원격 주소다.
 * 신뢰 프록시 설정(DUNGEON_TLS_PROXY=true → {@code dungeon.security.trust-forwarded-for})일 때만 X-Forwarded-For 를 읽는다 —
 * 프록시가 덧붙인 맨 오른쪽 값이 프록시가 본 연결 주소다(왼쪽은 클라이언트가 지어 붙일 수 있다). 주소 꼴이 아닌 값은 버리고 연결 주소를 쓴다.
 */
@Component
public class ClientAddress {
    private static final java.util.regex.Pattern ADDRESS = java.util.regex.Pattern.compile("[0-9A-Fa-f:.]{2,45}");

    private final boolean trustForwardedFor;

    ClientAddress(@Value("${dungeon.security.trust-forwarded-for:false}") boolean trustForwardedFor) {
        this.trustForwardedFor = trustForwardedFor;
    }

    public String of(HttpServletRequest request) {
        // ForwardedHeaderFilter(DUNGEON_TLS_PROXY=true)는 X-Forwarded-For 를 머리글에서 지우고 맨 왼쪽(클라이언트가 지어 붙일 수 있는) 값을 원격 주소로 삼는다.
        // 그래서 컨테이너가 준 원래 요청까지 벗겨 내 거기서 읽는다.
        HttpServletRequest raw = request;
        while (raw instanceof jakarta.servlet.http.HttpServletRequestWrapper wrapper && wrapper.getRequest() instanceof HttpServletRequest inner) raw = inner;
        if (trustForwardedFor) {
            String forwarded = raw.getHeader("X-Forwarded-For");
            if (forwarded != null) {
                String last = forwarded.substring(forwarded.lastIndexOf(',') + 1).strip();
                if (ADDRESS.matcher(last).matches()) return last.toLowerCase(java.util.Locale.ROOT);
            }
        }
        return raw.getRemoteAddr();
    }

    /** 쿠키가 없거나 철회·무효인 시도가 쓰는 칸의 이름(기기 번호와 겹치지 않는다: 기기 번호에는 ':' 가 없다). */
    public String newDeviceSlot(HttpServletRequest request) {
        return "ip:" + of(request);
    }
}
