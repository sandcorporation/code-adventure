// 단계 지도: 챕터 탭 아래 번호 격자(1–20). 단계마다 받은 별(놓친 별은 빈 자리)과 잠김. 키보드로 모두 된다.
import { el, keyHint, starRow, starsLabel } from "./dom.ts";
import {
  bossGateStars,
  chapterOf,
  CHAPTER_COUNT,
  CHAPTERS,
  isBossNumber,
  LEVELS_PER_CHAPTER,
  levelNumber,
  type LevelJson,
} from "./levels.ts";
import { starsOf, type Progress } from "./progress.ts";
import { chapterMaxStars, chapterStars } from "./unlock.ts";
import { canSeeScene, exemptFromLocks, isOpenFor, lockReason } from "./rules.ts";
import type { AppContext, Screen } from "./screen.ts";

const COLS = 10;

export class MapScreen implements Screen {
  readonly root = el("section", "screen map");
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  private chapter: number;
  private cursor = 0;
  private tabs!: HTMLElement;
  private info!: HTMLElement;
  private grid!: HTMLElement;
  /** 고른 칸의 한 줄: 번호·이름·별, 잠겼으면 이유와 여는 조건. */
  private cellInfo = el("div", "cellinfo");

  constructor(private readonly ctx: AppContext, chapter?: number, focusId?: string) {
    const here = focusId ? levelNumber(focusId) : null;
    const hereChapter = here === null ? null : chapterOf(here);
    this.chapter = Math.min(CHAPTER_COUNT, Math.max(1, chapter ?? hereChapter ?? this.defaultChapter()));
    this.cursor = here !== null && hereChapter === this.chapter ? (here - 1) % LEVELS_PER_CHAPTER : this.firstOpenIndex();

    const box = el("div", "listbox");
    box.append(el("h1", "", "단계 지도"));
    // 잠긴 단계 주소로 들어왔다가 돌려보내졌으면 까닭 한 줄
    const why = ctx.takeMapNote();
    if (why) {
      const note = el("div", "map-note", why);
      note.setAttribute("role", "status");
      note.dataset.role = "map-note";
      box.append(note);
    }
    this.tabs = el("div", "chtabs");
    this.tabs.setAttribute("role", "tablist");
    this.info = el("div", "chinfo");
    this.grid = el("div", "grid");
    this.grid.setAttribute("role", "grid");
    const foot = el("div", "foot");
    foot.append(keyHint(["←", "→", "↑", "↓"], "고르기"), keyHint(["Enter"], "열기"), keyHint(["Tab"], "챕터"), keyHint(["Esc"], "처음"), keyHint(["T"], "테마"));
    box.append(this.tabs, this.info, this.grid, this.cellInfo, foot);
    this.root.append(box);
    ctx.setCrumb("단계 지도");
    this.paint();
    document.addEventListener("keydown", this.onKey);
  }

  /** 이 칸이 열려 있는가: 강사·관리자 계정은 잠금 예외라 있는 칸은 모두 열린다. */
  private opens(p: Progress, n: number): boolean {
    return isOpenFor(this.ctx.catalog, p, n, this.ctx.account()?.role);
  }

  /** 이어서 풀 단계가 있는 챕터. */
  private defaultChapter(): number {
    const p = this.ctx.progress();
    for (const n of this.ctx.catalog.numbers) {
      const l = this.ctx.catalog.byNo(n)!;
      if (this.opens(p, n) && !starsOf(p, l.id).escape) return chapterOf(n) ?? 1;
    }
    return 1;
  }

  private firstOpenIndex(): number {
    const p = this.ctx.progress();
    const slots = this.ctx.catalog.chapter(this.chapter);
    let idx = 0;
    slots.forEach((l, i) => {
      if (l && this.opens(p, (this.chapter - 1) * LEVELS_PER_CHAPTER + i + 1) && !starsOf(p, l.id).escape && idx === 0) idx = i;
    });
    return idx;
  }

  private chapterHasLevels(c: number): boolean {
    return this.ctx.catalog.chapter(c).some(Boolean);
  }

  private paint(): void {
    const { catalog } = this.ctx;
    const p = this.ctx.progress();

    this.tabs.replaceChildren(
      ...CHAPTERS.map((ch, i) => {
        const c = i + 1;
        const first = catalog.chapter(c).findIndex(Boolean);
        const locked = first < 0 || !this.opens(p, (c - 1) * LEVELS_PER_CHAPTER + first + 1);
        const b = el("button", `tab${c === this.chapter ? " on" : ""}${locked ? " lock" : ""}`, `${c} ${ch.name}`);
        if (locked) {
          const why = first < 0 ? "준비 중" : (lockReason(catalog, p, (c - 1) * LEVELS_PER_CHAPTER + first + 1) ?? "");
          b.title = `잠김 · ${why}`;
          b.setAttribute("aria-label", `${c} ${ch.name}, 잠김. ${why}`);
        }
        b.type = "button";
        b.tabIndex = -1;
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(c === this.chapter));
        b.dataset.chapter = String(c);
        b.onclick = () => this.setChapter(c);
        return b;
      }),
    );

    const meta = CHAPTERS[this.chapter - 1];
    const got = chapterStars(catalog, p, this.chapter);
    const bossOpen = got >= bossGateStars();
    const left = el("span", "", meta.name);
    left.append(el("span", "dim", ` · ${meta.concept}`));
    const right = el("span", "", `★ ${got} / ${chapterMaxStars()}`);
    right.dataset.role = "chapter-stars";
    if (!bossOpen && !exemptFromLocks(this.ctx.account()?.role)) right.append(el("span", "dim", ` · ${LEVELS_PER_CHAPTER}번은 ★ ${bossGateStars()}에서 열림`));
    this.info.replaceChildren(left, right);
    // 10층 보스를 깬 학생은 본편 끝 글을 지도에서 언제든 다시 읽는다(결과 카드의 「다음」은 처음 깰 때 한 번뿐이다)
    if (this.chapter === CHAPTER_COUNT && canSeeScene(p, "end", this.ctx.account()?.role)) {
      const end = el("button", "btn", "본편 끝 글");
      end.type = "button";
      end.dataset.role = "story-end";
      end.onclick = () => this.ctx.go({ name: "story", scene: "end" });
      this.info.append(end);
    }

    const slots = catalog.chapter(this.chapter);
    this.grid.replaceChildren(
      ...slots.map((level, i) => {
        const n = (this.chapter - 1) * LEVELS_PER_CHAPTER + i + 1;
        return this.cell(level, n, i);
      }),
    );
    this.syncCellInfo();
    (this.grid.children[this.cursor] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }

  /** 고른 칸이 딴 별·잠긴 이유를 한 줄로 보인다. */
  private syncCellInfo(): void {
    const level = this.ctx.catalog.chapter(this.chapter)[this.cursor];
    const n = (this.chapter - 1) * LEVELS_PER_CHAPTER + this.cursor + 1;
    this.cellInfo.textContent = level ? `${this.cursor + 1} ${level.title} · ${this.cellState(level, n)}` : `${this.cursor + 1} · 준비 중`;
  }

  /** 칸의 상태 글: 열려 있으면 별 상태, 잠겼으면 이유. */
  private cellState(level: LevelJson, n: number): string {
    const p = this.ctx.progress();
    return this.opens(p, n) ? starsLabel(starsOf(p, level.id)) : `잠김 · ${lockReason(this.ctx.catalog, p, n) ?? ""}`;
  }

  private cell(level: LevelJson | null, n: number, i: number): HTMLElement {
    const p = this.ctx.progress();
    const open = level !== null && this.opens(p, n);
    const stars = level ? starsOf(p, level.id) : null;
    const b = el("button", `cell${i === this.cursor ? " cur" : ""}${open ? "" : " lock"}${isBossNumber(n) ? " boss" : ""}`);
    b.type = "button";
    b.tabIndex = i === this.cursor ? 0 : -1;
    b.setAttribute("role", "gridcell");
    b.dataset.n = String(i + 1);
    if (level) b.dataset.level = level.id;
    b.dataset.open = String(open);
    b.append(el("b", "", String(i + 1)));
    if (!level) b.append(el("small", "", "준비 중"));
    else if (!open) b.append(el("small", "", isBossNumber(n) ? `★ ${bossGateStars()}` : "잠김"));
    else if (stars) b.append(starRow(stars));
    if (level) {
      b.title = `${level.title} · ${this.cellState(level, n)}`;
      b.setAttribute("aria-label", `${i + 1} ${b.title}`);
    }
    b.onclick = () => {
      this.cursor = i;
      this.openCell();
    };
    return b;
  }

  private setChapter(c: number): void {
    if (c < 1 || c > CHAPTER_COUNT) return;
    this.chapter = c;
    this.cursor = this.firstOpenIndex();
    this.paint();
  }

  private openCell(): void {
    const level = this.ctx.catalog.chapter(this.chapter)[this.cursor];
    const n = (this.chapter - 1) * LEVELS_PER_CHAPTER + this.cursor + 1;
    if (level && this.opens(this.ctx.progress(), n)) this.ctx.go({ name: "level", id: level.id });
  }

  private moveTo(i: number): void {
    this.cursor = Math.max(0, Math.min(LEVELS_PER_CHAPTER - 1, i));
    this.grid.querySelectorAll<HTMLElement>(".cell").forEach((c, k) => {
      c.classList.toggle("cur", k === this.cursor);
      c.tabIndex = k === this.cursor ? 0 : -1;
    });
    this.syncCellInfo();
    (this.grid.children[this.cursor] as HTMLElement).focus({ preventScroll: true });
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS };
    if (e.key in step) {
      e.preventDefault();
      this.moveTo(this.cursor + step[e.key]);
    } else if (e.key === "Enter") {
      e.preventDefault();
      this.openCell();
    } else if (e.key === "Tab") {
      e.preventDefault();
      const dir = e.shiftKey ? -1 : 1;
      let c = this.chapter;
      do c = ((c - 1 + dir + CHAPTER_COUNT) % CHAPTER_COUNT) + 1;
      while (!this.chapterHasLevels(c) && c !== this.chapter);
      this.setChapter(c);
    } else if (e.key === "Escape") {
      e.preventDefault();
      this.ctx.go({ name: "start" });
    }
  }

  focus(): void {
    (this.grid.children[this.cursor] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }

  dispose(): void {
    document.removeEventListener("keydown", this.onKey);
  }
}
