// 이미 만든 결과물만 검사한다(팩 불필요). CI 가 부른다.
import { loadCatalog } from './catalog.mjs';
import { checkOutputs } from './check.mjs';

const problems = await checkOutputs(loadCatalog());
if (problems.length) {
  console.error(`에셋 검사 실패:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('에셋 검사 통과');
