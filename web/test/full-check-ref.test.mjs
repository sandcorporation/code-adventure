// full-check 는 디스패치한 브랜치를 시험해야 한다(#118): 모든 checkout 이 같은 ref 식을 받고, 예약 실행은 main 머리를 본다.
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

test('workflow_dispatch 에 ref 입력이 있다', () => {
  assert.match(yml, /workflow_dispatch:[\s\S]*?\n\s+ref:\n\s+description:/);
});

test('모든 checkout 이 돌린 ref 를 받는다', () => {
  const all = checkouts();
  assert.ok(all.length >= 7, `checkout ${all.length}곳`);
  for (const b of all) {
    assert.match(b, /ref:\s*"?\$\{\{ inputs\.ref \|\| github\.sha \}\}"?/, b);
    assert.doesNotMatch(b, /ref:\s*main\b/, b);
  }
});
