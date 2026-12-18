import "./style.css";
import { Editor, RUN_EVENT, type EditorLevel, type RunDetail } from "./editor";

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

const app = document.getElementById("app");
if (app) {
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
