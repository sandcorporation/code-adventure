import { defineConfig } from "@playwright/test";

// 화면 시험은 진짜 백엔드(빈 SQLite, 첫 관리자 하나)와 개발 서버를 함께 띄운다.
// 같은 기계에서 다른 스택이 이미 이 포트를 쓰면 E2E_BACKEND_PORT 로 바꾼다.
const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT) || 18080;

// 파일 단위로 워커 둘이 나란히 돈다(파일 안 시험은 차례대로). 파일끼리는 서로의 계정·반·원장 비밀번호를 건드리지 않아야 한다. PLAYWRIGHT_WORKERS(숫자)로 바꾼다 — 러너는 4코어다.
const WORKERS = Number(process.env.PLAYWRIGHT_WORKERS) || 2;

export default defineConfig({
  testDir: "e2e",
  timeout: 15_000,
  workers: WORKERS,
  // CI 로그에 시험마다 걸린 시간이 남는다(느려지면 어느 시험인지 바로 읽는다).
  reporter: "list",
  // 러너의 브라우저 탭이 드물게 죽는다(Target crashed). 한 번만 다시 돈다.
  retries: process.env.CI ? 1 : 0,
  webServer: [
    {
      // 러너에는 JDK 21 이 미리 깔려 있다(JAVA_HOME_21_X64). 없으면 지금 JAVA_HOME 을 쓴다.
      command: "JAVA_HOME=${JAVA_HOME_21_X64:-$JAVA_HOME} ../gradlew -p .. :backend:bootRun --console=plain",
      env: {
        SERVER_PORT: String(BACKEND_PORT),
        DUNGEON_DATA_DIR: `${process.env.TMPDIR ?? "/tmp"}/dungeon-e2e-${process.pid}`,
        DUNGEON_ACADEMY_NAME: "시험 학원",
        DUNGEON_ADMIN_USERNAME: "owner",
        DUNGEON_ADMIN_PASSWORD: "owner-pass-1",
        DUNGEON_ADMIN_DISPLAY_NAME: "원장",
        // 시험은 계정을 만들고 로그인하는 일이 많다. bcrypt 비용을 가장 낮게 해 4코어 러너에서 브라우저와 CPU 를 다투지 않게 한다(운영 기본값은 10).
        DUNGEON_SECURITY_BCRYPT_STRENGTH: "4",
      },
      url: `http://localhost:${BACKEND_PORT}/api/me`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: "npx vite --port 5199 --strictPort",
      env: { DUNGEON_API: `http://localhost:${BACKEND_PORT}` },
      port: 5199,
      reuseExistingServer: false,
    },
  ],
  use: {
    baseURL: "http://localhost:5199",
    // 3D 장면(WebGL)은 GPU 없는 러너에서 소프트웨어 렌더러로 돈다.
    launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] },
  },
});
