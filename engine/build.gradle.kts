// 순수 Java 모듈. 다른 모듈·외부 라이브러리에 기대지 않는다(브라우저·서버·CI 가 같은 jar 를 쓴다).
plugins {
    `java-library`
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
    systemProperty("levels.dir", rootProject.file("levels").absolutePath)
}
