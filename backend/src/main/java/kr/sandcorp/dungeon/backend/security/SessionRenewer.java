package kr.sandcorp.dungeon.backend.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import kr.sandcorp.dungeon.backend.account.AccountRow;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.stereotype.Component;

/** 비밀번호를 다시 정한 그 요청의 세션만 새 세션 무효 번호로 이어 준다(다른 세션은 끊긴 채로 둔다). */
@Component
public class SessionRenewer {
    private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

    public void renew(HttpServletRequest request, HttpServletResponse response, AccountRow row) {
        var principal = new AccountPrincipal(row);
        principal.eraseCredentials();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities()));
        SecurityContextHolder.setContext(context);
        if (request.getSession(false) != null) request.changeSessionId();
        contexts.saveContext(context, request, response);
    }
}
