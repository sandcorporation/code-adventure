// 실행기 산출물의 지문. 같은 커밋에서 빌드해도 compile-classlib-teavm.bin 은 클래스 항목의 순서만 빌드 환경(JDK)에 따라 달라서,
// 압축을 푼 내용의 바이트 분포 해시(순서와 무관)로도 대조한다.
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";

export const sha = (buf) => createHash("sha256").update(buf).digest("hex");

export function orderFreeSha(gz) {
  const counts = new Array(256).fill(0);
  for (const b of gunzipSync(gz)) counts[b]++;
  return sha(Buffer.from(counts.join(",")));
}
