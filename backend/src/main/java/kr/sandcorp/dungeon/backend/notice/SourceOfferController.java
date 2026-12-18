package kr.sandcorp.dungeon.backend.notice;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import kr.sandcorp.dungeon.Json;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 소스 제공 고지문(SOURCE-OFFER)을 설치 설정의 연락처로 채워 내준다. 연락처는 설치 폴더 .env 의 BRAND_CONTACT_EMAIL 이고,
 * 비었거나 brand.json 의 자리표시 그대로면 시작 때 경고 한 줄(값은 찍지 않는다).
 */
@RestController
class SourceOfferController implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(SourceOfferController.class);

    private final String placeholder;
    private final String contact;
    private final String body;

    SourceOfferController(@Value("${dungeon.brand.contact-email:}") String configured) {
        this.placeholder = read("notice/brand.json") == null ? "" : brandPlaceholder(read("notice/brand.json"));
        this.contact = configured.isBlank() ? placeholder : configured.strip();
        this.body = read("notice/SOURCE-OFFER.md").replace("{{연락처}}", contact);
    }

    boolean contactMissing() {
        return contact.equals(placeholder);
    }

    @Override
    public void run(ApplicationArguments args) {
        if (contactMissing()) {
            log.warn("소스 요청 연락처가 정해지지 않았다. .env 의 BRAND_CONTACT_EMAIL 을 채워 다시 띄운다(docs/install.md).");
        }
    }

    @GetMapping("/api/source-offer")
    ResponseEntity<String> sourceOffer() {
        return ResponseEntity.ok().contentType(new MediaType("text", "markdown", StandardCharsets.UTF_8)).body(body);
    }

    @SuppressWarnings("unchecked")
    private static String brandPlaceholder(String json) {
        Object v = ((Map<String, Object>) Json.parse(json)).get("sourceOfferContact");
        return v instanceof String s ? s : "";
    }

    private static String read(String path) {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(path + " 를 읽지 못했다", e);
        }
    }
}
