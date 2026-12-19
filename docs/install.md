# 설치 — Docker 와 첫 관리자

## 학원 서버에 설치(Docker)

필요한 것: Docker(Compose v2 포함)가 깔린 PC·서버 하나. 이미지 하나(화면 + 백엔드)와 볼륨 하나(SQLite 파일)가 전부다. 실행기(브라우저 컴파일러)도 이미지 안에 있어 설치 뒤에는 바깥 주소에 기대지 않는다.

설치 묶음(`dungeon-install-<버전>.zip`, 릴리스에 붙는다)을 풀고 그 폴더에서:

```sh
cp env.example .env          # DUNGEON_ADMIN_PASSWORD 를 정해 넣는다(8자 이상, 기본값 없음)
docker compose up -d
```

`http://<서버 주소>:8080` 이 열리면 `.env` 의 아이디·비밀번호로 로그인한다. 로그인한 뒤에는 `.env` 에서 `DUNGEON_ADMIN_PASSWORD` 줄을 지운다(이미 관리자가 있으면 값이 있어도 아무것도 만들지 않는다).

갱신(데이터는 볼륨에 그대로 남는다):

```sh
docker compose pull && docker compose up -d
```

특정 판으로 고정하려면 `.env` 에 `DUNGEON_IMAGE=ghcr.io/sandcorporation/dungeon:<버전>` 을 둔다. 포트는 `DUNGEON_PORT`.

소스 요청 연락처는 `.env` 의 `BRAND_CONTACT_EMAIL` 에 넣는다. 서버가 고지문(`http://<서버 주소>/api/source-offer`)에 채워 내준다. 비어 있으면 서버가 시작 때 경고한다.

백업은 볼륨의 `dungeon.db` 한 파일이다: `docker compose cp dungeon:/data/dungeon.db ./dungeon.db.bak`. 지우기(데이터까지): `docker compose down -v`.

설치 묶음에는 제3자 구성 요소 목록(`THIRD-PARTY-LICENSES.md`), 라이선스 전문(`licenses/`), javac 고지(`javac-notice.md`), 소스 제공 안내(`SOURCE-OFFER.md`), javac 본체(OpenJDK)와 teavm-javac 소스(`source/`)가 함께 든다.

## 서버 준비: 바깥 통신 차단은 서버 방화벽에서

판정 컨테이너의 바깥 통신 차단은 compose 로 하지 않는다. 컨테이너를 `internal` 네트워크에 두면 게시한 포트(`DUNGEON_PORT`)가 열리지 않아서다. 판정 JVM 의 보안 관리자가 소켓·이름 풀이를 막지만, 컨테이너 자체의 바깥 방향 통신까지 닫으려면 학원 서버의 방화벽에서 막아야 한다.

- 막는 것: 컨테이너에서 바깥으로 나가는 연결(컨테이너 네트워크의 바깥 방향).
- 그대로 두는 것: 학생·강사 브라우저가 들어오는 게시 포트. 이미 맺어진 연결의 응답도 허용한다.

규칙은 서버의 방화벽 도구에 맞게 쓴다. 이 문서는 개발 문서의 「한계」와 같은 내용이다.

## 백엔드 설정과 첫 관리자

백엔드는 Spring Boot 하나이고 데이터는 SQLite 파일 하나(`<데이터 폴더>/dungeon.db`)다. 설치본에서는 데이터 폴더를 볼륨으로 건다. 스키마는 Flyway 가 띄울 때마다 알아서 올린다(`backend/src/main/resources/db/migration`).

## 설정 값

환경 변수로 준다.

| 변수 | 뜻 | 기본값 |
|---|---|---|
| `DUNGEON_DATA_DIR` | SQLite 파일이 놓일 폴더. 없으면 만든다 | `./data` |
| `DUNGEON_ADMIN_USERNAME` | 첫 학원 관리자 아이디(영문·숫자·`._-`, 3~40자) | **없음** |
| `DUNGEON_ADMIN_PASSWORD` | 첫 학원 관리자 비밀번호(8자 이상, 72바이트 이하) | **없음** |
| `DUNGEON_ADMIN_DISPLAY_NAME` | 관리자에게 보일 이름 | 아이디 |
| `DUNGEON_ACADEMY_NAME` | 첫 학원 이름 | `학원` |
| `DUNGEON_RUNNER` | 기본 실행기. `teavm`(브라우저에서 컴파일·실행) 또는 `server`(백엔드가 별도 JVM 에서 실행, 로그인한 계정만) | `teavm` |

서버는 학생이 낸 코드를 다시 컴파일해 별을 판정하므로(`docs/progress.md`) 이미지가 JRE 가 아니라 JDK 다. 동시 판정 수·메모리는 `dungeon.judge.*` 설정(같은 문서)으로 조절하고, 판정은 코드 하나당 자식 JVM 하나(최대 힙 128m)를 잠깐 쓴다. 설치본 compose 는 컨테이너를 비루트·읽기 전용·권한 없음으로 열고 메모리 2g·CPU 2·프로세스 512개로 막는다(`.env` 의 `DUNGEON_MEMORY`·`DUNGEON_CPUS`·`DUNGEON_PIDS` 로 바꾼다. 학생 수가 많아 동시 판정이 밀리면 메모리를 늘린다).

## 첫 관리자 만들기

비밀번호의 기본값은 없다. 설치하는 사람이 정한다.

1. 처음 띄울 때 `DUNGEON_ADMIN_USERNAME` 과 `DUNGEON_ADMIN_PASSWORD` 를 함께 준다. 백엔드가 학원 하나와 학원 관리자 하나를 만든다(비밀번호는 BCrypt 해시로만 저장한다).
2. 관리자가 로그인한 뒤에는 이 두 값을 환경에서 지운다. 학원 관리자가 이미 있으면 값이 있어도 아무것도 만들지 않는다(다른 계정을 덮어쓰지 않는다).
3. 이후 학원·반·강사·학생 계정은 학원 관리자가 API(`docs/accounts.md`)로 만든다.

두 값을 모두 비워 두면 관리자 없이 뜨고, 로그에 경고만 남긴다. 하나만 주거나 비밀번호가 8자 미만이면 백엔드가 뜨지 않는다.

```sh
# 개발용으로 소스에서 띄울 때
DUNGEON_ADMIN_USERNAME=owner DUNGEON_ADMIN_PASSWORD='<정한 비밀번호>' ./gradlew :backend:bootRun
```

Docker 로 띄울 때도 같은 변수를 `-e`(또는 compose 의 `environment`)로 주고, 데이터 폴더를 볼륨으로 건다.

```sh
docker run -e DUNGEON_DATA_DIR=/data -v dungeon-data:/data \
  -e DUNGEON_ADMIN_USERNAME=owner -e DUNGEON_ADMIN_PASSWORD='<정한 비밀번호>' <이미지>
```

## 비밀번호를 잊었을 때

학원 관리자는 다른 계정의 비밀번호를 `/admin` 에서 다시 정할 수 있다(잠금도 풀린다). 강사·관리자 계정은 틀린 비밀번호를 여러 번 보내도 잠기지 않고 응답만 점점 늦어진다(`docs/accounts.md`). 학생 계정은 5번 틀리면 10분 잠기고 관리자가 `/admin` 에서 푼다.

### 관리자 비밀번호를 서버에서 다시 정하기

관리자 비밀번호를 잃었거나 관리자 로그인이 안 될 때, 서버를 만질 수 있는 사람이 한다. `.env` 에 아래 세 줄을 두고 컨테이너를 다시 만든다(`docker compose up -d` — 환경이 바뀌면 컨테이너가 새로 만들어진다):

```sh
DUNGEON_ADMIN_RESET=true
DUNGEON_ADMIN_USERNAME=<다시 정할 관리자 아이디>
DUNGEON_ADMIN_PASSWORD=<새 비밀번호, 8자 이상>
```

그 관리자의 비밀번호가 새 값으로 바뀌고 로그인 잠금·틀린 횟수가 지워진다. 그 아이디가 학원 관리자가 아니면 아무것도 바꾸지 않고 서버가 뜨지 않는다(`docker compose logs`). 로그인되는 것을 본 뒤 세 줄을 `.env` 에서 지우고 `docker compose up -d` 로 다시 만든다 — 남겨 두면 다시 띄울 때마다 비밀번호가 그 값으로 돌아간다.
