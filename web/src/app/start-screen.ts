// 첫 화면: 이어서 풀기(Enter) · 단계 지도(M).
import { el, keyHint } from "./dom.ts";
import { chapterOf, CHAPTERS, levelLabel, levelNumber } from "./levels.ts";
import { starCount } from "./progress.ts";
import { nextToPlay } from "./unlock.ts";
import type { AppContext, Screen } from "./screen.ts";

export class StartScreen implements Screen {
  readonly root = el("section", "screen start");
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  private readonly target;
  /** 이 학생에게 푼 단계가 하나도 없나(처음 시작: 이야기를 먼저 본다) */
  private readonly fresh: boolean;

  constructor(private readonly ctx: AppContext) {
    const p = ctx.progress();
    this.target = nextToPlay(ctx.catalog, p);
    const total = ctx.catalog.numbers.reduce((sum, n) => sum + starCount(p, ctx.catalog.byNo(n)!.id), 0);
    const started = Object.keys(p.levels).length > 0;
    this.fresh = !started;

    const box = el("div", "startbox");
    box.append(el("h1", "", ctx.brand));
    if (this.target) {
      const n = levelNumber(this.target.id);
      const c = n === null ? null : chapterOf(n);
      const where = c === null ? "" : `${CHAPTERS[c - 1].name} · `;
      const info = el("div", "startinfo");
      info.append(el("span", "eyebrow", started ? "이어서" : "처음"), el("b", "", `${levelLabel(this.target.id)} ${this.target.title}`), el("span", "dim", `${where}★ ${total}`));
      info.dataset.role = "next-level";
      box.append(info);
    }
    const act = el("div", "act");
    const go = el("button", "btn primary", started ? "이어하기 " : "시작하기 ");
    go.type = "button";
    go.append(el("kbd", "", "Enter"));
    go.onclick = () => this.play();
    const map = el("button", "btn", "단계 지도 ");
    map.type = "button";
    map.append(el("kbd", "", "M"));
    map.onclick = () => ctx.go({ name: "map" });
    const look = el("button", "btn", "꾸미기 ");
    look.type = "button";
    look.dataset.role = "look-link";
    look.append(el("kbd", "", "C"));
    look.onclick = () => ctx.go({ name: "look" });
    const dex = el("button", "btn", "도감 ");
    dex.type = "button";
    dex.dataset.role = "dex-link";
    dex.append(el("kbd", "", "D"));
    dex.onclick = () => ctx.go({ name: "dex" });
    act.append(go, map, look, dex);
    box.append(act);
    const foot = el("div", "foot");
    foot.append(keyHint(["T"], "테마"));
    box.append(foot);
    this.root.append(box);
    ctx.setCrumb("");
    document.addEventListener("keydown", this.onKey);
  }

  private play(): void {
    if (this.target && this.fresh) this.ctx.go({ name: "story", scene: "intro" });
    else if (this.target) this.ctx.go({ name: "level", id: this.target.id });
    else this.ctx.go({ name: "map" });
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    // 위 막대의 「로그인」 같은 단추에 초점이 있으면 Enter 는 그 단추의 일이다(시작하기가 가로채지 않는다)
    if (e.key === "Enter" && e.target instanceof HTMLElement && e.target.closest("button, a[href], select, summary")) return;
    if (e.key === "Enter") {
      e.preventDefault();
      this.play();
    } else if (e.key === "m" || e.key === "M") {
      e.preventDefault();
      this.ctx.go({ name: "map" });
    } else if (e.key === "c" || e.key === "C") {
      e.preventDefault();
      this.ctx.go({ name: "look" });
    } else if (e.key === "d" || e.key === "D") {
      e.preventDefault();
      this.ctx.go({ name: "dex" });
    }
  }

  focus(): void {
    // 로그인할 수 있고 아직 안 했으면 처음 초점은 위 막대의 「로그인」이다 — 로그인하려는 Enter 가 1-1 을 시작하지 않게(#128).
    const login = document.querySelector<HTMLElement>("[data-role=login]");
    (login ?? (this.root.querySelector(".primary") as HTMLElement | null))?.focus();
  }

  dispose(): void {
    document.removeEventListener("keydown", this.onKey);
  }
}
