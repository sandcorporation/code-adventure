import "./style.css";
import "./admin/admin.css";
import { AdminView } from "./admin/view";
import { applyTheme, defaultTheme } from "./theme";
import { Editor, RUN_EVENT, type EditorLevel, type RunDetail } from "./editor";
import { TeaVmRunner } from "./runner/teavm-runner";

interface LevelJson extends EditorLevel {
  id: string;
  title: string;
}

// 단계 데이터: 저장소 levels/ 의 level-NNN.json. 개발 서버에서는 e2e 시험용 단계(e2e/fixtures)도 읽는다.
const modules: Record<string, { default: LevelJson }> = {
  ...import.meta.glob("../../levels/level-*.json", { eager: true }),
  ...(import.meta.env.DEV ? import.meta.glob("../e2e/fixtures/*.json", { eager: true }) : {}),
};

function findLevel(id: string | null): LevelJson {
  const all = Object.values(modules).map((m) => m.default);
  return all.find((l) => l.id === id) ?? all.filter((l) => /^level-\d+$/.test(l.id)).sort((a, b) => a.id.localeCompare(b.id))[0];
}

applyTheme(defaultTheme);
const app = document.getElementById("app");
if (app && location.pathname.replace(/\/$/, "") === "/admin") {
  document.title = `${__BRAND_NAME__} 관리`;
  const admin = new AdminView(__BRAND_NAME__);
  app.replaceChildren(admin.root);
  void admin.start();
} else if (app) {
  document.title = __BRAND_NAME__;
  const level = findLevel(new URLSearchParams(location.search).get("level"));
  const editor = new Editor(level);
  app.replaceChildren(editor.root);
  editor.focus();
  editor.root.addEventListener(RUN_EVENT, (e) => {
    // 실행기(뒤 티켓)가 이 사건을 받는다.
    (window as unknown as { __lastRun?: RunDetail }).__lastRun = (e as CustomEvent<RunDetail>).detail;
  });
}

// 실행기: 화면이 뜨는 동안 Worker 에서 javac·TeaVM 을 올리고 빈 코드를 한 번 컴파일해 데운다(학생의 첫 실행이 느리지 않게).
const runner = new TeaVmRunner();
void runner.warmUp().catch((e) => console.error("실행기 데우기 실패", e));
if (import.meta.env.DEV) (window as unknown as { __runner?: TeaVmRunner }).__runner = runner;
