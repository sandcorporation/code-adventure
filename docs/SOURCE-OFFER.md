# 소스 제공 안내

GPL 2.0(+ Classpath Exception) 로 배포되는 구성 요소의 대응 소스 안내다.

## 설치 묶음 안의 소스

- `source/openjdk-javac-source.tar.gz` — `compiler.wasm` 안 javac 본체(OpenJDK, GPL 2.0 + Classpath Exception)의 소스. `jdk.compiler`·`java.compiler`·`jdk.internal.opt`·`java.base` 의 jdk/internal/jmod 와 빌드 도구 make/langtools/tools.
- `source/teavm-javac-source.tar.gz` — 이 설치본의 `compiler.wasm` 을 만든 teavm-javac 소스(감싼 코드).

두 소스의 판(커밋)과 해시는 `source/VERSION.txt`.

## 그 밖의 소스

| 무엇 | 어디서 |
|---|---|
| OpenJDK 전체 소스 | https://github.com/openjdk/jdk25u (커밋은 `source/VERSION.txt` 의 openjdk 줄) |
| teavm-javac | https://github.com/konsoletyper/teavm-javac |
| TeaVM(옮김 도구) | https://github.com/konsoletyper/teavm |
| 이미지의 Java 개발 환경(Eclipse Temurin JDK 21) | https://github.com/adoptium/temurin21-binaries · 소스 https://github.com/openjdk/jdk21u |

받은 파일의 SHA-256 은 `THIRD-PARTY-LICENSES.md` 에 있어 사본이 같은지 대조할 수 있다.

## 서면 제공

위 소스가 필요하면 {{연락처}} 로 요청한다. 이 설치본을 받은 날부터 3년 동안 대응 소스를 실비로 제공한다.
