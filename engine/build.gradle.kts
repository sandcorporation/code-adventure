// 순수 Java 모듈(브라우저·서버·CI 가 같은 jar 를 쓴다). 기대는 곳은 JDK 와 구문 분석기 javaparser-core 하나.
plugins {
    `java-library`
}

repositories { mavenCentral() }

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

dependencies {
    // 개념 사용 판정용 구문 분석기. Apache 2.0 / LGPL 3 겸용(Apache 2.0 로 쓴다). 순수 Java, 다른 의존성 없음.
    implementation("com.github.javaparser:javaparser-core:3.26.4")
    testImplementation(platform("org.junit:junit-bom:5.13.4"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.test {
    useJUnitPlatform()
    systemProperty("levels.dir", rootProject.file("levels").absolutePath)
}
