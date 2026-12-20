// 모험가 꾸미기: 투구·망토·색을 키보드로 고른다. 모은 별이 문턱을 넘은 값만 고를 수 있고, 별은 쓰지 않는다.
// ↑↓ 칸 · ←→ 값 · Enter 정하기 · Esc 처음. 고른 것은 학생별로 저장돼(로그인하면 서버) 다른 PC 에서도 보인다.
import { LookPreview } from "../look-preview.ts";
import { SLOTS, totalStars, type Look, type LookOption } from "../look.ts";
import { el, keyHint } from "./dom.ts";
import type { AppContext, Screen } from "./screen.ts";

export class LookScreen implements Screen {
  readonly root = el("section", "screen look");
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  private readonly stars: number;
  private chosen: Look;
  private row = 0;
  private col = 0;
  private readonly rows = el("div", "looklist");
  private readonly note = el("div", "looknote");
  private readonly preview: LookPreview | null;
  private busy = false;

  constructor(private readonly ctx: AppContext) {
    this.stars = totalStars(ctx.progress());
    this.chosen = { ...ctx.look() };
    // 처음 커서는 지금 고른 값 위에
    this.col = Math.max(0, SLOTS[0].options.findIndex((o) => o.id === this.chosen[SLOTS[0].id]));

    const box = el("div", "lookbox");
    const side = el("div", "lookside");
    this.preview = LookPreview.create();
    if (this.preview) {
      this.preview.canvas.dataset.role = "look-preview";
      this.preview.canvas.setAttribute("aria-hidden", "true");
      side.append(this.preview.canvas);
    }
    const stars = el("div", "lookstars");
    stars.dataset.role = "look-stars";
    stars.setAttribute("aria-label", `모은 별 ${this.stars}개`);
    stars.append(el("span", "star", "★"), ` ${this.stars}`);
    side.append(stars);

    const main = el("div", "lookmain");
    main.append(el("h1", "", "꾸미기"), this.rows, this.note);
    this.note.setAttribute("role", "status");
    this.note.dataset.role = "look-note";
    const foot = el("div", "foot");
    foot.append(keyHint(["↑", "↓"], "칸"), keyHint(["←", "→"], "값"), keyHint(["Enter"], "정하기"), keyHint(["Esc"], "처음"));
    main.append(foot);
    box.append(side, main);
    this.root.append(box);
    ctx.setCrumb("꾸미기");
    this.paint();
    this.showPreview(this.chosen);
    document.addEventListener("keydown", this.onKey);
  }

  private optionAt(row = this.row, col = this.col): LookOption {
    return SLOTS[row].options[col];
  }

  private unlocked(o: LookOption): boolean {
    return this.stars >= o.stars;
  }

  private paint(): void {
    this.rows.replaceChildren(
      ...SLOTS.map((slot, r) => {
        const line = el("div", "lookrow");
        line.setAttribute("role", "radiogroup");
        line.setAttribute("aria-label", slot.name);
        line.dataset.slot = slot.id;
        line.append(el("span", "lookslot", slot.name));
        const opts = el("div", "lookopts");
        slot.options.forEach((o, c) => {
          const open = this.unlocked(o);
          const on = this.chosen[slot.id] === o.id;
          const b = el("button", `opt${on ? " on" : ""}${open ? "" : " lock"}${r === this.row && c === this.col ? " cur" : ""}`);
          b.type = "button";
          b.tabIndex = r === this.row && c === this.col ? 0 : -1;
          b.setAttribute("role", "radio");
          b.setAttribute("aria-checked", String(on));
          if (!open) b.setAttribute("aria-disabled", "true");
          b.setAttribute("aria-label", open ? o.name : `${o.name}, 잠김. 별 ${o.stars}개부터`);
          b.dataset.option = o.id;
          b.dataset.open = String(open);
          b.append(el("b", "", o.name));
          if (!open) b.append(el("small", "", `★ ${o.stars}`));
          b.onclick = () => {
            this.row = r;
            this.col = c;
            this.moved();
            void this.pick();
          };
          opts.append(b);
        });
        line.append(opts);
        return line;
      }),
    );
    this.focusCursor();
  }

  private focusCursor(): void {
    this.rows.querySelectorAll<HTMLElement>(".opt")[this.flat()]?.focus({ preventScroll: true });
  }

  private flat(): number {
    let n = 0;
    for (let r = 0; r < this.row; r++) n += SLOTS[r].options.length;
    return n + this.col;
  }

  /** 커서가 값 위에 있으면 그 값을 입혀 보인다(잠긴 값은 지금 모양 그대로). */
  private showPreview(look: Look): void {
    this.preview?.show(look);
  }

  private moved(): void {
    const slot = SLOTS[this.row];
    const o = this.optionAt();
    this.note.textContent = "";
    this.showPreview(this.unlocked(o) ? { ...this.chosen, [slot.id]: o.id } : this.chosen);
    this.rows.querySelectorAll<HTMLElement>(".opt").forEach((b, i) => {
      b.classList.toggle("cur", i === this.flat());
      b.tabIndex = i === this.flat() ? 0 : -1;
    });
    this.focusCursor();
  }

  private async pick(): Promise<void> {
    if (this.busy) return;
    const slot = SLOTS[this.row];
    const o = this.optionAt();
    if (!this.unlocked(o)) {
      this.note.textContent = `별 ${o.stars}개를 모으면 열려요 (지금 ${this.stars}개)`;
      return;
    }
    if (this.chosen[slot.id] === o.id) return;
    this.busy = true;
    try {
      await this.ctx.pickLook({ ...this.chosen, [slot.id]: o.id });
      this.chosen = { ...this.ctx.look() };
      this.note.textContent = `${slot.name}: ${o.name}`;
      this.paint();
      this.showPreview(this.chosen);
    } catch (e) {
      this.note.textContent = e instanceof Error && e.message ? e.message : "저장하지 못했어요";
    } finally {
      this.busy = false;
    }
  }

  /** 다른 칸으로 가면 커서는 그 칸에서 지금 고른 값 위에 선다. */
  private toRow(row: number): void {
    this.row = row;
    this.col = Math.max(0, SLOTS[row].options.findIndex((o) => o.id === this.chosen[SLOTS[row].id]));
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    // 위 막대의 단추·선택칸에 초점이 있으면 Enter 는 그쪽 일이다
    if (e.key === "Enter" && e.target instanceof HTMLElement && e.target.closest("header, a[href], select, summary")) return;
    const last = (r: number) => SLOTS[r].options.length - 1;
    switch (e.key) {
      case "ArrowLeft":
        this.col = Math.max(0, this.col - 1);
        break;
      case "ArrowRight":
        this.col = Math.min(last(this.row), this.col + 1);
        break;
      case "ArrowUp":
        this.toRow(Math.max(0, this.row - 1));
        break;
      case "ArrowDown":
        this.toRow(Math.min(SLOTS.length - 1, this.row + 1));
        break;
      case "Enter":
        e.preventDefault();
        if (!e.repeat) void this.pick();
        return;
      case "Escape":
        e.preventDefault();
        this.ctx.go({ name: "start" });
        return;
      default:
        return;
    }
    e.preventDefault();
    this.moved();
  }

  focus(): void {
    this.focusCursor();
  }

  dispose(): void {
    document.removeEventListener("keydown", this.onKey);
    this.preview?.dispose();
  }
}
