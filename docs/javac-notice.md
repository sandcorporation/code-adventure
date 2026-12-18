# javac 고지

학생이 쓴 Java 소스는 브라우저 안에서 컴파일된다. 이 컴파일러(`compiler.wasm`)는 OpenJDK 의 `javac` 를 TeaVM 으로 wasm 으로 옮긴 것이다([teavm-javac](https://github.com/konsoletyper/teavm-javac)).

- 컴파일러 라이선스: **GNU General Public License v2 + Classpath Exception**(OpenJDK). 전문은 설치 묶음의 `licenses/GPL-2.0-with-Classpath-Exception.txt`.
- 옮긴 도구(teavm-javac, TeaVM)의 라이선스: Apache License 2.0.
- 컴파일러는 화면 코드·엔진과 **섞이지 않고 파일로 따로** 실린다: `compiler.wasm`, `compiler.wasm-runtime.js`, `compile-classlib-teavm.bin`. 화면은 이 파일을 Web Worker 로 불러 쓸 뿐이다.
- 학생 소스는 컴파일러의 입력일 뿐이다. 학생 소스와 이 프로그램의 엔진·화면 소스는 이 라이선스의 영향을 받지 않는다.
- 이 파일들은 수정 없이 teavm-javac 공개 산출물 그대로 쓴다. 받은 파일의 SHA-256 은 설치 묶음의 `THIRD-PARTY-LICENSES.md` 에 있다.
- 같은 판의 teavm-javac 소스는 설치 묶음 안 `source/teavm-javac-source.tar.gz` 에 함께 들어 있다(판은 `source/VERSION.txt`). 바이너리와 소스를 같이 주므로 따로 요청할 필요가 없다.
- 그 밖의 소스를 받는 방법은 `SOURCE-OFFER.md`.

서버 이미지의 Java 개발 환경(Eclipse Temurin JDK 21)도 OpenJDK 이며 같은 라이선스(GPL 2.0 + Classpath Exception)다. 서버는 별 재판정 때 제출된 학생 소스를 이 JDK 의 `javac` 로 다시 컴파일한다(JRE 에는 `javac` 가 없다). 학생 소스는 이 라이선스의 영향을 받지 않는다.
