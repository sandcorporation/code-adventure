// 붙여넣은 표(엑셀·시트에서 복사)를 학생 목록으로 바꾼다. 한 줄에 「이름, 아이디, 비밀번호」, 칸 구분은 탭 또는 쉼표.

export interface PasteRow {
  line: number;
  displayName: string;
  username: string;
  password: string;
}

export interface PasteError {
  line: number;
  message: string;
}

export function parsePaste(text: string): { rows: PasteRow[]; errors: PasteError[] } {
  const rows: PasteRow[] = [];
  const errors: PasteError[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) return;
    const cells = raw.split(raw.includes("\t") ? "\t" : ",").map((c) => c.trim());
    // 머리글 줄(「아이디」 칸이 있는 첫 줄)은 건너뛴다
    if (rows.length === 0 && errors.length === 0 && cells[1] === "아이디") return;
    if (cells.length < 3 || cells.slice(0, 3).some((c) => !c)) {
      errors.push({ line, message: "이름·아이디·비밀번호 세 칸이 필요하다" });
      return;
    }
    const [displayName, username, password] = cells;
    if (seen.has(username)) {
      errors.push({ line, message: `표 안에서 아이디가 겹친다(${username})` });
      return;
    }
    seen.add(username);
    rows.push({ line, displayName, username, password });
  });
  return { rows, errors };
}
