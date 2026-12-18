# 제3자 구성 요소

| 구성 요소 | 어디서 | 라이선스 |
|---|---|---|
| [JavaParser](https://github.com/javaparser/javaparser) `javaparser-core` 3.26.4 | `engine/` — 학생 소스의 구문 분석(개념 사용·줄 수 판정) | Apache License 2.0 / LGPL 3.0 겸용. Apache 2.0 으로 쓴다 |
| [TeaVM](https://github.com/konsoletyper/teavm) 와 클래스 라이브러리(`runtime-classlib-teavm.bin`) | `web/public/teavm/` — 브라우저에서 Java 를 wasm 으로 바꿔 돌린다 | Apache License 2.0 |
| [teavm-javac](https://github.com/konsoletyper/teavm-javac) `compiler.wasm` · `compiler.wasm-runtime.js` · `compile-classlib-teavm.bin` | `web/public/teavm/` — TeaVM 으로 옮긴 javac. 학생 소스를 브라우저에서 컴파일한다 | Apache License 2.0 (teavm-javac). 안에 든 javac 는 OpenJDK 의 것으로 GPL 2.0 + Classpath Exception |

## javac(OpenJDK) 고지 자리

설치본에 `compiler.wasm` 을 넣을 때 아래를 함께 낸다(문구는 설치본 티켓 #20 에서 확정한다).

- 구성 요소 이름·버전·출처 주소(위 표)와 라이선스 전문(GPL 2.0 + Classpath Exception, Apache 2.0).
- javac 소스 제공 방법: OpenJDK 소스 주소와 `compiler.wasm` 을 만든 teavm-javac 의 판(커밋). 받은 파일의 SHA-256 은 `web/scripts/prepare-runner.mjs` 에 고정돼 있고, 같은 파일의 사본이 저장소 릴리스 `teavm-playground-4` 에 있다.
- 학생 소스·엔진 소스는 이 라이선스의 영향을 받지 않는다: 학생 코드는 컴파일러의 입력일 뿐이고, 컴파일러는 파일로 따로 실려 있다.
