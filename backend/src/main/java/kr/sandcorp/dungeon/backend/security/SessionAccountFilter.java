package kr.sandcorp.dungeon.backend.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import kr.sandcorp.dungeon.backend.account.AccountRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 세션에 든 계정이 지금도 쓸 수 있는지(삭제·비활성·역할 변경·비밀번호를 다시 정함) 요청마다 DB 로 확인하고, 아니면 세션을 끊는다.
 * 비밀번호를 다시 정하거나 계정을 끄면 세션 무효 번호가 올라 그 계정의 세션이 모두 끊긴다.
 */
final class SessionAccountFilter extends OncePerRequestFilter {
    private final AccountRepository accounts;

    SessionAccountFilter(AccountRepository accounts) {
        this.accounts = accounts;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AccountPrincipal p) {
            boolean ok = accounts.findById(p.id()).filter(r -> r.active() && r.role() == p.role() && r.sessionVersion() == p.sessionVersion()).isPresent();
            if (!ok) {
                SecurityContextHolder.clearContext();
                HttpSession session = request.getSession(false);
                if (session != null) session.invalidate();
            }
        }
        chain.doFilter(request, response);
    }
}
