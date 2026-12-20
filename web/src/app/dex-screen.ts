// 도감: 만난 몬스터와 찾은 보물을 카드로 본다. ←→ 카드 넘기기 · ↑↓ 몬스터/보물 · Home·End 처음·끝 · Esc 처음.
// 못 만난 카드는 가려진다(이름 대신 ???). 열린 카드는 서버가 학생별로 저장한 것이라 다른 PC 에서도 같다.
import { CARD_GROUPS, CARDS, type DexCard, type DexFound } from "../dex.ts";
import { DexPreview } from "../dex-preview.ts";
import { el, keyHint } from "./dom.ts";
import { chapterOf, levelLabel, levelNumber } from "./levels.ts";
import type { AppContext, Screen } from "./screen.ts";

const GROUP_TITLE = { monster: "몬스터", treasure: "보물" } as const;

export class DexScreen implements Screen {
  readonly root = el("section", "screen dex");
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  private found: DexFound = new Map();
  /** 지금 가리키는 카드(CARDS 순서) */
  private at = 0;
  private readonly count = el("div", "dexcount");
  private readonly groups = el("div", "dexgroups");
  private readonly detail = el("div", "dexdetail");
  private readonly preview: DexPreview | null;
  private disposed = false;

  constructor(private readonly ctx: AppContext) {
    const box = el("div", "dexbox");
    const side = el("div", "dexside");
    this.preview = DexPreview.create();
    if (this.preview) {
      this.preview.canvas.dataset.role = "dex-preview";
      this.preview.canvas.setAttribute("aria-hidden", "true");
      side.append(this.preview.canvas);
    }
    this.detail.dataset.role = "dex-detail";
    this.detail.setAttribute("role", "status");
    side.append(this.detail);

    const main = el("div", "dexmain");
    this.count.dataset.role = "dex-count";
    main.append(el("h1", "", "도감"), this.count, this.groups);
    const foot = el("div", "foot");
    foot.append(keyHint(["←", "→"], "넘기기"), keyHint(["↑", "↓"], "몬스터·보물"), keyHint(["Home", "End"], "처음·끝"), keyHint(["Esc"], "처음"));
    main.append(foot);
    box.append(side, main);
    this.root.append(box);
    ctx.setCrumb("도감");
    this.paint();
    document.addEventListener("keydown", this.onKey);
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.found = await this.ctx.dex();
    } catch (e) {
      if (!this.disposed) this.detail.textContent = e instanceof Error && e.message ? e.message : "도감을 읽지 못했어요";
      return;
    }
    if (this.disposed) return;
    this.root.dataset.ready = "true";
    this.paint();
  }

  private card(): DexCard {
    return CARDS[this.at];
  }

  private isFound(c: DexCard): boolean {
    return this.found.has(c.id);
  }

  /** 못 만난 카드가 어디서 열리는지(깨야 할 단계). */
  private where(c: DexCard): string {
    const n = levelNumber(c.level);
    const label = n !== null && chapterOf(n) !== null ? levelLabel(c.level) : "숨은 던전";
    return c.type === "monster" ? `${label} 단계를 깨면 만나요` : `${label} 단계에서 보물을 주우면 찾아요`;
  }

  private paint(): void {
    const opened = CARDS.filter((c) => this.isFound(c)).length;
    this.count.textContent = `${opened} / ${CARDS.length}`;
    this.count.setAttribute("aria-label", `모은 카드 ${opened}장, 전체 ${CARDS.length}장`);
    this.groups.replaceChildren(
      ...CARD_GROUPS.map((g) => {
        const sec = el("div", "dexgroup");
        sec.setAttribute("role", "group");
        sec.setAttribute("aria-label", GROUP_TITLE[g.type]);
        sec.dataset.group = g.type;
        sec.append(el("h2", "", GROUP_TITLE[g.type]));
        const row = el("div", "dexrow");
        for (const c of g.cards) {
          const open = this.isFound(c);
          const cur = CARDS[this.at] === c;
          const b = el("button", `dexcard ${c.type}${open ? " open" : " hidden"}${cur ? " cur" : ""}`);
          b.type = "button";
          b.tabIndex = cur ? 0 : -1;
          b.dataset.card = c.id;
          b.dataset.open = String(open);
          if (cur) b.setAttribute("aria-current", "true");
          b.setAttribute("aria-label", open ? c.name : "아직 만나지 못한 카드");
          b.append(el("b", "", open ? c.name : "???"));
          b.onclick = () => this.go(CARDS.indexOf(c));
          row.append(b);
        }
        sec.append(row);
        return sec;
      }),
    );
    this.paintDetail();
    this.root.querySelector<HTMLElement>(".dexcard.cur")?.focus({ preventScroll: true });
  }

  private paintDetail(): void {
    const c = this.card();
    const open = this.isFound(c);
    this.preview?.show(open ? c.asset : null);
    const day = (this.found.get(c.id) ?? "").slice(0, 10);
    this.detail.replaceChildren(
      el("b", "dexname", open ? c.name : "???"),
      el("span", "dexline", open ? c.line : this.where(c)),
      ...(open && day ? [el("small", "dexday", day)] : []),
    );
    this.detail.dataset.open = String(open);
    this.detail.dataset.card = c.id;
  }

  private go(index: number): void {
    this.at = Math.max(0, Math.min(CARDS.length - 1, index));
    this.paint();
  }

  /** 다른 묶음(몬스터↔보물)으로 가면 같은 자리(없으면 끝)의 카드로 간다. */
  private toGroup(delta: number): void {
    const cur = this.card();
    const gi = CARD_GROUPS.findIndex((g) => g.type === cur.type);
    const next = CARD_GROUPS[gi + delta];
    if (!next) return;
    const pos = Math.min(CARD_GROUPS[gi].cards.indexOf(cur), next.cards.length - 1);
    this.go(CARDS.indexOf(next.cards[pos]));
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    // 위 막대의 단추·선택칸에 초점이 있으면 키는 그쪽 일이다
    if (e.target instanceof HTMLElement && e.target.closest("header, a[href], select, summary")) return;
    switch (e.key) {
      case "ArrowLeft":
        this.go(this.at - 1);
        break;
      case "ArrowRight":
        this.go(this.at + 1);
        break;
      case "ArrowUp":
        this.toGroup(-1);
        break;
      case "ArrowDown":
        this.toGroup(1);
        break;
      case "Home":
        this.go(0);
        break;
      case "End":
        this.go(CARDS.length - 1);
        break;
      case "Escape":
        e.preventDefault();
        this.ctx.go({ name: "start" });
        return;
      default:
        return;
    }
    e.preventDefault();
  }

  focus(): void {
    this.root.querySelector<HTMLElement>(".dexcard.cur")?.focus({ preventScroll: true });
  }

  dispose(): void {
    this.disposed = true;
    document.removeEventListener("keydown", this.onKey);
    this.preview?.dispose();
  }
}
