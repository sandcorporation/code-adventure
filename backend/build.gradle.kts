plugins {
    java
    id("org.springframework.boot") version "4.2.1"
    id("io.spring.dependency-management") version "1.1.7"
}

repositories { mavenCentral() }

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

dependencies {
    // 서버 재판정: 같은 규칙 엔진 jar(JudgeCli 가 따로 띄운 JVM 에서 학생 코드를 돌린다)
    implementation(project(":engine"))
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-jdbc")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    implementation("org.xerial:sqlite-jdbc:3.55.0.0")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

// 단계 데이터(level-NNN.json)를 jar 에 싣는다: 서버가 재판정할 단계. 모범 답안·순진한 풀이(.java)는 싣지 않는다.
val bundleLevels = tasks.register<Sync>("bundleLevels") {
    from(rootProject.file("levels")) { include("level-*.json") }
    into(layout.buildDirectory.dir("generated/levels/levels"))
}
// 소스 제공 고지문 틀과 brand.json: 서버가 설치 설정의 연락처를 채워 내준다(SourceOfferController).
val bundleNotice = tasks.register<Sync>("bundleNotice") {
    from(rootProject.file("docs/SOURCE-OFFER.md"))
    from(rootProject.file("brand.json"))
    into(layout.buildDirectory.dir("generated/notice/notice"))
}
// 이야기 파일(story.json): 서버는 꾸미기 문턱(별 수)만 읽는다(LookController).
val bundleStory = tasks.register<Sync>("bundleStory") {
    from(rootProject.file("story.json"))
    into(layout.buildDirectory.dir("generated/story/story"))
}
sourceSets.main {
    resources.srcDir(layout.buildDirectory.dir("generated/levels"))
    resources.srcDir(layout.buildDirectory.dir("generated/notice"))
    resources.srcDir(layout.buildDirectory.dir("generated/story"))
}
tasks.processResources { dependsOn(bundleLevels, bundleNotice, bundleStory) }

tasks.test {
    useJUnitPlatform()
    // 모범 답안·순진한 풀이로 재판정을 시험한다.
    systemProperty("levels.dir", rootProject.file("levels").absolutePath)
}
