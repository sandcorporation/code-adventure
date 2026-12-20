# 설치 — Docker 와 첫 관리자

## 학원 서버에 설치(Docker)

필요한 것: Docker(Compose v2 포함)가 깔린 PC·서버 하나. 이미지 하나(화면 + 백엔드)와 볼륨 하나(SQLite 파일)가 전부다. 실행기(브라우저 컴파일러)도 이미지 안에 있어 설치 뒤에는 바깥 주소에 기대지 않는다.

설치 묶음(`dungeon-install-<버전>.zip`, 릴리스에 붙는다)을 풀고 그 폴더에서:

```sh
cp env.example .env          # 아래 값을 정해 넣는다
docker compose up -d
```

`.env` 에서 **처음 띄우기 전에** 정할 것:

- `DUNGEON_ADMIN_USERNAME` · `DUNGEON_ADMIN_PASSWORD`: 첫 학원 관리자(비밀번호 8자 이상, 기본값 없음). 이미 관리자가 있는 서버(데이터 볼륨을 이어 쓸 때)에서는 비밀번호 줄을 비워도 된다.
- `DUNGEON_ACADEMY_NAME`: 학원 이름. **처음 띄울 때만 적용된다** — 나중에 `.env` 를 고쳐도 이미 만들어진 학원 이름은 바뀌지 않으니 처음에 정한다.
- `BRAND_CONTACT_EMAIL`: 소스 요청 연락처(권장, 아래). 비워도 서버는 뜬다.

첫 로그인과 계정 만들기:

1. `http://<서버 주소>:8080` 을 열고 「로그인」에서 `.env` 의 관리자 아이디·비밀번호로 로그인한다. 로그인하면 위 막대에 「관리」 링크가 보인다.
2. 「관리」 또는 주소창에 `http://<서버 주소>:8080/admin` 을 열면 관리 화면이다. 반·강사·학생 계정은 여기서 만든다(명단을 붙여 넣어 한꺼번에도 된다).
3. 로그인되는 것을 본 뒤 `.env` 에서 `DUNGEON_ADMIN_PASSWORD` 줄을 지우고 컨테이너를 다시 만든다: `docker compose up -d`(환경이 바뀌면 컨테이너가 새로 만들어진다 — 데이터는 볼륨에 그대로). 이미 관리자가 있으면 값이 있어도 아무것도 만들지 않지만, 비밀번호를 설정 파일에 남겨 두지 않는다.

### 갱신

데이터는 볼륨(기본 이름 `dungeon-data`)에 그대로 남는다. 프로젝트·볼륨 이름은 폴더 이름과 무관하게 고정되어 있어, 새 묶음을 다른 이름의 폴더에 풀어도 같은 볼륨을 쓴다. 새 판으로 올리는 길은 둘이다.

- **새 묶음으로**: 아래 순서로 한다. 묶음의 `compose.yaml` 이 그 판의 이미지를 가리킨다.
  1. 옛 폴더에서 백업을 뜬다. 옛 묶음에 `backup.sh` 가 있으면 `./backup.sh`(아래 「백업과 되살리기」). **없으면(v0.1.4 이하) 서버를 멈춘 다음 복사한다**:
     ```sh
     docker compose stop -t 60        # down 이 아니다. 정상 종료가 WAL 을 본 파일에 합친다
     docker compose cp dungeon:/data/dungeon.db ./dungeon-backup-old.db
     docker compose cp dungeon:/data/dungeon.db-wal .   # "Could not find the file" 이 나와야 정상(WAL 이 없다)
     chmod 600 dungeon-backup-old.db  # 학생 이름·진도·제출 코드가 든 개인정보 파일이다
     ```
     떠 있는 채로 `docker compose cp dungeon:/data/dungeon.db …` 하면 안 된다 — 옛 묶음 `INSTALL.md` 의 백업 줄이 그 방법인데, 최근 쓰기가 `dungeon.db-wal` 에 있어 복사본이 계정·진도가 빠진 빈 껍데기가 된다(v0.1.4 서버로 시험하면 4KB 짜리 빈 DB 가 나왔고, 멈춘 뒤 복사본에는 계정이 모두 있었다). `dungeon.db-wal` 이 있다고 나오면 서버가 정상 종료되지 않은 것이니 그 파일도 같이 꺼내 두고 서버를 한 번 더 `docker compose up -d` → `stop` 해 합친 뒤 다시 복사한다. 이 파일은 새 폴더에서 `./restore.sh dungeon-backup-old.db` 로 되살릴 수 있다.
  2. **옛 스택을 먼저 내린다**: 옛 폴더에서 `docker compose down`. **`-v` 를 붙이지 않는다**(붙이면 데이터가 지워진다). 옛 스택이 떠 있으면 새 스택이 같은 포트(`DUNGEON_PORT`, 기본 8080)를 못 잡아 `port is already allocated` 로 뜨지 못한다 — 그 오류가 보이면 옛 스택이 아직 떠 있는 것이니 `docker ps` 로 찾아 내린다.
  3. 새 묶음을 새 폴더에 풀고 옛 폴더의 `.env` 를 복사한다. **옛 묶음이 v0.1.4 이하였으면 여기서 멈추고** 아래 「v0.1.4 이하로 만든 서버를 올릴 때」의 `DUNGEON_VOLUME` 한 줄을 `.env` 에 더한다 — 그 줄 없이 4번으로 가면 비어 있는 새 볼륨이 떠서 빈 학원을 만난다(관리자만 있고 학생·진도가 없다).
  4. 새 폴더에서 `docker compose up -d`. 진도와 계정(관리자 포함)이 그대로 보인다(v0.1.4 이하 볼륨이면 3번의 한 줄을 더한 뒤에).
- **이미지 이름만 바꿔서**: `.env` 에 `DUNGEON_IMAGE=ghcr.io/sandcorporation/dungeon:<버전>` 을 두고 `docker compose pull && docker compose up -d`.

`docker compose pull` 만 하면 묶음에 박힌 판을 다시 받을 뿐 새 판으로 오르지 않는다. 포트는 `DUNGEON_PORT`.

**옛 `.env` 에 `DUNGEON_PORT=<주소>:<포트>` 처럼 주소를 붙여 적었다면**(v0.1.4 이하의 게시 주소 묶기, 예: `DUNGEON_PORT=192.168.0.10:8080`) 새 판에서는 둘로 나눈다: `DUNGEON_PORT=<포트>` 와 `DUNGEON_BIND=<주소>`(예: `DUNGEON_PORT=8080`, `DUNGEON_BIND=192.168.0.10`). 나누지 않으면 게시 값이 `0.0.0.0:<주소>:<포트>:8080` 이 되어 스택이 뜨지 않는다.

**v0.1.4 이하로 만든 서버를 올릴 때**: 그 판의 묶음은 볼륨 이름이 폴더 이름을 따라갔다(`<폴더 이름>_dungeon-data`, 폴더 `dungeon-install-v0.1.4` 면 `dungeon-install-v014_dungeon-data` — 점은 빠지고 소문자가 된다). 새 묶음의 기본 볼륨(`dungeon-data`)은 비어 있으므로 옛 볼륨 이름을 `.env` 에 한 줄 적어 이어 받는다:

```sh
docker volume ls | grep dungeon-data      # 옛 볼륨 이름을 찾는다(예: dungeon-install-v014_dungeon-data)
echo 'DUNGEON_VOLUME=dungeon-install-v014_dungeon-data' >> .env
```

이어 받은 볼륨은 그 이름 그대로 계속 쓴다(이름을 옮기지 않는다). `up` 때 `volume … already exists but was created for project …` 경고가 한 줄 나오는데 옛 프로젝트 이름으로 만든 볼륨을 쓴다는 알림일 뿐이니 무시한다. 새 폴더에서 `docker compose up -d` 한 뒤 옛 계정으로 로그인되고 진도가 보이는지 본다. 보이지 않으면 `docker compose down`(`-v` 없이) 하고 볼륨 이름을 다시 확인한다 — 옛 볼륨은 지워지지 않았다.

소스 요청 연락처는 `.env` 의 `BRAND_CONTACT_EMAIL` 에 넣는다 — 이 서버를 운영하는 쪽이 GPL 구성 요소의 소스 요청을 받을 이메일이다(학원 문의 창구가 아니다). 서버가 고지문(`http://<서버 주소>/api/source-offer`)에 채워 내준다. 비워도 서버는 뜬다: 고지문에는 자리표시가 나가고 서버가 시작 때 경고를 남긴다.

### 백업과 되살리기

묶음에 두 파일이 든다(묶음 폴더에서 실행한다).

```sh
./backup.sh                      # 지금 데이터를 dungeon-backup-<날짜-시각>.db 한 파일로(서버는 멈추지 않는다)
./restore.sh dungeon-backup-….db # 되살리기
```

`dungeon.db` 파일을 그냥 복사하면 안 된다 — 실행 중인 SQLite 는 최근 쓰기를 `dungeon.db-wal` 에 두고 있어서 복사본에서 최근 진도가 빠진다. `backup.sh` 는 SQLite 가 읽기 한 번 안에서 일관된 복사본을 만들게 한다(`java -jar /app/app.jar backup`).

- 백업 파일에는 학생 이름·진도·제출한 코드가 들어 있다(개인정보). `backup.sh` 가 권한 600 으로 만든다. 서버 밖(다른 디스크·학원이 정한 보관 장소)에 두되 그 폴더의 접근을 막고, 보관 기간이 지나면 지운다. 메일·공용 폴더로 보내지 않는다.
- 되살리기 순서(`restore.sh` 가 한다): ① 서버를 멈춘다 ② 지금 데이터를 볼륨 안 `dungeon.db.before-restore-<날짜-시각>` 한 파일로 떠 둔다(시각은 `backup.sh` 의 백업 파일 이름과 같은 서버 시각이다) — 서버가 멈추기 전 마지막 진도(`dungeon.db-wal` 에 남은 것)까지 담기고, 되살릴 때마다 이름이 달라(같은 초에 다시 하면 끝에 번호가 붙는다) 여러 번 되살려도 먼저 사본이 남는다. 되돌리려면 그 파일을 `restore.sh` 에 넘긴다(볼륨 안 파일은 `docker compose cp dungeon:/data/<이름> .` 으로 꺼낸다). 지금 DB 가 깨져 사본을 못 뜨면 원본 셋(`dungeon.db`·`-wal`·`-shm`)을 그대로 `dungeon.db.before-restore-<날짜-시각>`(`-wal`·`-shm` 붙임)으로 옮기고 계속한다 — 되살리기는 DB 가 깨졌을 때 가장 필요하다. 쓸모가 없어지면 직접 지운다 ③ 백업 파일을 앱 사용자 소유로 `dungeon.db` 에 넣는다(손으로 `docker compose cp` 하면 파일 소유자가 호스트 사용자여서 앱이 쓰지 못해 로그인이 500 이 된다) ④ 서버를 띄우고 뜰 때까지 기다린다. 서버가 내려가 있어도 된다(`restore.sh` 가 띄운다). 새 서버에서도 된다. 중간에 실패하면 — ④ 서버가 뜨지 않는 경우도 포함한다(이 서버와 맞지 않는 백업, 더 새 버전의 백업 등) — 되살린 DB 를 치우고 ②의 원래 데이터를 제자리로 돌린 뒤 볼륨의 임시 파일(`restore.incoming`)을 지우고 서버를 다시 띄운다. 이때 ②의 사본은 제자리로 돌아가 `dungeon.db.before-restore-*` 이름으로는 남지 않는다. `restore.sh` 는 파일 머리만 SQLite 인지 보므로 백업이 이 서버의 것인지는 서버가 뜨는지로 판가름난다.
- 되살린 뒤에는 백업 시점의 진도가 그대로이고 관리자·학생 로그인이 된다(설치 묶음 시험이 이 길을 돈다). 백업 뒤에 쓴 진도는 돌아오지 않는다.
- **되살리면 그 뒤의 비밀번호 재설정·계정 끄기도 되돌아간다.** 백업을 뜬 뒤에 바꾼 비밀번호는 옛 비밀번호로, 끈 계정은 켜진 채로 돌아온다.
- **되살린 뒤 로그인 계정은 백업 속 계정이다.** 관리자 아이디·비밀번호도 백업을 뜬 시점의 것이고, 지금 `.env` 의 `DUNGEON_ADMIN_USERNAME`·`DUNGEON_ADMIN_PASSWORD` 로는 바뀌지 않는다(그 값은 관리자가 하나도 없는 서버를 처음 만들 때만 쓰인다). 새 서버에 되살리면 `.env` 의 관리자 값은 쓰이지 않고 백업의 관리자로 로그인한다. 백업 속 관리자 비밀번호를 모르면 「관리자 비밀번호를 서버에서 다시 정하기」(`DUNGEON_ADMIN_RESET`)로 정한다.
- 지우기(데이터까지): `docker compose down -v` 는 그 폴더의 `.env` 가 가리키는 볼륨을 지운다. `.env` 에 `DUNGEON_VOLUME` 이 없으면 `dungeon-data`(폴더를 바꿔도 같은 볼륨), 있으면(위 「v0.1.4 이하로 만든 서버」처럼 옛 볼륨을 이어 받은 설치) 그 이름의 볼륨이다. 지우기 전에 `docker volume ls` 로 이름을 확인하고, `.env` 가 없는 폴더에서 돌리면 비어 있는 기본 볼륨만 지워지고 이어 받은 데이터는 남는다. 이어 받은 v0.1.4 볼륨은 새 프로젝트가 아니라 옛 프로젝트 이름(`<폴더>`)으로 만든 것이다. 시험한 Docker Compose 2.33 에서는 `down -v` 가 이 볼륨도 지웠다(`Volume … Removed`). 그러나 Compose 판에 따라 `Skipped Volume … belongs to project …` 로 건너뛰는 경우가 있다 — **`down -v` 뒤에 `docker volume ls` 로 이름이 사라졌는지 본다.** 남아 있으면 `docker volume rm <볼륨 이름>` 으로 직접 지운다(되돌릴 수 없다).

설치 묶음에는 제3자 구성 요소 목록(`THIRD-PARTY-LICENSES.md`), 라이선스 전문(`licenses/`), javac 고지(`javac-notice.md`), 소스 제공 안내(`SOURCE-OFFER.md`), javac 본체(OpenJDK)와 teavm-javac 소스(`source/`)가 함께 든다.

### TLS(HTTPS)

학원 밖에서도 접속하게 하거나 로그인 정보가 학원 망을 지나가는 것이 마음에 걸리면 HTTPS 로 연다. 앱은 TLS 를 직접 하지 않는다 — 앞에 리버스 프록시(Caddy·nginx 등)를 두고 인증서는 프록시가 맡는다.

1. `.env` 에 `DUNGEON_TLS_PROXY=true` 를 두고 `docker compose up -d`. 로그인 쿠키(세션·XSRF)에 `Secure` 가 걸리고, 앱이 프록시가 보내는 `X-Forwarded-Proto`·`X-Forwarded-Host`·`X-Forwarded-For` 를 믿는다(`X-Forwarded-For` 는 로그인 제한이 접속한 PC 주소별로 갈리게 쓴다 — 프록시가 이 머리글을 **덧붙이지 말고 자기가 본 접속 주소로 정해** 보내야 한다. 아래 예 참고. 앱은 맨 오른쪽 값을 쓴다). 정확히 `true` 일 때만 켜진다 — `false`·비움이면 둘 다 꺼진 채라 누가 `X-Forwarded-*` 를 보내도 믿지 않는다. **HTTPS 로만 접속할 때 켠다** — `Secure` 쿠키는 평문 HTTP 로 여는 주소에서는 저장되지 않아 로그인이 되지 않는다.
2. 프록시가 같은 서버에 있으면 `.env` 에 `DUNGEON_BIND=127.0.0.1` 도 둔다. 앱 포트(`DUNGEON_PORT`, 기본 8080)가 서버 안에서만 열려, 프록시를 거치지 않은 평문 주소로는 들어올 수 없다. 프록시가 다른 서버에 있으면 `DUNGEON_BIND` 를 프록시 쪽으로 닿는 그 서버의 주소로 두고, 그 주소로는 프록시 서버만 닿게 네트워크를 나눈다.

**Docker 와 호스트 방화벽**: Docker 는 게시한 포트(`ports:`)를 호스트 방화벽 앞단(iptables 의 `DOCKER` 체인)에서 처리한다. 그래서 `ufw deny 8080` 같은 규칙으로는 게시된 포트가 막히지 않는다(`ufw status` 에 막힘으로 보여도 밖에서 닿는다). 포트를 좁히는 믿을 만한 길은 `DUNGEON_BIND` 로 게시 주소를 정하는 것이다. 기본값(`0.0.0.0`, 모든 인터페이스)은 학생 PC 가 닿게 하려는 값이다. 학원 망 안에서만 닿게 하려면 서버의 그 망 쪽 주소를 `DUNGEON_BIND` 에 둔다. 그 밖의 필터는 `DOCKER-USER` 체인에 건다(Docker 문서).

```
# Caddy (Caddyfile) — 인증서와 X-Forwarded-*(밖에서 온 X-Forwarded-For 는 버리고 접속 주소로 정한다) 는 Caddy 가 알아서 한다
dungeon.example.org {
    reverse_proxy 127.0.0.1:8080
}
```

```
# nginx (server 블록 안; 인증서 줄은 생략)
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

켠 뒤에는 브라우저 개발자 도구(저장소 → 쿠키)에서 `JSESSIONID`·`XSRF-TOKEN` 에 `Secure` 가 붙었는지 본다.

## 서버 준비: 바깥 통신 차단은 서버 방화벽에서

판정 컨테이너의 바깥 통신 차단은 compose 로 하지 않는다. 컨테이너를 `internal` 네트워크에 두면 게시한 포트(`DUNGEON_PORT`)가 열리지 않아서다. 판정 JVM 의 보안 관리자가 소켓·이름 풀이를 막지만, 컨테이너 자체의 바깥 방향 통신까지 닫으려면 학원 서버의 방화벽에서 막아야 한다.

- 막는 것: 컨테이너에서 바깥으로 나가는 연결(컨테이너 네트워크의 바깥 방향).
- 그대로 두는 것: 학생·강사 브라우저가 들어오는 게시 포트. 이미 맺어진 연결의 응답도 허용한다.

규칙은 서버의 방화벽 도구에 맞게 쓴다.

## 백엔드 설정과 첫 관리자

백엔드는 Spring Boot 하나이고 데이터는 SQLite 파일 하나(`<데이터 폴더>/dungeon.db`)다. 설치본에서는 데이터 폴더를 볼륨으로 건다. 스키마는 Flyway 가 띄울 때마다 알아서 올린다.

## 설정 값

환경 변수로 준다.

| 변수 | 뜻 | 기본값 |
|---|---|---|
| `DUNGEON_DATA_DIR` | SQLite 파일이 놓일 폴더. 없으면 만든다 | `./data` |
| `DUNGEON_ADMIN_USERNAME` | 첫 학원 관리자 아이디(영문·숫자·`._-`, 3~40자) | **없음** |
| `DUNGEON_ADMIN_PASSWORD` | 첫 학원 관리자 비밀번호(8자 이상, 72바이트 이하) | **없음** |
| `DUNGEON_ADMIN_DISPLAY_NAME` | 관리자에게 보일 이름 | 아이디 |
| `DUNGEON_ACADEMY_NAME` | 첫 학원 이름. 처음 띄울 때만 적용된다 | `학원` |
| `DUNGEON_TLS_PROXY` | 정확히 `true` 일 때만 쿠키에 `Secure`, 프록시의 `X-Forwarded-*` 를 믿는다(위 「TLS」) | 꺼짐 |
| `DUNGEON_BIND` | 설치본 compose 가 포트를 여는 호스트 주소. 프록시만 닿게 하려면 `127.0.0.1`(위 「TLS」) | `0.0.0.0` |
| `DUNGEON_ADMIN_RESET` | `true` 면 관리자 비밀번호를 서버에서 다시 정한다(아래 「비밀번호를 잊었을 때」) | 꺼짐 |
| `DUNGEON_RUNNER` | 기본 실행기. `teavm`(브라우저에서 컴파일·실행) 또는 `server`(백엔드가 별도 JVM 에서 실행, 로그인한 계정만) | `teavm` |

서버는 학생이 낸 코드를 다시 컴파일해 별을 판정하므로 이미지가 JRE 가 아니라 JDK 다. 동시 판정 수·메모리는 `dungeon.judge.*` 설정으로 조절하고, 판정은 코드 하나당 자식 JVM 하나(최대 힙 128m)를 잠깐 쓴다. 설치본 compose 는 컨테이너를 비루트·읽기 전용·권한 없음으로 열고 메모리 2g·CPU 2·프로세스 512개로 막는다(`.env` 의 `DUNGEON_MEMORY`·`DUNGEON_CPUS`·`DUNGEON_PIDS` 로 바꾼다. 학생 수가 많아 동시 판정이 밀리면 메모리를 늘린다).

## 첫 관리자 만들기

비밀번호의 기본값은 없다. 설치하는 사람이 정한다.

1. 처음 띄울 때 `DUNGEON_ADMIN_USERNAME` 과 `DUNGEON_ADMIN_PASSWORD` 를 함께 준다. 백엔드가 학원 하나와 학원 관리자 하나를 만든다(비밀번호는 BCrypt 해시로만 저장한다).
2. 관리자가 로그인한 뒤에는 이 두 값을 환경에서 지운다. 학원 관리자가 이미 있으면 값이 있어도 아무것도 만들지 않는다(다른 계정을 덮어쓰지 않는다).
3. 이후 학원·반·강사·학생 계정은 학원 관리자가 관리 화면(`/admin`)에서 만든다.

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

## 강사 화면(반 진도)

- **찾는 길**: 강사 계정으로 로그인하면 바로 이 화면(`http://<서버 주소>:8080/#/class`)이 열린다. 학원 관리자는 로그인한 뒤 위 막대의 「반 진도」 단추를 누른다. 반이 여럿이면 화면 위의 목록에서 반을 고른다. 강사는 자기가 속한 반만, 관리자는 학원의 모든 반을 본다.
- **갱신**: 3초마다 서버에 다시 물어 새로고침 없이 바뀐다. 호출 중인 학생이 맨 위(오래 기다린 순), 나머지는 이름 순이다.
- **실패·힌트 열**: 머리글 「지금 단계 실패」「지금 단계 힌트」 — 학생이 지금 있는 단계만의 값이다. 다른 단계로 가면 이전 단계의 실패·힌트는 이 표에서 보이지 않는다.
- **위 네 숫자**: 선생님 호출 · 반 중간 진도 · 한 문제에서 3번 이상 실패한 학생 수 · ★3 단계 비율.
- **상태 칸**(위에 있는 것이 먼저 적용된다):

  | 상태 | 뜻 |
  |---|---|
  | 호출 (기다린 시간) | 학생이 힌트의 마지막 단계(선생님 부르기)를 열었다. 「끝내기」를 누를 때까지 남는다. 칸에 부른 단계(「1-1 에서 부름」)가 붙고, 학생이 그 뒤 다른 단계로 갔으면 「· 지금 1-3」도 붙는다 |
  | 막힘 | 지금 단계에서 3번 이상 실패했고 아직 출구에 못 닿았다 |
  | 시작 전 | 아직 아무 단계도 풀기 시작하지 않았다 |
  | 깼어요 | 마지막으로 낸 실행이 출구에 닿았다 |
  | 풀이 중 | 단계를 풀고 있다 |

- **키보드**: `↑` `↓` 로 학생을 고르고, 고른 학생이 호출 중이면 `C` 로 호출을 끝낸다(행의 「끝내기」 단추도 같다). 고른 학생 행과 새 호출·끝낸 호출은 화면 낭독기가 읽어 준다.

## 비밀번호를 잊었을 때

학원 관리자는 다른 계정의 비밀번호를 관리 화면(`/admin`)에서 다시 정할 수 있다(잠금도 풀리고, 그 계정에 이미 로그인한 다른 PC 의 세션도 끊긴다 — 교실 PC 에 로그인한 채 남은 세션을 끊는 길이다. 계정을 끄는 것도 같다). 강사·관리자 계정은 틀린 비밀번호를 여러 번 보내도 잠기지 않고 시도 사이 간격만 점점 늘어난다(그 사이 온 시도는 429). 그 계정으로 로그인한 적 있는 브라우저(기기 쿠키)는 자기 칸을 따로 써서 최대 2초, 처음 보는 기기(쿠키 없음)는 **접속한 PC 의 주소마다** 칸이 따로라 최대 60초 — 한 학생 PC 가 아이디를 두드려도 막히는 것은 그 PC 의 칸뿐이고, 다른 PC 의 강사는 바로 들어간다. 어느 쪽이든 관리자 화면의 「이 계정 제한 풀기」로 푼다. 한 기기 칸에서 5번을 넘게 틀리면 그 기기 쿠키는 철회되어 처음 보는 기기로 취급된다(다음 로그인에 성공하면 새 쿠키를 받는다). 학생 계정은 5번 틀리면 10분 잠기고 관리자가 `/admin` 에서 푼다.

### 서버 셸에서 로그인 제한 풀기

관리자 자신이 묶여 풀 사람이 없을 때 서버를 만질 수 있는 사람이 푼다(서버는 멈추지 않는다). 그 계정의 학생 잠금과 모든 기기·주소 칸의 간격이 지워진다:

```sh
docker compose exec dungeon java -jar /app/app.jar unlock <아이디>
```

"로그인 제한을 풀었다: <아이디>" 가 나오면 된다. 없는 아이디면 "그런 아이디가 없다" 를 내고 아무것도 바꾸지 않는다. 비밀번호까지 잃었으면 아래 「관리자 비밀번호를 서버에서 다시 정하기」.

### 관리자 비밀번호를 서버에서 다시 정하기

관리자 비밀번호를 잃었거나 관리자 로그인이 안 될 때, 서버를 만질 수 있는 사람이 한다. `.env` 에 아래 세 줄을 두고 컨테이너를 다시 만든다(`docker compose up -d` — 환경이 바뀌면 컨테이너가 새로 만들어진다):

```sh
DUNGEON_ADMIN_RESET=true
DUNGEON_ADMIN_USERNAME=<다시 정할 관리자 아이디>
DUNGEON_ADMIN_PASSWORD=<새 비밀번호, 8자 이상>
```

그 관리자의 비밀번호가 새 값으로 바뀌고 로그인 잠금·틀린 횟수가 지워진다. 그 아이디가 학원 관리자가 아니면 아무것도 바꾸지 않고 서버가 뜨지 않는다(`docker compose logs`). 로그인되는 것을 본 뒤 세 줄을 `.env` 에서 지우고 `docker compose up -d` 로 다시 만든다 — 남겨 두면 다시 띄울 때마다 비밀번호가 그 값으로 돌아간다.

## 알려진 한계

- **로그인 제한의 「처음 보는 기기」 칸은 접속 주소로 가른다.** 여러 PC 가 한 공용 NAT·프록시 뒤에서 같은 주소로 보이면(여러 PC 가 한 공유기를 거치거나 Windows·Mac 의 Docker Desktop 처럼 모든 접속이 한 주소로 보이는 서버, 프록시가 `X-Forwarded-For` 를 보내지 않는 경우) 그 PC 들은 한 칸을 함께 쓴다 — 그 가운데 한 PC 의 스크립트가 아이디를 두드리면 같은 주소의 쿠키 없는 강사도 최대 60초 기다린다. 쿠키가 있는 강사 브라우저는 영향이 없고, 어느 경우에도 위 「서버 셸에서 로그인 제한 풀기」·관리 화면의 「이 계정 제한 풀기」로 푼다.
