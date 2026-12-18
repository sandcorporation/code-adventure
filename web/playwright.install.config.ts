import { defineConfig } from "@playwright/test";

// 설치본 길 시험: 이미 Docker 로 떠 있는 설치본(INSTALL_URL)을 브라우저로 끝까지 누른다. 서버는 띄우지 않는다.
// 띄우기·내리기는 scripts/install/e2e.sh 가 한다.
export default defineConfig({
  testDir: "install",
  timeout: 240_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.INSTALL_URL ?? "http://127.0.0.1:8080",
    launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
    viewport: { width: 1280, height: 800 },
  },
});
