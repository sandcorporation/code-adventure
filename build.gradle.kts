// 루트 프로젝트: 저장소 규칙 시험(src/test)만 둔다. 모듈별 설정은 각 모듈 build.gradle.kts.
plugins {
    java
}

repositories { mavenCentral() }

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

dependencies {
    testImplementation(platform("org.junit:junit-bom:5.13.4"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.test {
    useJUnitPlatform()
    systemProperty("repo.root", rootDir.absolutePath)
    // 입력이 저장소 전체 파일이라 Gradle 이 변화를 못 본다. 늘 돈다.
    outputs.upToDateWhen { false }
}
