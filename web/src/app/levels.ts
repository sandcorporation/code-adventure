// 단계 데이터와 챕터 묶음. 순수 모듈(DOM·vite 없음) — 단계 파일을 읽어 오는 일은 catalog.ts 가 한다.
import { placeName } from "./story-text.ts";

export type StarKind = "escape" | "treasure" | "code";
export const STAR_KINDS: readonly StarKind[] = ["escape", "treasure", "code"];

export interface CodeRule {
  maxLines?: number;
  uses?: string[];
}

/** levels/level-NNN.json (docs/level-format.md). 편집기 시험용 단계는 map 이 없다. */
export interface LevelJson {
  id: string;
  title: string;
  map?: string[];
  heroDir?: "N" | "E" | "S" | "W";
  turnLimit?: number;
  /** 보스방(3–10층의 20번째): 출구 별은 기본 판과 모든 변형 판에서 출구에 닿아야 받는다 */
  boss?: true;
  /** 결과 카드가 문·출구 칸의 가로 번호를 말하는 단계(5-20). 모든 변형 판의 칸이 같을 때만 켠다 */
  columnNote?: true;
  timeLimitMs?: number;
  stars?: { escape?: boolean | null; treasure?: boolean | null; code?: CodeRule | null };
  startCode: string;
  visible: "run" | "method" | "class" | "file";
  api: string[];
  newApi?: string[];
  /** 문제 제목 아래 안내 한 줄(첫 단계가 시작 코드는 초안임을 알린다) */
  guide?: string;
  hints?: { line?: string; read?: string; skeleton?: string };
  /** 세계 변형(길이·보물 위치를 바꾼 판). 화면에는 기본 판을 보이고 실행기가 모든 판에서 보물을 줍는지 본다 */
  variants?: (Partial<Omit<LevelJson, "variants">> & { name: string; map: string[] })[];
  monsters?: { id?: string; kind?: string; path: [number, number][]; mode?: string }[];
  doors?: { id?: string; x: number; y: number; open: number; closed: number; phase?: number }[];
  traps?: { id?: string; x: number; y: number; on: number; off: number; phase?: number }[];
  /** 8층: 열쇠 칸(번호는 목록 순서). 줍는 차례는 keyOrder */
  keys?: { x: number; y: number }[];
  keyOrder?: number[];
  /** 10층: 공방 문. 주문(`hero.cast`)으로 열기 전에는 벽처럼 막는다 */
  gates?: { name: string; x: number; y: number }[];
  /** 7층 보스: 맞는 답(`hero.answer`)을 하기 전까지 출구가 닫혀 있다 */
  ask?: { question: number; answer: number };
}

export const LEVELS_PER_CHAPTER = 20;
export const CHAPTER_COUNT = 10;
/** 챕터 별(단계마다 셋)이 이만큼 모이면 20번째(보스방)가 열린다. */
export const BOSS_GATE_RATIO = 0.6;

export interface ChapterMeta {
  name: string;
  concept: string;
}

/** 층 이름은 장소 이름이고 이야기 파일(story.json)에서 온다. 개념 글만 여기 있다. */
const CONCEPTS = [
  "순차 명령·방향",
  "횟수 반복 for",
  "조건 if / else",
  "조건 반복 while·중첩 반복",
  "변수·연산자·논리",
  "메서드 정의·매개변수",
  "반환값",
  "배열·리스트",
  "이벤트 핸들러",
  "객체·클래스·상속",
];

export const CHAPTERS: readonly ChapterMeta[] = CONCEPTS.map((concept, i) => ({ name: placeName(i + 1), concept }));

/** `level-027` → 27. 챕터 밖 번호(숨은 던전 9xx 등)도 숫자는 그대로 돌려준다. 모르는 이름이면 null. */
export function levelNumber(id: string): number | null {
  const m = /^level-(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** 챕터 1–10 에 드는 번호면 챕터, 아니면 null(숨은 던전·시험용 단계). */
export function chapterOf(n: number): number | null {
  return n >= 1 && n <= CHAPTER_COUNT * LEVELS_PER_CHAPTER ? Math.ceil(n / LEVELS_PER_CHAPTER) : null;
}

/** 챕터 안의 번호(1–20). */
export function indexInChapter(n: number): number {
  return ((n - 1) % LEVELS_PER_CHAPTER) + 1;
}

/** 단계 번호가 숨은 던전(901–910)이면 그 챕터, 아니면 null. */
export function hiddenChapterOf(n: number): number | null {
  return n > 900 && n <= 900 + CHAPTER_COUNT ? n - 900 : null;
}

/** 화면에 쓰는 단계 이름표: 27 → `2-7`, 숨은 던전 → `숨은 던전`. 단계 id(`level-910`)는 학생 화면에 내지 않는다. 그 밖(시험용 번호)만 id. */
export function levelLabel(id: string): string {
  const n = levelNumber(id);
  const c = n === null ? null : chapterOf(n);
  if (n !== null && c !== null) return `${c}-${indexInChapter(n)}`;
  return n !== null && hiddenChapterOf(n) !== null ? "숨은 던전" : id;
}

/** 이름표 + 제목: 「2-7 긴 복도」. 숨은 던전 제목은 이미 「숨은 던전: …」 꼴이라 이름표를 또 붙이지 않는다. */
export function levelHeading(id: string, title: string | undefined): string {
  const label = levelLabel(id);
  if (!title) return label;
  return title.startsWith(label) ? title : `${label} ${title}`;
}

/** 결과 카드 제목: 「2-7 · 긴 복도」. 숨은 던전은 제목이 이미 「숨은 던전: …」 꼴이라 이름표를 또 붙이지 않는다(「숨은 던전 · 숨은 던전: …」 방지). */
export function levelCardTitle(id: string, title: string): string {
  const label = levelLabel(id);
  return title.startsWith(label) ? title : `${label} · ${title}`;
}

export function isBossNumber(n: number): boolean {
  return n % LEVELS_PER_CHAPTER === 0;
}

export function bossGateStars(): number {
  return Math.ceil(LEVELS_PER_CHAPTER * STAR_KINDS.length * BOSS_GATE_RATIO);
}

export function levelNumberId(n: number): string {
  return `level-${String(n).padStart(3, "0")}`;
}

/** 챕터 1–10 에 드는 단계들을 번호 순으로 모은 목록. */
export class Catalog {
  private readonly byId = new Map<string, LevelJson>();
  private readonly byNumber = new Map<number, LevelJson>();
  /** 있는 단계 번호(오름차순) */
  readonly numbers: number[];

  constructor(levels: LevelJson[]) {
    for (const l of levels) {
      this.byId.set(l.id, l);
      const n = levelNumber(l.id);
      if (n !== null && chapterOf(n) !== null) this.byNumber.set(n, l);
    }
    this.numbers = [...this.byNumber.keys()].sort((a, b) => a - b);
  }

  get(id: string | null | undefined): LevelJson | undefined {
    return id ? this.byId.get(id) : undefined;
  }

  byNo(n: number): LevelJson | undefined {
    return this.byNumber.get(n);
  }

  /** 챕터 c(1–10)의 번호 20칸. 아직 없는 단계는 null. */
  chapter(c: number): (LevelJson | null)[] {
    const first = (c - 1) * LEVELS_PER_CHAPTER + 1;
    return Array.from({ length: LEVELS_PER_CHAPTER }, (_, i) => this.byNumber.get(first + i) ?? null);
  }

  /** 번호 n 바로 앞에 있는 단계 번호(없으면 null). 비어 있는 번호는 건너뛴다. */
  prevNumber(n: number): number | null {
    let best: number | null = null;
    for (const m of this.numbers) if (m < n) best = m;
    return best;
  }

  nextNumber(n: number): number | null {
    return this.numbers.find((m) => m > n) ?? null;
  }
}
