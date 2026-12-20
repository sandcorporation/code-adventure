// 이야기 파일(루트 story.json) 읽기: 글과 이름은 그 한 파일에만 있고, 코드는 값을 읽어 이름 자리만 채운다(글자를 쓰지 않는다).
import storyFile from "../../../story.json" with { type: "json" };

interface Floor {
  place: string;
  power: string;
  boss: string;
  after: string[];
}

export interface StoryFile {
  school: string;
  book: string;
  villain: { name: string; latin: string };
  intro: { lines: string[] };
  floors: Floor[];
  ending: { lines: string[]; foreshadow: string };
  /** 모험가 꾸미기: 칸(투구·망토·색)마다 고를 값과 그것이 열리는 별 수. 서버도 같은 파일에서 읽는다. */
  cosmetics: { slots: { id: string; name: string; options: { id: string; name: string; stars: number; asset?: string }[] }[] };
  /** 도감: 카드마다 글·모형 ID·「어느 단계의 어느 별로 열리나」. 서버도 같은 파일에서 여는 조건을 읽는다. 보스 카드는 이름이 없고 층 보스 이름을 쓴다. */
  dex: { cards: { id: string; type: "monster" | "treasure"; floor?: number; name?: string; line: string; asset: string; opens: { level: string; star: "escape" | "treasure" | "code" } }[] };
}

export const story = storyFile as unknown as StoryFile;

/** 이름의 끝 글자에 받침이 있나(한글이 아니면 없다고 본다). */
export const hasBatchim = (word: string): boolean => {
  const last = [...word.trim()].pop() ?? "";
  const code = last.charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
};

/** `{school}` `{book}` `{villain}` `{villainLatin}` 를 이름 값으로, `{book:이/가}` 는 그 이름 끝에 맞는 조사(받침 있으면 앞, 없으면 뒤) 하나로 바꾼다. */
export function fill(text: string): string {
  const names: Record<string, string> = { school: story.school, book: story.book, villain: story.villain.name, villainLatin: story.villain.latin };
  return text.replace(/\{(\w+)(?::([^/}]+)\/([^}]+))?\}/g, (whole, key: string, withBatchim?: string, without?: string) => {
    const name = names[key];
    if (name === undefined) return whole;
    if (withBatchim === undefined || without === undefined) return name;
    return hasBatchim(name) ? withBatchim : without;
  });
}

/** 장소 이름(1부터). */
export function placeName(chapter: number): string {
  return story.floors[chapter - 1].place;
}
