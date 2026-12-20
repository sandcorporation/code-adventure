// 화면 조립용 작은 도우미.
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function kbd(text: string): HTMLElement {
  return el("kbd", "", text);
}

/** `<kbd>키</kbd> 설명` 한 칸. */
export function keyHint(keys: string[], label: string): HTMLElement {
  const s = el("span");
  keys.forEach((k) => s.append(kbd(k)));
  s.append(` ${label}`);
  return s;
}

/** 별 ★ 셋: 받은 별은 별색, 놓친 자리는 빈 자리(옅은 선 색). */
const STAR_NAME = { escape: "탈출", treasure: "보물", code: "코드" } as const;

/** 별 종류 이름: `탈출·코드`. 받은 것이 없으면 빈 글. */
export function starNames(stars: Record<"escape" | "treasure" | "code", boolean>): string {
  return (["escape", "treasure", "code"] as const).filter((k) => stars[k]).map((k) => STAR_NAME[k]).join("·");
}

/** 별 상태 글(낭독용): 「별 2/3 · 탈출·코드」, 없으면 「별 0/3」. */
export function starsLabel(stars: Record<"escape" | "treasure" | "code", boolean>): string {
  const got = (["escape", "treasure", "code"] as const).filter((k) => stars[k]);
  return got.length ? `별 ${got.length}/3 · ${got.map((k) => STAR_NAME[k]).join("·")}` : "별 0/3";
}

/** 별 한 칸의 글자: 받은 별 ★, 빈 자리 ☆ — 모양을 못 보고 글자만 읽어도 몇 개인지 갈린다(#183 5). */
export function starGlyph(got: boolean): string {
  return got ? "★" : "☆";
}

export function starRow(stars: Record<"escape" | "treasure" | "code", boolean>, cls = "stars"): HTMLElement {
  const wrap = el("span", cls);
  const kinds = ["escape", "treasure", "code"] as const;
  const got = kinds.filter((k) => stars[k]);
  wrap.dataset.stars = String(got.length);
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", starsLabel(stars));
  for (const k of kinds) {
    const s = el("span", stars[k] ? "on" : "off", starGlyph(stars[k]));
    s.dataset.star = k;
    // 글자 ★ 은 받은 것과 놓친 것이 같아 낭독 트리에서 뺀다 — 이름(aria-label)이 받은 별을 말한다
    s.setAttribute("aria-hidden", "true");
    wrap.append(s);
  }
  return wrap;
}

/** 입력 칸에 글을 치는 중인가(그럴 땐 글자 단축키를 쓰지 않는다). */
export function isTyping(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null;
  return !!t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT" || t.isContentEditable);
}

/**
 * 켜고 끄는 단추: 이름은 늘 `name` 으로 고정하고(낭독기가 「소리, 토글 단추, 눌림」으로 읽는다) 상태는 `aria-pressed` 와
 * 눈에 보이는 「켬/끔」 표시가 맡는다(#190). 이름에 상태를 넣으면 「소리 끔, 눌리지 않음」처럼 상태인지 동작인지 헷갈린다.
 */
export function paintToggle(btn: HTMLElement, name: string, on: boolean): void {
  const state = el("span", "toggle-state", on ? "켬" : "끔");
  state.setAttribute("aria-hidden", "true");
  btn.replaceChildren(el("span", "toggle-name", name), state);
  btn.setAttribute("aria-label", name);
  btn.setAttribute("aria-pressed", String(on));
  btn.dataset.state = on ? "on" : "off";
}
