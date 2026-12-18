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

// 제3자 목록 대조용: 각 모듈의 런타임 의존성(group:name:version)을 build/runtime-deps.txt 에 쓴다.
subprojects {
    tasks.register("runtimeDeps") {
        val out = layout.buildDirectory.file("runtime-deps.txt")
        doLast {
            val ids = project.configurations.getByName("runtimeClasspath").resolvedConfiguration.resolvedArtifacts
                .map { "${it.moduleVersion.id.group}:${it.moduleVersion.id.name}:${it.moduleVersion.id.version}" }
                .toSortedSet()
            out.get().asFile.apply { parentFile.mkdirs() }.writeText(ids.joinToString("\n", postfix = "\n"))
        }
    }
}
