// deploy/restore.sh 의 갈래를 가짜 docker 로 시험한다(진짜 컨테이너·볼륨은 scripts/install/e2e.sh 가 돈다).
// 가짜 docker 는 `compose run … --entrypoint sh dungeon -c <스크립트>` 의 스크립트를 /data 만 임시 폴더로 바꿔 그대로 돌리고,
// 가짜 java 는 `backup <파일>` 을 흉내 낸다(정상이면 dungeon.db 와 -wal 을 합친 사본, STUB_JAVA=broken 이면 못 뜬다).
// 실행: node --test scripts/install/restore.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "deploy", "restore.sh");

const DOCKER = `#!/usr/bin/env bash
echo "$1 $2" >> "$STUB_LOG"
case "$2" in
  stop) exit 0 ;;
  up)
    # STUB_UP_FAIL=1: 되살린 뒤 처음 거는 up 한 번만 실패한다(새 DB 로 서버가 안 뜨는 경우). 이어지는 up(되돌린 뒤)은 성공한다.
    if [ -n "\${STUB_UP_FAIL:-}" ] && [ ! -e "$STUB_DATA/../up-failed" ]; then touch "$STUB_DATA/../up-failed"; exit 1; fi
    exit 0 ;;
  run)
    shift 2
    entry=
    while [ $# -gt 0 ]; do
      case "$1" in
        --entrypoint) entry="$2"; shift 2 ;;
        dungeon) shift; break ;;
        *) shift ;;
      esac
    done
    if [ "$entry" = sh ]; then
      script="$2"
      shift 2
      # STUB_CONTAINER_TZ: 컨테이너는 UTC 로 돈다(서버 시각과 다른 시간대) — 호스트 TZ 와 다르게 흉내 낸다.
      exec env \${STUB_CONTAINER_TZ:+TZ=$STUB_CONTAINER_TZ} sh -c "$(printf '%s' "$script" | sed "s#/data#$STUB_DATA#g")" "$@"
    fi
    args=()
    for a in "$@"; do args+=("\${a/#\\/data/$STUB_DATA}"); done
    exec "$entry" "\${args[@]}"
    ;;
esac
exit 1
`;

const JAVA = `#!/usr/bin/env bash
out="$4"
if [ "\${STUB_JAVA:-}" = broken ]; then echo partial > "$out"; exit 1; fi
cat "$STUB_DATA/dungeon.db" "$STUB_DATA/dungeon.db-wal" > "$out" 2>/dev/null || cat "$STUB_DATA/dungeon.db" > "$out"
`;

const DATE = `#!/usr/bin/env bash
# STUB_DATE_FIXED 가 있으면 늘 같은 시각을 돌려준다(같은 초에 두 번 되살리는 경우)
if [ -n "\${STUB_DATE_FIXED:-}" ]; then echo 20261219-101010; else exec /bin/date "$@"; fi
`;

const MV = `#!/usr/bin/env bash
# STUB_MV_FAIL=1: 백업을 dungeon.db 로 넣는 마지막 이동만 실패한다
if [ -n "\${STUB_MV_FAIL:-}" ] && [ "\${@: -2:1}" = "$STUB_DATA/restore.incoming" ]; then exit 1; fi
exec /bin/mv "$@"
`;

function setup(files) {
  const root = mkdtempSync(join(tmpdir(), "restore-test-"));
  const bin = join(root, "bin");
  const data = join(root, "data");
  const deploy = join(root, "deploy");
  for (const d of [bin, data, deploy]) mkdirSync(d);
  for (const [name, body] of [["docker", DOCKER], ["java", JAVA], ["mv", MV], ["date", DATE]]) {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  }
  copyFileSync(script, join(deploy, "restore.sh"));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(data, name), body);
  const backup = join(root, "backup.db");
  writeFileSync(backup, "SQLite format 3\0BACKUP");
  const log = join(root, "docker.log");
  writeFileSync(log, "");
  const run = (env = {}) =>
    spawnSync("sh", [join(deploy, "restore.sh"), backup], {
      env: { PATH: `${bin}:${process.env.PATH}`, HOME: root, STUB_LOG: log, STUB_DATA: data, ...env },
      encoding: "utf8",
    });
  const names = () => readdirSync(data).sort();
  const read = (name) => readFileSync(join(data, name), "utf8");
  const calls = () => readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
  return { root, run, names, read, calls };
}

const stamped = (names) => names.filter((n) => n.startsWith("dungeon.db.before-restore-"));

test("정상: 돌아갈 사본에 WAL 까지 담고 백업을 dungeon.db 로 넣는다", () => {
  const t = setup({ "dungeon.db": "OLD", "dungeon.db-wal": "+WAL", "dungeon.db-shm": "shm" });
  try {
    const r = t.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(t.read("dungeon.db"), "SQLite format 3\0BACKUP");
    const copies = stamped(t.names());
    assert.equal(copies.length, 1, t.names().join());
    assert.equal(t.read(copies[0]), "OLD+WAL");
    assert.deepEqual(t.names().filter((n) => n === "dungeon.db-wal" || n === "dungeon.db-shm" || n === "restore.incoming"), []);
    assert.ok(t.calls().includes("compose up"));
  } finally {
    rmSync(t.root, { recursive: true, force: true });
  }
});

test("새 서버(볼륨에 DB 없음)에도 된다", () => {
  const t = setup({});
  try {
    const r = t.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(t.read("dungeon.db"), "SQLite format 3\0BACKUP");
    assert.deepEqual(stamped(t.names()), []);
  } finally {
    rmSync(t.root, { recursive: true, force: true });
  }
});

test("지금 DB 가 깨져 사본을 못 떠도 원본 셋을 옆으로 옮기고 되살린다(서버가 다시 뜬다, 임시 파일이 남지 않는다)", () => {
  const t = setup({ "dungeon.db": "BROKEN", "dungeon.db-wal": "bad-wal", "dungeon.db-shm": "bad-shm" });
  try {
    const r = t.run({ STUB_JAVA: "broken" });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(t.read("dungeon.db"), "SQLite format 3\0BACKUP");
    const [main, ...rest] = stamped(t.names()).sort((a, b) => a.length - b.length);
    assert.equal(rest.length, 2, `원본 셋이 모두 옮겨져야 한다: ${t.names().join()}`);
    assert.equal(t.read(main), "BROKEN", "못 뜬 반쪽 사본이 아니라 원본이 남는다");
    assert.equal(t.read(`${main}-wal`), "bad-wal");
    assert.equal(t.read(`${main}-shm`), "bad-shm");
    assert.ok(!existsSync(join(t.root, "data", "restore.incoming")));
    assert.ok(t.calls().includes("compose up"), "서버를 다시 띄운다");
  } finally {
    rmSync(t.root, { recursive: true, force: true });
  }
});

test("마지막 단계가 실패하면 지금 데이터를 제자리로 돌리고 임시 파일을 지우고 서버를 다시 띄운다", () => {
  for (const broken of [false, true]) {
    const t = setup({ "dungeon.db": "OLD", "dungeon.db-wal": "+WAL", "dungeon.db-shm": "shm" });
    try {
      const r = t.run({ STUB_MV_FAIL: "1", ...(broken ? { STUB_JAVA: "broken" } : {}) });
      assert.notEqual(r.status, 0, "실패는 실패로 끝난다");
      assert.ok(!existsSync(join(t.root, "data", "restore.incoming")), "임시 파일이 남았다");
      assert.equal(t.read("dungeon.db"), broken ? "OLD" : "OLD+WAL", `broken=${broken}`);
      if (broken) {
        assert.equal(t.read("dungeon.db-wal"), "+WAL");
        assert.equal(t.read("dungeon.db-shm"), "shm");
      }
      assert.ok(t.calls().includes("compose up"), `서버를 다시 띄운다(broken=${broken}): ${t.calls().join(" | ")}`);
    } finally {
      rmSync(t.root, { recursive: true, force: true });
    }
  }
});

test("SQLite 파일이 아니면 서버를 멈추기 전에 거절한다", () => {
  const t = setup({ "dungeon.db": "OLD" });
  try {
    writeFileSync(join(t.root, "backup.db"), "not sqlite");
    const r = t.run();
    assert.notEqual(r.status, 0);
    assert.deepEqual(t.calls(), []);
    assert.equal(t.read("dungeon.db"), "OLD");
  } finally {
    rmSync(t.root, { recursive: true, force: true });
  }
});

test("마지막 up 이 실패하면 원본 셋을 제자리로 돌리고 다시 띄운다(새 DB 와 임시 파일은 남지 않는다)", () => {
  for (const broken of [false, true]) {
    const t = setup({ "dungeon.db": "OLD", "dungeon.db-wal": "+WAL", "dungeon.db-shm": "shm" });
    try {
      const r = t.run({ STUB_UP_FAIL: "1", ...(broken ? { STUB_JAVA: "broken" } : {}) });
      assert.notEqual(r.status, 0, "실패는 실패로 끝난다");
      assert.equal(t.read("dungeon.db"), broken ? "OLD" : "OLD+WAL", `원래 데이터가 제자리여야 한다(broken=${broken}): ${t.names().join()}`);
      if (broken) {
        assert.equal(t.read("dungeon.db-wal"), "+WAL");
        assert.equal(t.read("dungeon.db-shm"), "shm");
      }
      assert.deepEqual(stamped(t.names()), [], "되돌렸으면 옆 사본이 남지 않는다");
      assert.ok(!existsSync(join(t.root, "data", "restore.incoming")));
      const calls = t.calls();
      assert.equal(calls.filter((c) => c === "compose up").length, 2, `다시 띄운다: ${calls.join(" | ")}`);
    } finally {
      rmSync(t.root, { recursive: true, force: true });
    }
  }
});

test("마지막 up 이 실패해도 새 서버(원래 DB 없음)면 되살린 DB 를 치우고 다시 띄운다", () => {
  const t = setup({});
  try {
    const r = t.run({ STUB_UP_FAIL: "1" });
    assert.notEqual(r.status, 0);
    assert.ok(!existsSync(join(t.root, "data", "dungeon.db")), t.names().join());
  } finally {
    rmSync(t.root, { recursive: true, force: true });
  }
});

test("같은 초에 두 번 되살려도 돌아갈 사본 이름이 겹치지 않는다", () => {
  const t = setup({ "dungeon.db": "OLD" });
  try {
    assert.equal(t.run({ STUB_DATE_FIXED: "1" }).status, 0);
    assert.equal(t.run({ STUB_DATE_FIXED: "1" }).status, 0);
    const copies = stamped(t.names());
    assert.equal(copies.length, 2, t.names().join());
    assert.equal(t.read(copies[0]), "OLD", "첫 원본이 남는다");
  } finally {
    rmSync(t.root, { recursive: true, force: true });
  }
});

test("돌아갈 사본 이름의 시각은 컨테이너(UTC)가 아니라 backup.sh 와 같은 서버 시각이다", () => {
  const t = setup({ "dungeon.db": "OLD" });
  try {
    const env = { TZ: "Asia/Seoul", STUB_CONTAINER_TZ: "UTC" };
    const before = spawnSync("date", ["+%Y%m%d-%H"], { env: { ...process.env, TZ: "Asia/Seoul" }, encoding: "utf8" }).stdout.trim();
    assert.equal(t.run(env).status, 0);
    const [copy] = stamped(t.names());
    const hourStamp = copy.slice("dungeon.db.before-restore-".length, "dungeon.db.before-restore-".length + 11);
    assert.equal(hourStamp, before, `서버 시각(KST) ${before} 이어야 한다: ${copy}`);
  } finally {
    rmSync(t.root, { recursive: true, force: true });
  }
});
