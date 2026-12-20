import { complete, expandSnippet, type Completion } from "./completion.ts";
import { describeLines, droppedNote, lineKinds, type LineKind } from "./editor-lines.ts";
import { buildSource, canEdit, computeLayout, editCells, joinSource, restoredSource, selectAllTarget, selectCells, shiftRanges, type Range, type Visible } from "./layout";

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

/** 코드 칸에서 Esc 로 나왔다는 사건 이름(칸 밖 버튼으로 초점을 옮기는 건 화면이 한다). */
export const LEAVE_EVENT = "dungeon:leave-code";

/** 키보드 전용 편집기. 보이는 범위 밖은 고칠 수 없고, `hero.` 뒤·낱말 접두어·Ctrl+Space 에 자동완성을 낸다. */
export class Editor {
  readonly root: HTMLElement;
  private readonly area: HTMLTextAreaElement;
  private readonly back: HTMLPreElement;
  private readonly gutter: HTMLPreElement;
  private readonly popup: HTMLUListElement;
  private readonly mark: HTMLDivElement;
  /** 잠긴 곳에 입력했을 때 뜨는 알림(보이는 글 + 낭독 알림) */
  private readonly notice: HTMLDivElement;
  private noticeTimer = 0;
  /** 커서가 있는 줄의 종류가 바뀌면 낭독기가 읽어 주는 줄(보이지 않는다) */
  private readonly lineState: HTMLDivElement;
  private lastLine: { line: number; kind: LineKind } | null = null;
  private locked = false;
  /** 지금 떠 있는 알림이 Ctrl+A 의 「잠긴 줄은 안 지워져요」 미리 안내다(#207 3): 다음 입력이 받아들여지면 거둔다 */
  private keepNoteUp = false;
  /** 지금 받는 입력이 글자를 넣는 것이다(지우기만이 아니다) */
  private typingNow = false;
  private markLine: number | null = null;
  private prefix: string;
  private suffix: string;
  private editable: Range[];
  private prev = "";
  private selHint = 0;
  /** Ctrl+A 가 빈 칸에 머물렀던 커서 자리(그 뒤 입력이 없을 때만 유효, 없으면 -1). 이어 누르면 글 전체(#209 2) */
  private heldAt = -1;
  /** 입력 직전에 고른 곳: 잠긴 줄을 건드려 막힌 입력은 이 선택을 그대로 되돌려 놓는다(커서만 글 앞으로 가지 않게). */
  private selFresh = false;
  private selBefore: { start: number; end: number; dir: "forward" | "backward" | "none" } = { start: 0, end: 0, dir: "none" };
  /** ↑↓ 로 줄을 옮길 때 기억하는 칸(짧은 줄을 지나도 원래 칸으로 돌아오게). at = 그 칸을 만든 커서 자리 */
  private goal: { col: number; at: number } | null = null;
  private comp: Completion | null = null;
  private index = 0;
  /** 마지막 실행 뒤 잠긴 줄 때문에 버려진 입력 수 · 그동안 들어간 입력이 하나라도 있었는가(결과 창이 말한다) */
  private dropped = 0;
  private applied = false;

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
    this.area.wrap = "soft";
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
    this.notice = document.createElement("div");
    this.notice.className = "editor-notice";
    this.notice.dataset.role = "editor-notice";
    this.notice.setAttribute("role", "status");
    this.notice.hidden = true;
    this.lineState = document.createElement("div");
    this.lineState.className = "sr-only";
    this.lineState.dataset.role = "line-state";
    this.lineState.setAttribute("role", "status");
    this.root.append(this.mark, this.gutter, this.back, this.area, this.popup, this.notice, this.lineState);
    this.prev = this.area.value;
    // 처음 커서: 고칠 수 있는 첫 줄의 끝
    const first = this.editable[0]?.start ?? 0;
    const nl = this.area.value.indexOf("\n", first);
    const caret = nl < 0 ? this.area.value.length : nl;
    this.area.setSelectionRange(caret, caret);

    this.area.addEventListener("beforeinput", () => {
      this.selHint = this.area.selectionStart;
      this.selBefore = { start: this.area.selectionStart, end: this.area.selectionEnd, dir: this.area.selectionDirection };
      this.selFresh = true;
    });
    this.area.addEventListener("input", () => this.onInput());
    this.area.addEventListener("keydown", (e) => this.onKey(e));
    this.area.addEventListener("blur", () => this.closePopup());
    this.area.addEventListener("keyup", () => this.announceLine());
    this.area.addEventListener("mouseup", () => this.announceLine());
    this.area.addEventListener("scroll", () => {
      this.back.scrollTop = this.area.scrollTop;
      this.gutter.scrollTop = this.area.scrollTop;
      this.placeMark();
    });
    this.paintBack();
    // 칸 폭이 바뀌면 줄바꿈도 바뀐다: 번호 칸 높이·강조 위치를 다시 맞춘다
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => this.syncRows()).observe(this.area);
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
    const row = this.markLine === null ? undefined : (this.back.children[this.markLine - 1] as HTMLElement | undefined);
    if (!row) return;
    const top = row.offsetTop;
    const rowH = row.offsetHeight;
    const h = this.area.clientHeight;
    if (h <= 0) return;
    if (top < this.area.scrollTop || top + rowH > this.area.scrollTop + h) {
      this.area.scrollTop = Math.max(0, top - (h - rowH) / 2);
    }
  }

  private placeMark(): void {
    const row = this.markLine === null ? undefined : (this.back.children[this.markLine - 1] as HTMLElement | undefined);
    this.mark.hidden = !row;
    if (!row || this.markLine === null) return;
    this.mark.dataset.line = String(this.markLine);
    // 줄바꿈된 줄은 그 줄 전체(여러 행)를 강조한다
    this.mark.style.top = `${row.offsetTop - this.area.scrollTop}px`;
    this.mark.style.height = `${row.offsetHeight}px`;
  }

  /** 줄바꿈으로 줄 하나가 여러 행이 되면 번호 칸도 그만큼 높게 한다(번호는 줄의 첫 행에 선다). */
  private syncRows(): void {
    const rows = Array.from(this.back.children) as HTMLElement[];
    const heights = rows.map((r) => r.offsetHeight);
    Array.from(this.gutter.children).forEach((n, i) => {
      (n as HTMLElement).style.height = `${heights[i] ?? 24}px`;
    });
    this.placeMark();
  }

  /** 편집기 줄(1부터)이 잠긴 줄인가. */
  isLockedLine(line: number): boolean {
    return lineKinds(this.area.value, this.editable)[line - 1] === "lock";
  }

  /** 편집기 줄(1부터)이 칸 안에 보이도록 끌어온다(컴파일 오류가 가리키는 줄이 위·아래 스크롤 밖에 있어도 보이게). */
  revealLine(line: number): void {
    const row = this.back.children[line - 1] as HTMLElement | undefined;
    const h = this.area.clientHeight;
    if (!row || h <= 0) return;
    const top = row.offsetTop;
    if (top < this.area.scrollTop || top + row.offsetHeight > this.area.scrollTop + h) {
      this.area.scrollTop = Math.max(0, top - (h - row.offsetHeight) / 2);
    }
  }

  /** 실행하는 동안 글을 못 고치게 잠근다. */
  setLocked(locked: boolean): void {
    this.locked = locked;
    this.area.readOnly = locked;
    this.closePopup();
  }

  /** 지금 편집기에 보이는 글이 학생 파일 전체 글(source())에서 차지하는 구간. 컴파일 오류의 줄 번호를 편집기 기준으로 바꾸는 데 쓴다. */
  shownRange(): Range {
    return { start: this.prefix.length, end: this.prefix.length + this.area.value.length };
  }

  /** 편집기를 단계의 처음 코드(초안)로 돌린다. 마지막으로 실행한 코드는 다음 실행 전까지 진도에 그대로 남는다. */
  resetToStart(): void {
    if (this.locked) return;
    const full = buildSource(this.level.startCode);
    const lay = computeLayout(full, this.level.visible);
    this.prefix = full.slice(0, lay.shown.start);
    this.suffix = full.slice(lay.shown.end);
    this.editable = lay.editable.map((r) => ({ start: r.start - lay.shown.start, end: r.end - lay.shown.start }));
    this.area.value = full.slice(lay.shown.start, lay.shown.end);
    const first = this.editable[0]?.start ?? 0;
    const nl = this.area.value.indexOf("\n", first);
    const caret = nl < 0 ? this.area.value.length : nl;
    this.area.setSelectionRange(caret, caret);
    this.commit(caret);
    this.dropped = 0;
    this.applied = false;
    this.say("처음 코드로 돌렸어요");
  }

  /** 마지막 실행 뒤 버려진 입력이 있으면 그 사실과 고칠 수 있는 줄을 말하는 글(없으면 ""). 부르면 센 값을 비운다. */
  takeDroppedNote(): string {
    const note = droppedNote(this.dropped, lineKinds(this.area.value, this.editable), !this.applied);
    this.dropped = 0;
    this.applied = false;
    return note;
  }

  /** 학생 파일 전체 글(보이지 않는 틀 포함) */
  source(): string {
    return joinSource(this.prefix, this.area.value, this.suffix);
  }

  // ── 편집 ──────────────────────────────────────────────

  private onInput(): void {
    this.goal = null;
    this.heldAt = -1;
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

    // 고른 글이 있었으면 그 선택이 바뀐 곳이다. 앞뒤 글자가 같아 비교만으로는 자리가 갈리는 경우(고른 글 앞뒤가 같은 글자)에도 틀리지 않는다(#190).
    const b = this.selBefore;
    const fresh = this.selFresh;
    this.selFresh = false;
    const selDel = fresh ? b.end - b.start : 0;
    const selIns = cur.length - (old.length - selDel);
    if (selDel > 0 && selIns >= 0 && old.slice(0, b.start) + cur.slice(b.start, b.start + selIns) + old.slice(b.end) === cur) {
      if (canEdit(this.editable, b.start, selDel)) {
        this.editable = shiftRanges(this.editable, b.start, selDel, selIns);
        this.typingNow = selIns > 0;
        this.commit(sel);
        return;
      }
      // 고른 글이 잠긴 줄에 걸쳤으면 아래 비교가 같은 글을 되채운 부분(붙여넣기·덮어쓰기)을 걸러 받는다
    }
    // 같은 결과를 내는 자리가 여럿이면(같은 글자가 이어질 때) 허용되는 자리를 고른다.
    // 고칠 칸 끝에서 친 글자가 바로 뒤 잠긴 줄의 들여쓰기 공백과 같은 글자면(칸 끝 공백) 앞뒤 비교는 그 공백만큼 뒤로 밀린 자리를 가리킨다:
    // 그 자리는 잠긴 줄 안이라, 공백만 사라지고 나머지 글자는 들어가는 일이 없도록 글자를 친 자리에서 옮기지 않은 꼴도 같이 본다.
    const candidates = [cp, this.selHint, cp - 1, cp - 2].filter((p) => p >= 0 && p <= cp);
    for (const p of candidates) {
      const shift = cp - p;
      for (const [del, ins] of [[del0 + shift, ins0 + shift], [del0, ins0]] as const) {
        if (old.slice(0, p) + cur.slice(p, p + ins) + old.slice(p + del) !== cur) continue;
        if (canEdit(this.editable, p, del)) {
          this.editable = shiftRanges(this.editable, p, del, ins);
          this.typingNow = ins > 0;
          this.commit(sel);
          return;
        }
      }
    }
    this.rejectInput(old);
  }

  /** 잠긴 줄을 고치는 입력은 무시하고, 말없이 사라지지 않게 알린다. 실행 결과도 이어서 말하게 센다. */
  private rejectInput(old: string): void {
    this.dropped++;
    this.typingNow = false;
    this.say(`잠긴 줄은 고칠 수 없어요. ${describeLines(lineKinds(old, this.editable))}`, false, "warn");
    this.area.value = old;
    const b = this.selBefore;
    this.area.setSelectionRange(Math.min(b.start, old.length), Math.min(b.end, old.length), b.dir);
    this.closePopup();
  }

  /** 프로그램이 글을 바꾼다. 고칠 수 없는 자리면 아무것도 하지 않는다. */
  private replace(p: number, del: number, text: string, caret: number): boolean {
    if (!canEdit(this.editable, p, del)) return false;
    const v = this.area.value;
    this.area.value = v.slice(0, p) + text + v.slice(p + del);
    this.editable = shiftRanges(this.editable, p, del, text.length);
    this.area.setSelectionRange(caret, caret);
    this.typingNow = text.length > 0;
    this.commit(caret);
    return true;
  }

  /**
   * 고칠 칸 끝은 잠긴 줄 바로 앞이다. 칸의 마지막 글자가 줄바꿈이 아니면(칸을 통째로 덮어쓴 글이 줄바꿈 없이 끝날 때) 그 글이 잠긴 줄 머리에 붙어
   * 「}    @Override」처럼 한 줄이 된다 — 줄바꿈을 칸 끝에 하나 채워 잠긴 줄이 늘 제 줄에 서게 한다. 커서는 칸 안 글 끝에 그대로 둔다.
   */
  private sealSeams(caret: number): number {
    let at = caret;
    let changed = false;
    for (let i = 0; i < this.editable.length; i++) {
      const r = this.editable[i];
      const v = this.area.value;
      if (r.end <= r.start || r.end >= v.length || v[r.end - 1] === "\n") continue;
      this.area.value = v.slice(0, r.end) + "\n" + v.slice(r.end);
      this.editable = shiftRanges(this.editable, r.end, 0, 1);
      if (at > r.end) at++;
      changed = true;
    }
    if (changed) this.area.setSelectionRange(at, at);
    return at;
  }

  private commit(caret: number): void {
    this.applied = true;
    // Ctrl+A 뒤 고칠 칸에 글자를 치면 칸에는 들어갔는데 「지울 수 없어요」 가 남아 무엇이 거부됐는지 헷갈렸다(#207 3).
    // 글자가 받아들여졌으면 미리 한 안내는 거둔다. 지우기만 했으면 틀이 남은 까닭이라 그대로 둔다(#199 1).
    // typingNow 는 받아들인 쪽 값(들어간 글자 수)으로 정한다: 앞뒤 공통 글자를 깎은 값은 칸 첫 글자와 같은 공백·끝 줄바꿈과 같은 Enter 에서 0 이 된다(#209 1).
    if (this.keepNoteUp && this.typingNow) this.hideNotice();
    this.typingNow = false;
    caret = this.sealSeams(caret);
    this.prev = this.area.value;
    this.paintBack();
    this.updatePopup(caret);
  }

  /** 글 줄마다 칸 하나(.ln): 잠긴 곳·고칠 곳으로 색을 나누고, 번호 칸도 같은 줄 수로 만든다. */
  private paintBack(): void {
    const v = this.area.value;
    const rows = document.createDocumentFragment();
    const nums = document.createDocumentFragment();
    let off = 0;
    v.split("\n").forEach((text, i) => {
      const end = off + text.length;
      const row = document.createElement("div");
      row.className = "ln";
      let at = off;
      for (const r of this.editable) {
        const from = Math.max(r.start, off);
        const to = Math.min(r.end, end);
        if (to <= from) continue;
        if (from > at) row.append(span("lock", v.slice(at, from)));
        row.append(span("", v.slice(from, to)));
        at = to;
      }
      if (at < end) row.append(span("lock", v.slice(at, end)));
      if (!text) row.append(document.createElement("br"));
      rows.append(row);
      const n = document.createElement("div");
      n.className = "ln";
      n.textContent = String(i + 1);
      nums.append(n);
      off = end + 1;
    });
    this.back.replaceChildren(rows);
    this.gutter.replaceChildren(nums);
    this.syncRows();
    // 칸 이름이 어느 줄을 고칠 수 있는지 말한다(줄마다 이름을 붙일 수 없어서)
    this.area.setAttribute("aria-label", `코드 — ${describeLines(lineKinds(v, this.editable))}${this.cellCount() > 1 ? " · Alt+위아래 화살표로 고칠 칸 사이를 옮겨요" : ""}`);
  }

  /**
   * 알림을 잠깐 보인다(낭독기도 읽는다). 코드 칸 밖(Alt+H 처럼 칸이 하는 일이 아닌 안내)도 쓴다.
   * `tone`: 안내(기본, 강조색)와 거부(`warn`, 붉은색). 받은 입력을 물리쳤을 때만 붉게 한다 — Ctrl+A 미리 안내·칸 옮김 같은 안내가 오류로 읽히지 않게(#215 3).
   */
  say(text: string, visualOnly = false, tone: "info" | "warn" = "info"): void {
    this.keepNoteUp = text === LOCKED_KEEP_NOTE;
    this.notice.dataset.tone = tone;
    // 낭독기에는 이미 다른 알림 영역이 같은 글을 읽어 준다면 두 번 읽히지 않게 눈으로만 보인다
    if (visualOnly) this.notice.setAttribute("aria-hidden", "true");
    else this.notice.removeAttribute("aria-hidden");
    this.notice.textContent = text;
    this.notice.hidden = false;
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => this.hideNotice(), 5000);
  }

  private hideNotice(): void {
    window.clearTimeout(this.noticeTimer);
    this.keepNoteUp = false;
    this.notice.hidden = true;
  }

  /** 커서가 잠긴 줄에서 고칠 수 있는 줄로(또는 반대로) 건너가면 낭독기에 알린다. */
  private announceLine(): void {
    const v = this.area.value;
    const line = v.slice(0, this.area.selectionStart).split("\n").length;
    const kind = lineKinds(v, this.editable)[line - 1];
    if (!kind || (this.lastLine?.kind === kind && this.lastLine.line === line)) return;
    const kindChanged = this.lastLine?.kind !== kind;
    this.lastLine = { line, kind };
    if (kindChanged) this.lineState.textContent = kind === "lock" ? `${line}줄, 잠긴 줄` : `${line}줄, 고칠 수 있는 줄`;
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
    // 커서 아래에 둔다(줄바꿈된 줄이어도 커서가 실제 선 자리 기준).
    const at = this.caretPoint();
    this.popup.style.top = `${at.bottom}px`;
    this.popup.style.left = `${at.left}px`;
  }

  /** 커서의 화면 자리(편집기 왼쪽 위 기준). 뒤 글 층에서 같은 글자를 재서 줄바꿈과 스크롤이 이미 들어 있다. */
  private caretPoint(): { left: number; bottom: number } {
    const root = this.root.getBoundingClientRect();
    const caret = this.area.selectionStart;
    const before = this.area.value.slice(0, caret).split("\n");
    const row = this.back.children[before.length - 1] as HTMLElement | undefined;
    const col = before[before.length - 1].length;
    const fallback = row ? row.getBoundingClientRect() : root;
    let rect: { left: number; bottom: number } = { left: fallback.left, bottom: fallback.top + 24 };
    if (row) {
      const texts = Array.from(row.querySelectorAll("span"), (e) => e.firstChild).filter((n): n is Text => n instanceof Text);
      let seen = 0;
      let found = false;
      texts.forEach((node, i) => {
        if (found) return;
        const len = node.length;
        const last = i === texts.length - 1;
        if (col < seen + len || (last && col === seen + len)) {
          const k = col - seen;
          const range = document.createRange();
          range.setStart(node, k < len ? k : k - 1);
          range.setEnd(node, k < len ? k + 1 : k);
          const r = range.getBoundingClientRect();
          rect = { left: k < len ? r.left : r.right, bottom: r.bottom };
          found = true;
        } else seen += len;
      });
    }
    return { left: rect.left - root.left, bottom: rect.bottom - root.top };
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

  /** 고칠 수 있는 칸(이어진 고칠 수 있는 구간)의 수. 둘 이상이면 Alt+↑↓ 로 칸 사이를 옮긴다. */
  cellCount(): number {
    return editCells(this.area.value, this.editable).length;
  }

  /**
   * 칸 안에서 글을 쓰기 시작할 자리: 칸 안 마지막 주석 줄 바로 아래가 빈 줄이면 그 줄 끝(처음 코드가 비워 둔 자리), 아니면 그 주석 줄 끝, 주석이 없으면 칸 첫 줄 끝.
   * 처음 커서(고칠 수 있는 첫 줄의 끝)와 같은 규칙의 확장이다.
   */
  private writeSpot(r: Range): number {
    const v = this.area.value;
    const end = Math.min(r.end, v.length);
    const lines: { from: number; to: number }[] = [];
    for (let from = v.lastIndexOf("\n", r.start - 1) + 1; from <= end; ) {
      // 칸이 줄 처음에서 끝나면(닫는 `}` 줄 바로 앞) 그 자리의 빈 조각은 줄이 아니다 — 쓸 자리로 잡으면 `}` 앞에 붙는다
      if (from === end && end > r.start && v[end - 1] === "\n") break;
      const nl = v.indexOf("\n", from);
      const to = nl < 0 ? v.length : nl;
      if (to >= r.start) lines.push({ from: Math.max(from, r.start), to: Math.min(to, end) });
      if (nl < 0) break;
      from = nl + 1;
    }
    let last = -1;
    lines.forEach((l, i) => {
      if (v.slice(l.from, l.to).trim().startsWith("//")) last = i;
    });
    if (last < 0) return lines[0]?.to ?? r.start;
    const next = lines[last + 1];
    return next && v.slice(next.from, next.to).trim() === "" ? next.to : lines[last].to;
  }

  /** Alt+↑ · Alt+↓: 이전·다음 고칠 수 있는 칸으로 커서를 옮긴다(잠긴 줄 때문에 마우스 없이는 못 닿던 칸, #201 3). 끝에서는 처음 칸으로 돈다. */
  private cellKey(e: KeyboardEvent): boolean {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
    e.preventDefault();
    this.closePopup();
    const cells = editCells(this.area.value, this.editable);
    if (cells.length < 2) {
      this.say("고칠 수 있는 칸이 하나뿐이에요");
      return true;
    }
    const caret = this.area.selectionEnd;
    const now = cells.findIndex((r) => r.start <= caret && caret <= r.end);
    const down = e.key === "ArrowDown";
    let to: number;
    if (now >= 0) to = (now + (down ? 1 : cells.length - 1)) % cells.length;
    else if (down) to = Math.max(0, cells.findIndex((r) => r.start > caret));
    else to = cells.reduce((at, r, i) => (r.end < caret ? i : at), cells.length - 1);
    const spot = this.writeSpot(cells[to]);
    this.area.setSelectionRange(spot, spot);
    this.goal = null;
    const line = (at: number) => this.area.value.slice(0, at).split("\n").length;
    const first = line(cells[to].start);
    const last = line(Math.max(cells[to].start, cells[to].end - 1));
    this.say(`고칠 칸 ${to + 1}/${cells.length} · ${first === last ? `${first}줄` : `${first}–${last}줄`}`);
    this.announceLine();
    return true;
  }

  /**
   * Home·End(맥은 ⌘←·⌘→)·Shift 를 더한 것은 줄 번호가 붙은 줄(논리 줄)의 처음·끝으로 간다.
   * 브라우저 기본은 줄바꿈된 긴 줄에서 화면 줄의 처음·끝이라 줄 번호와 어긋난다(#144).
   */
  private lineEdgeKey(e: KeyboardEvent): boolean {
    if (e.altKey) return false;
    const home = (e.key === "Home" && !e.ctrlKey && !e.metaKey) || (e.key === "ArrowLeft" && e.metaKey && !e.ctrlKey);
    const end = (e.key === "End" && !e.ctrlKey && !e.metaKey) || (e.key === "ArrowRight" && e.metaKey && !e.ctrlKey);
    if (!home && !end) return false;
    e.preventDefault();
    this.closePopup();
    const v = this.area.value;
    const backward = this.area.selectionDirection === "backward";
    const head = backward ? this.area.selectionStart : this.area.selectionEnd;
    const anchor = backward ? this.area.selectionEnd : this.area.selectionStart;
    let target: number;
    if (home) target = head === 0 ? 0 : v.lastIndexOf("\n", head - 1) + 1;
    else {
      const nl = v.indexOf("\n", head);
      target = nl < 0 ? v.length : nl;
    }
    if (!e.shiftKey) this.area.setSelectionRange(target, target);
    else this.area.setSelectionRange(Math.min(anchor, target), Math.max(anchor, target), target < anchor ? "backward" : "forward");
    return true;
  }

  /**
   * ↑↓ 는 줄 번호가 붙은 줄(논리 줄) 하나씩 옮긴다. 브라우저 기본은 줄바꿈된 줄에서 화면 줄 하나씩이라 줄 번호와 어긋난다(#152).
   * 칸은 처음 누를 때의 칸을 기억해, 짧은 줄을 지나도 긴 줄에서는 원래 칸으로 돌아온다. 첫 줄의 ↑ 는 글 맨 앞, 끝 줄의 ↓ 는 글 맨 끝.
   */
  private lineVerticalKey(e: KeyboardEvent): boolean {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.altKey || e.ctrlKey || e.metaKey) return false;
    e.preventDefault();
    const v = this.area.value;
    const backward = this.area.selectionDirection === "backward";
    const head = backward ? this.area.selectionStart : this.area.selectionEnd;
    const anchor = backward ? this.area.selectionEnd : this.area.selectionStart;
    const start = head === 0 ? 0 : v.lastIndexOf("\n", head - 1) + 1;
    const col = this.goal && this.goal.at === head ? this.goal.col : head - start;
    let target: number;
    if (e.key === "ArrowUp") {
      if (start === 0) target = 0;
      else {
        const prev = start === 1 ? 0 : v.lastIndexOf("\n", start - 2) + 1;
        target = Math.min(prev + col, start - 1);
      }
    } else {
      const nl = v.indexOf("\n", head);
      if (nl < 0) target = v.length;
      else {
        const nn = v.indexOf("\n", nl + 1);
        target = Math.min(nl + 1 + col, nn < 0 ? v.length : nn);
      }
    }
    this.goal = { col, at: target };
    if (!e.shiftKey) this.area.setSelectionRange(target, target);
    else this.area.setSelectionRange(Math.min(anchor, target), Math.max(anchor, target), target < anchor ? "backward" : "forward");
    this.announceLine();
    return true;
  }

  private onKey(e: KeyboardEvent): void {
    // 읽기 전용(실행 중)에는 입력 사건이 없어서 글자 키를 여기서 알린다.
    if (this.locked && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) this.say("실행하는 동안에는 코드를 고칠 수 없어요.", false, "warn");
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
    if (this.cellKey(e) || this.lineEdgeKey(e) || this.lineVerticalKey(e)) return;
    if (e.key.toLowerCase() === "a" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      // Ctrl/⌘+A: 고칠 수 있는 줄 전체(맥의 Ctrl+A 는 원래 줄 처음이라 아무것도 안 골라진다). 한 번 더 누르면 글 전체
      e.preventDefault();
      this.closePopup();
      const at = this.area.selectionStart;
      const t = selectAllTarget(selectCells(this.area.value, this.editable), at, this.area.selectionEnd, this.area.value.length, this.heldAt === at);
      this.heldAt = t.start === t.end && t.start === at && t.end < this.area.value.length ? at : -1;
      this.area.setSelectionRange(t.start, t.end, "forward");
      // 고른 것이 글 전체가 아니면 잠긴 줄(틀)이 남는다: 지워도 안 지워지는 까닭을 미리 말한다(#199 1). 빈 칸에 커서만 있으면 고른 것이 없어 말하지 않는다.
      if (t.end > t.start && (t.start > 0 || t.end < this.area.value.length)) this.say(LOCKED_KEEP_NOTE);
      return;
    }
    if (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
      // 코드 칸에서 나온다(Tab 은 들여쓰기라 키보드만으로는 칸 밖에 못 닿는다). 단계를 떠나는 건 칸 밖에서 한 번 더 누를 때다.
      e.preventDefault();
      this.root.dispatchEvent(new CustomEvent(LEAVE_EVENT, { bubbles: true }));
      return;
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

/** Ctrl+A 가 잠긴 줄을 뺀 채 골랐을 때 알리는 말(틀은 안 지워지니 빈 칸에 채워 쓰라고) */
export const LOCKED_KEEP_NOTE = "잠긴 줄(틀)은 지울 수 없어요 — 빈 칸에 채워 쓰세요";

function span(cls: string, text: string): HTMLSpanElement {
  const s = document.createElement("span");
  if (cls) s.className = cls;
  s.textContent = text;
  return s;
}
