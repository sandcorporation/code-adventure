// deploy/compose.yaml 이 환경 값을 컨테이너에 어떻게 넘기는지 `docker compose config` 로 본다(컨테이너는 띄우지 않는다).
// 실행: node --test scripts/install/compose.test.mjs   (docker compose 가 없으면 건너뛴다)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const compose = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "deploy", "compose.yaml");
const has = spawnSync("docker", ["compose", "version"]).status === 0;

function config(env) {
  const clean = { PATH: process.env.PATH, HOME: process.env.HOME ?? "/nonexistent", ...env };
  const r = spawnSync("docker", ["compose", "-f", compose, "--project-directory", dirname(compose), "--env-file", "/dev/null", "config", "--format", "json"], { env: clean, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test("DUNGEON_TLS_PROXY 가 true 일 때만 프록시의 전달 헤더를 믿는다", { skip: !has && "docker compose 없음" }, () => {
  for (const [value, trusted] of [["", false], ["false", false], ["true", true]]) {
    const env = config(value === "" ? {} : { DUNGEON_TLS_PROXY: value }).services.dungeon.environment;
    // 앱이 DUNGEON_TLS_PROXY 하나로 Secure 쿠키와 전달 헤더 신뢰를 함께 정한다(backend 의 TlsProxyConfigTest). compose 가 따로 켜지 않는다.
    assert.equal(env.DUNGEON_TLS_PROXY, trusted ? "true" : "false", `DUNGEON_TLS_PROXY=${JSON.stringify(value)}`);
    assert.ok(!env.SERVER_FORWARD_HEADERS_STRATEGY, `DUNGEON_TLS_PROXY=${JSON.stringify(value)} 인데 compose 가 전달 헤더 신뢰(${env.SERVER_FORWARD_HEADERS_STRATEGY})를 직접 켠다`);
  }
});

test("게시 주소는 DUNGEON_BIND 로 고르고 기본은 모든 인터페이스(학생이 닿게)다", { skip: !has && "docker compose 없음" }, () => {
  const port = (env) => config(env).services.dungeon.ports[0];
  assert.equal(port({}).host_ip ?? "0.0.0.0", "0.0.0.0");
  assert.equal(String(port({}).published), "8080");
  const local = port({ DUNGEON_BIND: "127.0.0.1", DUNGEON_PORT: "9090" });
  assert.equal(local.host_ip, "127.0.0.1");
  assert.equal(String(local.published), "9090");
});
