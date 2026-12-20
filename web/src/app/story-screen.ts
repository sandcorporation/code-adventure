// 이야기 화면: 처음 이야기 · 층 사이 장면 · 본편 끝. 글은 story.json 에서만 온다(story.ts).
// 아무 키나 누르면(또는 단추를 누르면) 넘어가고, 다음 화면(편집기 또는 지도)이 초점을 가져간다.
import { el, kbd } from "./dom.ts";
import { CHAPTER_COUNT, levelNumberId, LEVELS_PER_CHAPTER } from "./levels.ts";
import type { Route } from "./router.ts";
import { canEnter } from "./rules.ts";
import { scene, type SceneId } from "./story.ts";
import { nextToPlay } from "./unlock.ts";
import type { AppContext, Screen } from "./screen.ts";

/** 이 키는 넘기지 않는다: 글쇠 조합(브라우저 단축키)과 수정 글쇠 혼자. */
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock", "AltGraph", "Fn", "OS", "Process", "Dead", "Unidentified"]);

export class StoryScreen implements Screen {
  readonly root = el("section", "screen story");
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  private readonly next = el("button", "btn primary");
  private left = false;

  constructor(private readonly ctx: AppContext, private readonly id: SceneId) {
    const s = scene(id);
    this.root.dataset.screen = "story";
    this.root.dataset.scene = String(id);
    this.root.dataset.kind = id === "intro" ? "intro" : id === "end" ? "end" : "floor";

    const box = el("div", "storybox");
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", s.title);
    const art = el("div", "storyart");
    art.setAttribute("aria-hidden", "true");
    if (id === "intro" || id === "end") for (let i = 0; i < 10; i++) art.append(el("i"));
    else art.append(el("i", "left"), el("i", "right"), el("b"));
    const head = el("div", "storyhead");
    head.append(el("span", "eyebrow", s.eyebrow), el("h1", "", s.title));
    const lines = el("div", "storylines");
    s.lines.forEach((text, i) => {
      const p = el("p", "", text);
      p.style.setProperty("--i", String(i));
      // 본편 끝 글의 마지막 줄은 복선 한 줄이다
      if (id === "end" && i === s.lines.length - 1) p.dataset.role = "foreshadow";
      lines.append(p);
    });
    this.next.type = "button";
    this.next.append("계속 ", kbd("아무 키"));
    this.next.onclick = () => this.leave();
    box.append(art, head, lines, this.next);
    this.root.append(box);
    ctx.setCrumb("");
    document.addEventListener("keydown", this.onKey);
  }

  /** 넘긴 뒤 가는 곳: 처음 이야기는 이어서 풀 단계, 층 사이는 다음 층 첫 단계(열려 있을 때), 본편 끝과 못 여는 때는 지도. */
  target(): Route {
    const { catalog } = this.ctx;
    const p = this.ctx.progress();
    if (this.id === "intro") {
      const level = nextToPlay(catalog, p);
      return level ? { name: "level", id: level.id } : { name: "map" };
    }
    if (this.id === "end") return { name: "map", chapter: CHAPTER_COUNT };
    const first = catalog.byNo(this.id * LEVELS_PER_CHAPTER + 1);
    const open = first && canEnter(catalog, p, first.id, this.ctx.account()?.role);
    return open ? { name: "level", id: levelNumberId(this.id * LEVELS_PER_CHAPTER + 1) } : { name: "map", chapter: this.id };
  }

  private leave(): void {
    if (this.left) return;
    this.left = true;
    this.ctx.go(this.target());
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || MODIFIERS.has(e.key)) return;
    // 위 막대의 단추·선택칸에 초점이 있으면 Enter·Space 는 그 단추의 일이다
    if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLElement && e.target !== this.next && e.target.closest("button, a[href], select, summary")) return;
    // 글자가 다음 화면의 편집기에 들어가지 않게 이 키는 여기서 끝낸다
    e.preventDefault();
    this.leave();
  }

  focus(): void {
    this.next.focus({ preventScroll: true });
  }

  dispose(): void {
    document.removeEventListener("keydown", this.onKey);
  }
}
