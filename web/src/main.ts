import "./style.css";
import "./app/app.css";
import "./app/class-screen.css";
import "./admin/admin.css";
import { AdminView } from "./admin/view";
import { App, type AuthPort } from "./app/app";
import { api } from "./admin/api";
import { ServerProgressStore } from "./app/server-progress";
import { ServerLookStore } from "./app/look-store";
import { ServerDexStore } from "./app/dex-store";
import { loadCatalog } from "./app/catalog";
import { BrowserProgressStore } from "./app/progress";
import { loadAssets } from "./assets";
import { regionAssetIds } from "./regions";
import { applyTheme, defaultTheme } from "./theme";
import { chooseRunner } from "./runner/choose";
import { ServerRunner } from "./runner/server-runner";
import { TeaVmRunner } from "./runner/teavm-runner";

applyTheme(defaultTheme);
const app = document.getElementById("app");
if (app && location.pathname.replace(/\/$/, "") === "/admin") {
  document.title = `${__BRAND_NAME__} 관리`;
  const admin = new AdminView(__BRAND_NAME__);
  app.replaceChildren(admin.root);
  void admin.start();
} else if (app) {
  document.title = __BRAND_NAME__;
  // 실행기: 설치 설정(/api/config)이 고른다. 기본은 브라우저(TeaVM) — 화면이 뜨는 동안 Worker 에서 javac·TeaVM 을 올리고
  // 빈 코드를 한 번 컴파일해 데운다(학생의 첫 실행이 느리지 않게). 서버로 바꾸면 소스를 백엔드가 별도 JVM 에서 돌린다(로그인 필요).
  const runner = await chooseRunner(
    () => fetch("/api/config").then((r) => (r.ok ? r.json() : null)),
    { teavm: () => new TeaVmRunner(), server: () => new ServerRunner((path, body) => api.raw("POST", path, body)) },
  );
  void runner.warmUp?.().catch((e) => console.error("실행기 데우기 실패", e));
  if (import.meta.env.DEV) (window as unknown as { __runner?: unknown }).__runner = runner;

  // 첫 화면은 공용 모형(주인공·몬스터·문·열쇠 …)만 기다린다. 장소 모형은 뒤에서 받고, 층 화면이 자기 장소의 것을 기다린다.
  await loadAssets(undefined, []);
  void loadAssets(undefined, regionAssetIds());
  const brand = { name: __BRAND_NAME__ };
  const catalog = loadCatalog();
  const store = new BrowserProgressStore();
  // 로그인: 서버가 있으면 진도를 서버에 둔다. 로그인 전이거나 서버에 닿지 않으면 이 브라우저 저장소.
  const auth: AuthPort = {
    me: () => api.session().catch(() => null),
    login: (username, password) => api.login(username, password),
    logout: () => api.logout(),
    store: () => new ServerProgressStore(api.raw),
    lookStore: () => new ServerLookStore(api.raw),
    dexStore: () => new ServerDexStore(api.raw),
    classes: { classrooms: api.classrooms, progress: api.classProgress, endCall: api.endCall, settings: api.classSettings, setSettings: api.setClassSettings },
    settings: () => api.mySettings().catch(() => null),
  };
  const frame = new App(app, { brand: brand.name, catalog, runner, store, auth });
  const replay = import.meta.env.DEV ? new URLSearchParams(location.search).get("replay") : null;
  if (replay) {
    // 시험용: 만들어 둔 Trace 를 단계 화면에서 바로 재생한다(?replay=level-001 · world · world-fail)
    const { startReplay } = await import("./app/replay");
    await startReplay(frame, replay);
  } else {
    await frame.start();
  }
}
