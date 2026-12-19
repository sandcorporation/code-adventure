// 폭이 좁거나 터치 전용인 기기에 게임 대신 보이는 안내 한 화면.
import { el } from "./dom.ts";
import { DESKTOP_ONLY } from "./messages.ts";
import type { AppContext, Screen } from "./screen.ts";

export class DesktopNotice implements Screen {
  readonly root = el("section", "screen start");

  constructor(ctx: AppContext) {
    const box = el("div", "startbox notice");
    box.dataset.role = "desktop-only";
    box.append(el("h1", "", DESKTOP_ONLY.title), el("p", "", DESKTOP_ONLY.body));
    this.root.append(box);
    ctx.setCrumb("");
  }

  focus(): void {}

  dispose(): void {}
}
