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
    // 단계 파일을 더하거나 고치면 캐시 없이도 시험이 다시 돈다.
    inputs.dir(rootProject.file("levels")).withPropertyName("levels")
    systemProperty("student.api.doc", rootProject.file("docs/student-api.md").absolutePath)
    // 기준선 문서(LevelBaselineDocTest)도 입력이다: 문서만 고쳐도 시험이 다시 돈다.
    inputs.file(rootProject.file("docs/level-map-baseline.md")).withPropertyName("levelBaselineDoc")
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

// 세계 변형 후보 찾기·점검: ./gradlew -q :engine:variants --args='42-60 [check|apply|replay|force]' (docs/level-format.md 「세계 변형」)
tasks.register<JavaExec>("variants") {
    classpath = sourceSets.main.get().runtimeClasspath
    mainClass = "kr.sandcorp.dungeon.VariantLab"
    systemProperty("levels.dir", rootProject.file("levels").absolutePath)
    workingDir = rootProject.projectDir
}

// 웹의 실행기 계약 시험(JvmRunner)이 JVM 기준을 돌릴 때 쓰는 클래스 경로(JavaParser 포함). testClasses 뒤에 저절로 쓴다.
val testClasspathFile = layout.buildDirectory.file("test-classpath.txt")
val writeTestClasspath = tasks.register("writeTestClasspath") {
    val cp = sourceSets.test.get().runtimeClasspath
    inputs.files(cp)
    outputs.file(testClasspathFile)
    doLast { testClasspathFile.get().asFile.writeText(cp.files.joinToString(File.pathSeparator) { it.absolutePath }) }
}
tasks.named("testClasses") { finalizedBy(writeTestClasspath) }

// 단계 지도 기준선 문서(docs/level-map-baseline.md)를 지금 levels/ 로 다시 쓴다: ./gradlew :engine:levelBaseline
tasks.register<JavaExec>("levelBaseline") {
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass = "kr.sandcorp.dungeon.LevelMeasures"
    args(rootProject.file("levels").absolutePath, rootProject.file("docs/level-map-baseline.md").absolutePath)
    dependsOn("testClasses")
}
