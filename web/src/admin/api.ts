// 백엔드 API(docs/accounts.md). 화면과 API 는 같은 출처다. 바꾸는 요청은 XSRF 머리글을 붙인다.

export type Role = "ACADEMY_ADMIN" | "INSTRUCTOR" | "STUDENT";

export interface Account {
  id: number;
  academyId: number;
  username: string;
  displayName: string;
  role: Role;
  active: boolean;
  /** 관리자 목록에서만 온다: 로그인 시도 제한으로 잠겼는가 */
  locked?: boolean;
}

export interface Classroom {
  id: number;
  academyId: number;
  name: string;
}

/** 강사 화면: 학생이 마지막으로 손댄 단계(`GET /api/classrooms/{id}/progress`). */
export interface ClassCurrent {
  levelId: string;
  fails: number;
  attempts: number;
  /** 연 힌트 단계 이름들 */
  hints: string[];
  stars: { escape: boolean; treasure: boolean; code: boolean };
  lastEnd?: string;
  updatedAt: string;
}

/** 반 설정(`/api/classrooms/{id}/settings`). `slot1`~`slot4` 는 묶음 3 기능의 자리(기본 꺼짐). */
export interface ClassSettings {
  sound: boolean;
  slot1: boolean;
  slot2: boolean;
  slot3: boolean;
  slot4: boolean;
}

export interface ClassCall {
  id: number;
  levelId: string;
  fails: number;
  calledAt: string;
  waitingSeconds: number;
}

export interface ClassStudent {
  id: number;
  displayName: string;
  username: string;
  stars: number;
  fullStarLevels: number;
  touchedLevels: number;
  hints: number;
  current?: ClassCurrent;
  chapter?: number;
  chapterStars: number;
  chapterStarsMax: number;
  stuck: boolean;
  call?: ClassCall;
}

export interface ClassProgress {
  classroom: Classroom;
  students: ClassStudent[];
}

export interface NewAccount {
  username: string;
  password: string;
  displayName: string;
  role: Role;
  classroomIds?: number[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** 서버가 Retry-After 로 준 기다릴 초(없으면 undefined). */
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

function xsrf(): string {
  const m = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : "";
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== "GET") {
    if (!xsrf()) await fetch("/api/session"); // XSRF 쿠키는 아무 요청에나 내려온다
    headers["X-XSRF-TOKEN"] = xsrf();
  }
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    let message = `요청 실패(${res.status})`;
    try {
      const j = (await res.json()) as { message?: string };
      if (j.message) message = j.message;
    } catch {
      /* 본문 없음 */
    }
    const ra = Number(res.headers.get("Retry-After"));
    throw new ApiError(res.status, message, Number.isFinite(ra) && ra > 0 ? ra : undefined);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  /** 모양을 정하지 않은 요청(게임 화면의 진도 저장이 쓴다). */
  raw: (method: "GET" | "POST" | "PUT", path: string, body?: unknown) => call<unknown>(method, path, body),
  login: (username: string, password: string) => call<Account>("POST", "/api/auth/login", { username, password }),
  logout: () => call<void>("POST", "/api/auth/logout"),
  me: () => call<Account>("GET", "/api/me"),
  /** 로그인해 있으면 계정, 아니면 null. 로그인 전이 정상인 자리(첫 화면)는 `me` 의 401 이 콘솔에 오류로 남으니 이것을 쓴다. */
  session: async (): Promise<Account | null> => (await call<Account | undefined>("GET", "/api/session")) ?? null,
  academy: () => call<{ id: number; name: string }>("GET", "/api/academy"),
  classrooms: () => call<Classroom[]>("GET", "/api/classrooms"),
  createClassroom: (name: string) => call<Classroom>("POST", "/api/classrooms", { name }),
  members: (classroomId: number) => call<Account[]>("GET", `/api/classrooms/${classroomId}/members`),
  classProgress: (classroomId: number) => call<ClassProgress>("GET", `/api/classrooms/${classroomId}/progress`),
  classSettings: (classroomId: number) => call<ClassSettings>("GET", `/api/classrooms/${classroomId}/settings`),
  setClassSettings: (classroomId: number, patch: Partial<ClassSettings>) => call<ClassSettings>("PATCH", `/api/classrooms/${classroomId}/settings`, patch),
  /** 로그인한 사람에게 적용되는 반 설정(소리: 속한 반 중 하나라도 껐으면 false) */
  mySettings: () => call<{ sound: boolean }>("GET", "/api/me/settings"),
  endCall: (classroomId: number, userId: number) => call<void>("DELETE", `/api/classrooms/${classroomId}/students/${userId}/call`),
  addMember: (classroomId: number, userId: number) => call<void>("PUT", `/api/classrooms/${classroomId}/members/${userId}`),
  removeMember: (classroomId: number, userId: number) => call<void>("DELETE", `/api/classrooms/${classroomId}/members/${userId}`),
  accounts: () => call<Account[]>("GET", "/api/accounts"),
  createAccount: (a: NewAccount) => call<Account>("POST", "/api/accounts", a),
  updateAccount: (id: number, patch: { displayName?: string; active?: boolean }) => call<Account>("PATCH", `/api/accounts/${id}`, patch),
  unlock: (id: number) => call<void>("POST", `/api/accounts/${id}/unlock`),
  setPassword: (id: number, password: string) => call<void>("PUT", `/api/accounts/${id}/password`, { password }),
};
