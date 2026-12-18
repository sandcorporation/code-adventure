#!/usr/bin/env node
// 서버 실행기 부하 시험: 한 반(기본 30명)이 같은 순간에 같은 단계의 모범 답안을 눌렀을 때 응답 시간.
// 사용: DUNGEON_ADMIN_USERNAME=… DUNGEON_ADMIN_PASSWORD=… node scripts/load/runner-load.mjs <주소> [학생 수] [단계] [코드 파일]
// 코드 파일을 주면 모범 답안 대신 그 코드를 모두가 낸다(예: 모두 무한 루프).
// 학생 계정 `load-NN` 을 만들고(이미 있으면 그대로 쓴다) 각자 로그인한 뒤 한꺼번에 POST /api/runner/run 을 한다.
// 비밀번호는 실행마다 새로 만들고 출력하지 않는다.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const base = (process.argv[2] ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const count = Number(process.argv[3] ?? 30);
const levelId = process.argv[4] ?? "level-003";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const code = readFileSync(process.argv[5] ?? join(root, "levels", `${levelId}.solution.java`), "utf8");
const adminName = process.env.DUNGEON_ADMIN_USERNAME ?? "owner";
const adminPass = process.env.DUNGEON_ADMIN_PASSWORD;
if (!adminPass) throw new Error("DUNGEON_ADMIN_PASSWORD 가 필요하다");

/** 쿠키 하나씩 들고 다니는 작은 클라이언트(XSRF 머리글 포함). */
function client() {
  const jar = new Map();
  const send = async (method, path, body) => {
    const headers = { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") };
    if (method !== "GET") {
      headers["X-XSRF-TOKEN"] = jar.get("XSRF-TOKEN") ?? "";
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
    return res;
  };
  return {
    async start() {
      await send("GET", "/api/config");
      if (!jar.has("XSRF-TOKEN")) await send("GET", "/api/me");
    },
    send,
  };
}

const password = randomBytes(12).toString("base64url");
const admin = client();
await admin.start();
const login = await admin.send("POST", "/api/auth/login", { username: adminName, password: adminPass });
if (!login.ok) throw new Error(`관리자 로그인 실패(${login.status})`);

const students = [];
for (let i = 1; i <= count; i++) {
  const username = `load-${String(i).padStart(2, "0")}`;
  const made = await admin.send("POST", "/api/accounts", { username, password, displayName: username, role: "STUDENT" });
  if (made.status === 409) {
    const list = await (await admin.send("GET", "/api/accounts")).json();
    const id = list.find((a) => a.username === username).id;
    const set = await admin.send("PUT", `/api/accounts/${id}/password`, { password });
    if (!set.ok) throw new Error(`${username} 비밀번호 바꾸기 실패(${set.status})`);
  } else if (!made.ok) throw new Error(`${username} 만들기 실패(${made.status})`);
  const c = client();
  await c.start();
  const r = await c.send("POST", "/api/auth/login", { username, password });
  if (!r.ok) throw new Error(`${username} 로그인 실패(${r.status})`);
  students.push(c);
}

// 한 사람이 둘씩 부르는 것도 같이 본다: 첫 학생만 두 번 부른다(하나는 429 여야 한다).
const t0 = performance.now();
const jobs = students.map(async (c, i) => {
  const t = performance.now();
  const res = await c.send("POST", "/api/runner/run", { levelId, code });
  const body = res.ok ? await res.json() : null;
  return { i, status: res.status, ms: performance.now() - t, result: body?.status === "judged" ? body.trace.end.reason : (body?.status ?? "-") };
});
await new Promise((r) => setTimeout(r, 100));
const doubled = students[0].send("POST", "/api/runner/run", { levelId, code }).then((r) => r.status);
const results = await Promise.all(jobs);
const second = await doubled;
const wall = performance.now() - t0;

const ms = results.map((r) => r.ms).sort((a, b) => a - b);
const q = (p) => Math.round(ms[Math.min(ms.length - 1, Math.ceil(p * ms.length) - 1)]);
const tally = {};
for (const r of results) tally[`${r.status}/${r.result}`] = (tally[`${r.status}/${r.result}`] ?? 0) + 1;
console.log(JSON.stringify({ students: count, levelId, wallMs: Math.round(wall), minMs: Math.round(ms[0]), medianMs: q(0.5), p95Ms: q(0.95), maxMs: q(1), results: tally, firstStudentSecondCall: second }, null, 2));
