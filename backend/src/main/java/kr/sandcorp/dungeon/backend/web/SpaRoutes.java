package kr.sandcorp.dungeon.backend.web;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자 화면은 경로 기반(/admin)이라 화면 코드가 그 경로에서 index.html 을 받아야 한다.
 * 개발 서버(vite)는 없는 경로에 index.html 을 돌려주지만 백엔드 정적 파일에는 그런 규칙이 없어 여기서 넘긴다.
 * 그 밖의 없는 경로는 그대로 404 다.
 */
@RestController
class SpaRoutes {
    private static final Resource INDEX = new ClassPathResource("static/index.html");

    @GetMapping({"/admin", "/admin/"})
    ResponseEntity<Resource> admin() {
        return ResponseEntity.ok().contentType(MediaType.TEXT_HTML).body(INDEX);
    }
}
