import themeFile from "../../theme.json";

export type Palette = Record<string, string>;

/** 토큰 이름은 theme.json 의 칸 이름 그대로다. CSS 변수는 `--<토큰>`. */
const file = themeFile as { default: string; themes: Record<string, Palette> };

export const themeKeys = Object.keys(file.themes);
export const defaultTheme = file.default;

let currentKey = defaultTheme;
const listeners = new Set<(p: Palette) => void>();

export function palette(key = currentKey): Palette {
  return file.themes[key];
}

export function themeName(key: string): string {
  return file.themes[key].name;
}

export function currentTheme(): string {
  return currentKey;
}

/** 화면에는 CSS 변수로, 3D 장면에는 구독으로 같은 토큰을 준다. */
export function applyTheme(key: string): void {
  if (!file.themes[key]) throw new Error(`없는 테마: ${key}`);
  currentKey = key;
  const root = document.documentElement;
  for (const [token, value] of Object.entries(file.themes[key])) {
    if (token !== "name") root.style.setProperty(`--${token}`, value);
  }
  root.dataset.theme = key;
  listeners.forEach((fn) => fn(file.themes[key]));
}

/** 구독을 끊는 함수를 돌려준다. */
export function onThemeChange(fn: (p: Palette) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 다음 테마 이름(숲 → 바다 → 밤 → 숲). */
export function nextTheme(key = currentKey): string {
  return themeKeys[(themeKeys.indexOf(key) + 1) % themeKeys.length];
}
