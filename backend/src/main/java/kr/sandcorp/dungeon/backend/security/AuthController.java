package kr.sandcorp.dungeon.backend.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.constraints.NotBlank;
import kr.sandcorp.dungeon.backend.account.AccountView;
import kr.sandcorp.dungeon.backend.classroom.AcademyRepository;
import kr.sandcorp.dungeon.backend.classroom.AcademyRepository.AcademyView;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AuthController {
    record LoginRequest(@NotBlank String username, @NotBlank String password) {}

    private final AuthenticationManager authentication;
    private final AcademyRepository academies;
    private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

    AuthController(AuthenticationManager authentication, AcademyRepository academies) {
        this.authentication = authentication;
        this.academies = academies;
    }

    @PostMapping("/api/auth/login")
    AccountView login(
            @RequestBody @jakarta.validation.Valid LoginRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        Authentication result;
        try {
            result = authentication.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
        } catch (AuthenticationServiceException e) {
            throw e;
        } catch (AuthenticationException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "아이디나 비밀번호가 맞지 않다");
        }
        // 로그인 전에 쥐고 있던 세션 아이디를 버린다(세션 고정 공격 방지).
        if (request.getSession(false) != null) request.changeSessionId();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(result);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return ((AccountPrincipal) result.getPrincipal()).view();
    }

    @GetMapping("/api/me")
    AccountView me(@AuthenticationPrincipal AccountPrincipal me) {
        return me.view();
    }

    @GetMapping("/api/academy")
    AcademyView academy(@AuthenticationPrincipal AccountPrincipal me) {
        return academies.findById(me.academyId()).orElseThrow(() -> ApiException.notFound("학원"));
    }
}
