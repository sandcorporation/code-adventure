# 설치 — 백엔드 설정과 첫 관리자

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

학원 관리자는 다른 계정의 비밀번호를 API 로 다시 정할 수 있다. 마지막 관리자를 잃었다면 데이터 폴더의 `dungeon.db` 에서 `app_user` 의 `ACADEMY_ADMIN` 행을 지우고 위 1단계를 다시 한다.
