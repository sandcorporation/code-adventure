// 지도(캔버스)를 낭독기로 읽는 글(#203 4): 지금 모험가가 서 있는 칸·바라보는 쪽·턴·열쇠. 값만 말하고 사용법은 말하지 않는다. 순수 함수.
import type { Dir, Trace } from "../trace.ts";
import { keysTaken } from "./turn-note.ts";

const SIDE: Record<Dir, string> = { N: "북쪽", E: "동쪽", S: "남쪽", W: "서쪽" };

export interface MapStateInput {
  trace: Pick<Trace, "initial" | "turns">;
  /** 지금 턴(0 = 시작 전) */
  turn: number;
  total: number;
  /** 실행한 Trace 인가(미리 보기가 아니다) */
  ran: boolean;
  hero: { x: number; y: number; dir: Dir };
  /** 단계의 턴 한도(실행 전에 한도를 말한다) */
  turnLimit?: number;
}

/** `모험가 가로 3 · 세로 5 · 동쪽을 바라봄 · 턴 4/12 · 열쇠 1/2` — 칸 번호는 hero.getX()·getY() 와 같이 0부터. */
export function mapStateText(i: MapStateInput): string {
  const parts = [`모험가 가로 ${i.hero.x} · 세로 ${i.hero.y}`, `${SIDE[i.hero.dir]}을 바라봄`];
  parts.push(i.ran ? `턴 ${i.turn}/${i.total}` : i.turnLimit ? `턴 한도 ${i.turnLimit}` : "턴 0");
  const keys = i.trace.initial?.keys?.length ?? 0;
  if (keys > 0) parts.push(`열쇠 ${keysTaken(i.trace as Trace, i.turn)}/${keys}`);
  return parts.join(" · ");
}
