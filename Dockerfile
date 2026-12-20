# 설치본 이미지 하나: 화면 정적 파일 + 백엔드(Spring Boot). 데이터는 /data 볼륨의 SQLite 파일 하나.
# 실행기 산출물(compiler.wasm 등)은 빌드 때 해시를 확인해 받아 이미지 안에 넣는다. 실행 때는 바깥 주소를 쓰지 않는다.

FROM node:22-slim AS web
WORKDIR /src
COPY web/package.json web/package-lock.json web/
RUN cd web && npm ci
COPY brand.json theme.json story.json ./
COPY levels levels
COPY engine/src engine/src
COPY web web
# 실행기 산출물(web/public/teavm)은 빌드 문맥에 실려 온다(CI 가 캐시에서 꺼내거나 직접 빌드해 둔다): prebuild 는 SHA-256 만 확인하고 teavm.org 에 가지 않는다.
# 문맥에 없거나 해시가 다르면(로컬에서 처음 빌드할 때) 그때만 받는다. 화면은 web/dist 로 나온다.
RUN cd web && npm run build

FROM eclipse-temurin:21-jdk AS backend
WORKDIR /src
COPY gradlew settings.gradle.kts build.gradle.kts gradle.properties ./
COPY gradle gradle
COPY engine/build.gradle.kts engine/
COPY backend/build.gradle.kts backend/
RUN ./gradlew --no-daemon -q help
COPY engine engine
COPY levels levels
COPY backend backend
COPY brand.json story.json ./
COPY docs/SOURCE-OFFER.md docs/SOURCE-OFFER.md
COPY --from=web /src/web/dist backend/src/main/resources/static
RUN ./gradlew --no-daemon :backend:bootJar -x test --console=plain \
 && cp backend/build/libs/*.jar /app.jar

# 설치본 compose 는 파일 시스템을 읽기 전용(/tmp 는 exec 금지 메모리 디스크)으로 열어서, SQLite 네이티브 라이브러리는 /data 볼륨에 푼다.
# 서버가 제출 코드를 다시 컴파일해 별을 재판정한다(javac 가 필요해서 JRE 가 아니라 JDK).
FROM eclipse-temurin:21-jdk
RUN useradd --system --uid 10001 --home-dir /data dungeon && mkdir -p /data && chown dungeon /data
COPY --from=backend /app.jar /app/app.jar
USER dungeon
# 백엔드 힙은 메모리의 절반까지: 나머지는 학생 코드를 돌리는 자식 JVM(판정·서버 실행기) 몫이다.
ENV DUNGEON_DATA_DIR=/data \
    SERVER_PORT=8080 \
    SERVER_COMPRESSION_ENABLED=true \
    SERVER_COMPRESSION_MIME_TYPES=text/html,text/css,application/javascript,text/javascript,application/json,application/wasm,application/octet-stream,model/gltf-binary \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=50 -Dorg.sqlite.tmpdir=/data"
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
