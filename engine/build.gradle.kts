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

// src/jvm/java: 브라우저(TeaVM)에 안 싣는 JVM 전용 클래스(구문 분석·표 검사·문서 생성). 브라우저는 src/main/java 만 컴파일한다.
sourceSets.main { java.srcDir("src/jvm/java") }

tasks.test {
    useJUnitPlatform()
    systemProperty("levels.dir", rootProject.file("levels").absolutePath)
    systemProperty("student.api.doc", rootProject.file("docs/student-api.md").absolutePath)
}

// docs/student-api.md 의 표를 src/main/resources/.../student-api.json 에서 다시 쓴다.
tasks.register<JavaExec>("apiDocs") {
    classpath = sourceSets.main.get().runtimeClasspath
    mainClass = "kr.sandcorp.dungeon.ApiDocs"
    args(rootProject.file("docs/student-api.md").absolutePath)
}

// AI 플레이 시험: ./gradlew -q :engine:play --args='<단계 번호> <학생 코드 파일>'
tasks.register<JavaExec>("play") {
    classpath = sourceSets.main.get().runtimeClasspath
    mainClass = "kr.sandcorp.dungeon.Play"
    systemProperty("levels.dir", rootProject.file("levels").absolutePath)
    workingDir = rootProject.projectDir
}
