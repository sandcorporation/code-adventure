// full-check 는 디스패치한 브랜치(`--ref`)의 머리를 시험한다(#118·#137): 모든 checkout 이 github.sha 를 받고, `ref` 입력은 없다(main 에서 남의 ref 를 돌리면 main 초록·main 캐시로 새므로).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const yml = readFileSync(new URL('../../.github/workflows/full-check.yml', import.meta.url), 'utf8');

// `uses: actions/checkout@v4` 한 줄과 그 뒤 `with:` 블록(같은 들여쓰기 안)을 한 덩어리로 자른다.
function checkouts() {
  const lines = yml.split('\n');
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/uses:\s*actions\/checkout@/.test(lines[i])) continue;
    const indent = lines[i].match(/^\s*/)[0].length;
    let block = lines[i];
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j];
      if (l.trim() === '') break;
      const ind = l.match(/^\s*/)[0].length;
      if (ind < indent || (ind === indent && /^\s*-\s/.test(l))) break;
      block += '\n' + l;
    }
    found.push(block);
  }
  return found;
}

test('workflow_dispatch 에 ref 입력이 없다', () => {
  assert.doesNotMatch(yml, /\n\s+ref:\n\s+description:/);
  assert.doesNotMatch(yml, /inputs\.ref/);
});

test('모든 checkout 이 github.sha 를 받는다', () => {
  const all = checkouts();
  assert.ok(all.length >= 7, `checkout ${all.length}곳`);
  for (const b of all) {
    assert.match(b, /ref:\s*"?\$\{\{ github\.sha \}\}"?/, b);
    assert.doesNotMatch(b, /ref:\s*main\b/, b);
  }
});

test('브랜치 run 은 건너뛰기 판단 없이 전체를 돌고, 마지막 초록은 main run 만 센다', () => {
  assert.match(yml, /IS_MAIN: \$\{\{ github\.ref == 'refs\/heads\/main' \}\}/);
  assert.match(yml, /"\$IS_MAIN" != true/);
  const sh = readFileSync(new URL('../../scripts/ci/last-green.sh', import.meta.url), 'utf8');
  assert.match(sh, /select\(\.head_branch == \\"main\\"\)/);
});

test('이미지 캐시는 main 만 저장한다', () => {
  assert.match(yml, /cache-to: \$\{\{ github\.ref == 'refs\/heads\/main' && 'type=gha,mode=max' \|\| '' \}\}/);
});
