import { complete, expandSnippet, type Completion } from "./completion.ts";
import { buildSource, canEdit, computeLayout, restoredSource, shiftRanges, type Range, type Visible } from "./layout";

export interface EditorLevel {
  startCode: string;
  visible: Visible;
  /** 열린 API id 목록 */
  api: string[];
  /** 그중 새로 열린 것(✨) */
  newApi?: string[];
}

export interface RunDetail {
  /** 학생 파일 전체 글(보이지 않는 틀 포함) */
  source: string;
}

/** Ctrl+Enter 가 내는 사건 이름. detail = RunDetail */
export const RUN_EVENT = "dungeon:run";

/** 키보드 전용 편집기. 보이는 범위 밖은 고칠 수 없고, `hero.` 뒤·낱말 접두어·Ctrl+Space 에 자동완성을 낸다. */
export class Editor {
  readonly root: HTMLElement;
  private readonly area: HTMLTextAreaElement;
  private readonly back: HTMLPreElement;
  private readonly gutter: HTMLPreElement;
  private readonly popup: HTMLUListElement;
  private readonly mark: HTMLDivElement;
  private markLine: number | null = null;
  private readonly prefix: string;
  private readonly suffix: string;
  private editable: Range[];
  private prev = "";
  private selHint = 0;
  private comp: Completion | null = null;
  private index = 0;

  constructor(private readonly level: EditorLevel, restored?: string) {
    const start = buildSource(level.startCode);
    const full = restoredSource(start, level.visible, restored) ?? start;
    const lay = computeLayout(full, level.visible);
    this.prefix = full.slice(0, lay.shown.start);
    this.suffix = full.slice(lay.shown.end);
    this.editable = lay.editable.map((r) => ({ start: r.start - lay.shown.start, end: r.end - lay.shown.start }));

    this.root = document.createElement("div");
    this.root.className = "editor";
    this.back = document.createElement("pre");
    this.back.className = "editor-back";
    this.back.setAttribute("aria-hidden", "true");
    this.gutter = document.createElement("pre");
    this.gutter.className = "editor-gutter";
    this.gutter.setAttribute("aria-hidden", "true");
    this.area = document.createElement("textarea");
    this.area.className = "editor-area";
    this.area.spellcheck = false;
    this.area.wrap = "off";
    this.area.setAttribute("autocapitalize", "off");
    this.area.setAttribute("aria-label", "코드");
    this.area.value = full.slice(lay.shown.start, lay.shown.end);
    this.popup = document.createElement("ul");
    this.popup.className = "editor-popup";
    this.popup.setAttribute("role", "listbox");
    this.popup.hidden = true;
    this.mark = document.createElement("div");
    this.mark.className = "editor-mark";
    this.mark.setAttribute("aria-hidden", "true");
    this.mark.hidden = true;
    this.root.append(this.mark, this.gutter, this.back, this.area, this.popup);
    this.prev = this.area.value;
    // 처음 커서: 고칠 수 있는 첫 줄의 끝
    const first = this.editable[0]?.start ?? 0;
    const nl = this.area.value.indexOf("\n", first);
    const caret = nl < 0 ? this.area.value.length : nl;
    this.area.setSelectionRange(caret, caret);

    this.area.addEventListener("beforeinput", () => {
      this.selHint = this.area.selectionStart;
    });
    this.area.addEventListener("input", () => this.onInput());
    this.area.addEventListener("keydown", (e) => this.onKey(e));
    this.area.addEventListener("blur", () => this.closePopup());
    this.area.addEventListener("scroll", () => {
      this.back.scrollTop = this.area.scrollTop;
      this.back.scrollLeft = this.area.scrollLeft;
      this.gutter.scrollTop = this.area.scrollTop;
      this.placeMark();
    });
    this.paintBack();
  }

  focus(): void {
    this.area.focus();
  }

  blur(): void {
    this.area.blur();
  }

  /** 지금 실행 중인 줄(편집기 기준 1부터)을 강조한다. null 이면 끈다. */
  highlightLine(line: number | null): void {
    this.markLine = line !== null && line >= 1 ? line : null;
    this.revealMark();
    this.placeMark();
  }

  /** 강조 줄이 편집기 보이는 칸 밖이면 가운데쯤으로 끌어온다(접혔다 펴져도 지금 줄이 보이게). */
  private revealMark(): void {
    if (this.markLine === null) return;
    const top = 10 + (this.markLine - 1) * 24;
    const h = this.area.clientHeight;
    if (h <= 0) return;
    if (top < this.area.scrollTop || top + 24 > this.area.scrollTop + h) {
      this.area.scrollTop = Math.max(0, top - (h - 24) / 2);
    }
  }

  private placeMark(): void {
    this.mark.hidden = this.markLine === null;
    if (this.markLine === null) return;
    this.mark.dataset.line = String(this.markLine);
    this.mark.style.top = `${10 + (this.markLine - 1) * 24 - this.area.scrollTop}px`;
  }

  /** 실행하는 동안 글을 못 고치게 잠근다. */
  setLocked(locked: boolean): void {
    this.area.readOnly = locked;
    this.closePopup();
  }

  /** 지금 편집기에 보이는 글이 학생 파일 전체 글(source())에서 차지하는 구간. 컴파일 오류의 줄 번호를 편집기 기준으로 바꾸는 데 쓴다. */
  shownRange(): Range {
    return { start: this.prefix.length, end: this.prefix.length + this.area.value.length };
  }

  /** 학생 파일 전체 글(보이지 않는 틀 포함) */
  source(): string {
    return this.prefix + this.area.value + this.suffix;
  }

  // ── 편집 ──────────────────────────────────────────────

  private onInput(): void {
    const old = this.prev;
    const cur = this.area.value;
    const sel = this.area.selectionStart;
    let cp = 0;
    const max = Math.min(old.length, cur.length);
    while (cp < max && old[cp] === cur[cp]) cp++;
    let cs = 0;
    while (cs < max - cp && old[old.length - 1 - cs] === cur[cur.length - 1 - cs]) cs++;
    const del0 = old.length - cp - cs;
    const ins0 = cur.length - cp - cs;

    // 같은 결과를 내는 자리가 여럿이면(같은 글자가 이어질 때) 허용되는 자리를 고른다.
    const candidates = [cp, this.selHint, cp - 1, cp - 2].filter((p) => p >= 0 && p <= cp);
    for (const p of candidates) {
      const shift = cp - p;
      const del = del0 + shift;
      const ins = ins0 + shift;
      if (old.slice(0, p) + cur.slice(p, p + ins) + old.slice(p + del) !== cur) continue;
      if (canEdit(this.editable, p, del)) {
        this.editable = shiftRanges(this.editable, p, del, ins);
        this.commit(sel);
        return;
      }
    }
    // 보이는 범위 밖을 고치는 입력은 무시한다.
    this.area.value = old;
    const caret = Math.min(this.selHint, old.length);
    this.area.setSelectionRange(caret, caret);
    this.closePopup();
  }

  /** 프로그램이 글을 바꾼다. 고칠 수 없는 자리면 아무것도 하지 않는다. */
  private replace(p: number, del: number, text: string, caret: number): boolean {
    if (!canEdit(this.editable, p, del)) return false;
    const v = this.area.value;
    this.area.value = v.slice(0, p) + text + v.slice(p + del);
    this.editable = shiftRanges(this.editable, p, del, text.length);
    this.area.setSelectionRange(caret, caret);
    this.commit(caret);
    return true;
  }

  private commit(caret: number): void {
    this.prev = this.area.value;
    this.paintBack();
    this.updatePopup(caret);
  }

  private paintBack(): void {
    const v = this.area.value;
    const frag = document.createDocumentFragment();
    let at = 0;
    for (const r of this.editable) {
      if (r.start > at) frag.append(span("lock", v.slice(at, r.start)));
      frag.append(span("", v.slice(r.start, r.end)));
      at = r.end;
    }
    if (at < v.length) frag.append(span("lock", v.slice(at)));
    frag.append("\n");
    this.back.replaceChildren(frag);
    this.gutter.textContent = Array.from({ length: v.split("\n").length }, (_, i) => i + 1).join("\n");
  }

  // ── 자동완성 ──────────────────────────────────────────

  private updatePopup(caret: number, force = false): void {
    const inEditable = canEdit(this.editable, caret, 0);
    const before = this.area.value.slice(0, caret);
    const tail = this.area.value.slice(caret) + this.suffix;
    this.comp = inEditable ? complete(before, this.level.api, this.level.newApi ?? [], { head: this.prefix, tail, force }) : null;
    this.index = 0;
    this.renderPopup();
  }

  private renderPopup(): void {
    if (!this.comp) {
      this.closePopup();
      return;
    }
    this.popup.replaceChildren(
      ...this.comp.candidates.map((c, i) => {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        li.dataset.id = c.entry.id;
        li.dataset.new = String(c.isNew);
        li.setAttribute("aria-selected", String(i === this.index));
        li.append(span("", `${c.isNew ? "✨ " : ""}${c.entry.label}`), span("detail", c.entry.detail));
        return li;
      }),
    );
    this.popup.hidden = false;
    this.popup.children[this.index]?.scrollIntoView({ block: "nearest" });
    // 커서 줄 아래에 둔다.
    const upto = this.area.value.slice(0, this.area.selectionStart).split("\n");
    this.popup.style.top = `calc(${upto.length} * 24px + 10px)`;
    this.popup.style.left = `calc(var(--gutter) + 12px + ${upto[upto.length - 1].length}ch)`;
  }

  private closePopup(): void {
    this.comp = null;
    this.popup.hidden = true;
  }

  private accept(): void {
    if (!this.comp) return;
    const cand = this.comp.candidates[this.index];
    const { text, caret } = expandSnippet(cand.entry.snippet);
    const from = this.comp.from;
    const sel = this.area.selectionStart;
    this.closePopup();
    this.replace(from, sel - from, text, from + caret);
    // 뼈대를 넣은 뒤에는 목록을 다시 띄우지 않는다. 단, `Direction.` 처럼 점에서 끝나면 이어서 고르게 연다.
    this.closePopup();
    if (this.area.value.slice(0, from + caret).endsWith(".")) this.updatePopup(from + caret);
  }

  // ── 키 ────────────────────────────────────────────────

  private onKey(e: KeyboardEvent): void {
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      this.root.dispatchEvent(
        new CustomEvent<RunDetail>(RUN_EVENT, { detail: { source: this.source() }, bubbles: true }),
      );
      return;
    }
    if (e.key === " " && e.ctrlKey && !e.altKey && !e.metaKey) {
      // Ctrl+Space: 지금 쓸 수 있는 이름 전체
      e.preventDefault();
      this.updatePopup(this.area.selectionStart, true);
      return;
    }
    if (this.comp) {
      const n = this.comp.candidates.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        this.index = (this.index + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
        this.renderPopup();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        this.accept();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        this.closePopup();
        return;
      }
    }
    if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      // 마우스 없이도 들여쓰기: Tab 은 공백 네 칸.
      e.preventDefault();
      const s = this.area.selectionStart;
      const en = this.area.selectionEnd;
      this.replace(s, en - s, "    ", s + 4);
    }
  }
}

function span(cls: string, text: string): HTMLSpanElement {
  const s = document.createElement("span");
  if (cls) s.className = cls;
  s.textContent = text;
  return s;
}
