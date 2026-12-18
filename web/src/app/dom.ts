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
export function starRow(stars: Record<"escape" | "treasure" | "code", boolean>, cls = "stars"): HTMLElement {
  const wrap = el("span", cls);
  const kinds = ["escape", "treasure", "code"] as const;
  wrap.dataset.stars = String(kinds.filter((k) => stars[k]).length);
  for (const k of kinds) {
    const s = el("span", stars[k] ? "on" : "off", "★");
    s.dataset.star = k;
    wrap.append(s);
  }
  return wrap;
}

/** 입력 칸에 글을 치는 중인가(그럴 땐 글자 단축키를 쓰지 않는다). */
export function isTyping(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null;
  return !!t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT" || t.isContentEditable);
}
