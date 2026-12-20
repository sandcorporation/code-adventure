# 계정·로그인·권한 API

세션 로그인이다. 로그인하면 `JSESSIONID` 쿠키(HttpOnly, SameSite=Lax)가 오고, 화면과 API 가 같은 출처에서 뜬다. 서버는 아무 요청에나 `XSRF-TOKEN` 쿠키를 내려 주고, 바꾸는 요청(POST·PUT·PATCH·DELETE, 로그인 포함)은 그 값을 `X-XSRF-TOKEN` 머리글로 되돌려 보내야 한다. 없으면 403.

로그인하지 않았으면 `/api/**` 는 401(`/api/auth/login` 제외). 세션 안의 계정이 삭제·비활성·역할 변경됐으면 다음 요청에서 세션이 끊긴다. 비밀번호를 다시 정하거나 계정을 끄면 그 계정에 이미 로그인한 세션이 모두 끊기고(다음 요청이 401), 계정을 다시 켜도 옛 세션은 되살아나지 않는다 — 다시 로그인해야 한다. 자기 비밀번호를 다시 정한 그 세션만 이어진다. 이름 바꾸기·「이 계정 제한 풀기」는 세션을 건드리지 않는다.

## 로그인 시도 제한

계정 하나가 연달아 5번 틀리면 그 계정 로그인을 10분 막는다. 막힌 동안은 맞는 비밀번호도 429 로 거절한다. 맞게 로그인하면 틀린 횟수가 0 이 된다. 시간이 지나면 저절로 풀리고, 그 뒤 횟수는 다시 센다. 같은 교실의 다른 학생·같은 주소의 다른 계정은 영향이 없다(주소 기준은 세지 않는다 — 학원 PC 여럿이 한 주소를 쓴다). 없는 아이디는 셀 계정이 없어 늘 401 이다. 횟수·시간은 `dungeon.security.login.max-failures`, `dungeon.security.login.lock-duration` 으로 바꾼다.

## 역할

| 역할 | 값 | 할 수 있는 것 |
|---|---|---|
| 학원 관리자 | `ACADEMY_ADMIN` | 자기 학원의 계정·반을 만들고 관리 |
| 강사 | `INSTRUCTOR` | 자기가 속한 반과 그 구성원(학생·강사)을 봄 |
| 학생 | `STUDENT` | 자기 정보와 자기 반 이름만 봄 |

다른 학원의 계정·반은 어느 역할에게도 「없음」(404)이다. 같은 학원이지만 권한이 없으면 403.

## 엔드포인트

| 메서드·경로 | 누가 | 내용 |
|---|---|---|
| `POST /api/auth/login` `{username, password}` | 누구나 | 성공 시 계정(`id, academyId, username, displayName, role, active`), 실패는 401(아이디·비밀번호 어느 쪽이 틀렸는지 알리지 않는다), 잠긴 학생 계정은 429 |
| `POST /api/auth/logout` | 로그인 | 204 |
| `GET /api/me` · `GET /api/academy` | 로그인 | 자기 계정 · 자기 학원 |
| `GET /api/session` | 누구나 | 로그인해 있으면 `/api/me` 와 같은 계정, 아니면 204. 첫 화면이 로그인 전을 콘솔 오류(`/api/me` 의 401) 없이 묻는 길 |
| `GET /api/classrooms` | 로그인 | 관리자는 학원의 모든 반, 강사·학생은 자기가 속한 반 |
| `GET /api/classrooms/{id}/members` | 관리자·강사(자기 반만) | 구성원 목록. 학생은 403 |
| `GET /api/classrooms/{id}/progress` | 관리자·강사(자기 반만) | 반 진도: [teacher.md](teacher.md) |
| `DELETE /api/classrooms/{id}/students/{userId}/call` | 관리자·강사(자기 반만) | 학생의 열린 강사 호출 끝내기(204, 열린 호출이 없으면 404) |
| `GET·PATCH /api/classrooms/{id}/settings` | 관리자·강사(자기 반만) | 반 설정 `{sound, slot1~slot4}`. 행이 없으면 소리 켬·칸 넷 꺼짐. PATCH 는 보낸 칸만 바꾼다 |
| `GET /api/me/settings` | 로그인 | 나에게 적용되는 반 설정 `{sound}`: 속한 반 중 하나라도 소리를 껐으면 false. 학생 자신의 끄기(브라우저 저장)와는 따로 곱해진다 |
| `POST /api/classrooms` `{name}` | 관리자 | 반 만들기(이름 중복 409) |
| `PUT·DELETE /api/classrooms/{id}/members/{userId}` | 관리자 | 반에 넣기·빼기 |
| `GET /api/accounts[?role=]` · `GET /api/accounts/{id}` | 관리자 | 학원의 계정(`locked`: 로그인 시도 제한으로 잠김) |
| `POST /api/accounts` `{username, password, displayName, role, classroomIds?}` | 관리자 | 계정 만들기(아이디 중복 409, 비밀번호 8자 미만 400) |
| `PATCH /api/accounts/{id}` `{displayName?, active?}` | 관리자 | 이름 바꾸기·계정 끄기(자기 자신은 못 끈다) |
| `PUT /api/accounts/{id}/password` `{password}` | 관리자 | 비밀번호 다시 정하기(잠금도 풀린다, 그 계정의 다른 세션과 기기 쿠키가 모두 끊긴다) |
| `POST /api/accounts/{id}/unlock` | 관리자 | 로그인 시도 제한(학생 잠금·강사·관리자의 기기별 간격 전부) 풀기(204) |

오류는 `{"message": "…"}` 로 온다.

## 로그인 시도 제한

계정 기준으로 센다(학원 PC 여럿이 한 주소를 쓴다). 시도는 비밀번호를 검사하기 **전에** 한 문장으로 세고 그 값으로 거절한다 — 한꺼번에 수백 건을 보내도 비밀번호를 검사받는 횟수는 한도(`dungeon.security.login.max-failures`, 5)를 넘지 못한다.

| 계정 | 한도를 넘으면 |
|---|---|
| 학생 | `lock-duration`(10분) 동안 로그인 막음(429). 옳은 비밀번호도 거절한다. 관리자가 `/admin` 에서 풀거나 비밀번호를 다시 정하면 풀린다 |
| 강사·학원 관리자 | **막지 않는다**(학생이 틀린 비밀번호로 이 계정을 잠가 둘 수 없게). 「다음 시도 허용 시각」을 **계정 × 기기**마다 둔다 — 한도에 닿은 시도부터 다음 시도까지의 간격이 `staff-delay-step`(250ms) 에서 두 배씩 늘어난다(쿠키가 맞는 기기는 `staff-delay-max`(2s) 까지, 처음 보는 기기는 원격 주소마다 따로 `staff-new-device-delay-max`(60s) 까지). 그 시각 전에 온 시도는 비밀번호를 검사하지 않고 429(`Retry-After` 포함)로 거절한다 — 동시에 몇 건을 보내도 같은 간격 안에서는 한 건만 검사받는다. 거절된 시도는 횟수도 간격도 밀지 않는다. 로그인에 성공하면 그 기기 칸이 지워지고, 관리자가 비밀번호를 다시 정하거나 「이 계정 제한 풀기」를 누르면 그 계정의 모든 칸이 지워진다 |

### 기기 쿠키(강사·관리자)

학생 PC 의 스크립트가 강사 아이디를 50ms 마다 두드려도 강사가 수업 내내 429 를 받지 않게(OWASP device cookie), 그 계정으로 로그인에 성공한 브라우저는 서명 쿠키 `device` 를 받는다.

- 제한 창을 쿠키가 맞는 기기마다 따로 센다. 쿠키가 없거나 맞지 않는 시도(서명이 깨짐·지어냄·다른 계정의 쿠키·철회된 쿠키)는 「처음 보는 기기」 칸을 **원격 주소별로**(`ip:<주소>`) 쓴다 — 학생 PC 하나가 두드려도 막히는 것은 그 PC 주소의 칸뿐이고 간격은 60초가 상한이다. 주소는 연결의 원격 주소이고, `DUNGEON_TLS_PROXY=true` 일 때만 `X-Forwarded-For` 의 맨 오른쪽 값(프록시가 본 접속 주소)을 쓴다. 같은 공용 NAT 뒤 PC 들은 한 칸을 함께 쓴다(`docs/install.md` 「알려진 한계」).
- 한 기기 칸에서 `dungeon.security.login.device-revoke-after`(5)회를 넘게 틀리면 그 쿠키의 기기 번호를 `staff_device_revoked` 에 적어 철회하고 쿠키를 지우게 한다(응답에 만료 `Set-Cookie`). 철회된 쿠키는 처음 보는 기기로 취급되고, 다음 로그인에 성공하면 새 기기 번호의 쿠키를 받는다. 강사가 학생 PC 에서 한 번 로그인해 남은 쿠키로 비밀번호를 무한 대입하는 길을 막는다.
- 쿠키 값은 `<기기 번호>.<HMAC-SHA256 서명>` 이고 `HttpOnly`·`SameSite=Strict`, 경로는 `/api/auth/login`, TLS 프록시 뒤(`DUNGEON_TLS_PROXY=true`)에서는 `Secure` 도 붙는다. 학생에게는 주지 않는다.
- 서명은 키·계정 번호·기기 번호·비밀번호 해시를 묶는다. 계정 비밀번호를 바꾸면 그 계정의 기기 쿠키가 모두 무효가 된다(새로 로그인하면 다시 받는다).
- 서명 키는 서버가 처음 뜰 때 데이터 볼륨의 `device-cookie.key`(권한 600)로 만든다. 저장소·이미지에는 없고 설치본마다 다르다. 이 파일이 없어지면(새 볼륨에 되살린 경우 등) 새로 만들고, 옛 쿠키는 처음 보는 기기로 취급될 뿐 아무것도 막히지 않는다. DB 백업에는 들어 있지 않다.
- 관리자 화면(`/admin`)의 계정 줄에 제한이 걸려 있으면 「제한 중」(학생은 「잠김」)과 「이 계정 제한 풀기」가 보인다(`POST /api/accounts/{id}/unlock`).

관리자가 묶였거나 비밀번호를 잃었으면 서버에서 푼다: `docs/install.md` 「서버 셸에서 로그인 제한 풀기」(`java -jar /app/app.jar unlock <아이디>`)·「관리자 비밀번호를 서버에서 다시 정하기」.

## 스키마(`V1__accounts.sql`, `V2__login_lock.sql`, `V5__staff_login_throttle.sql`, `V6__staff_login_window_per_device.sql`)

| 표 | 칸 |
|---|---|
| `academy` | `id`, `name`, `created_at` |
| `app_user` | `id`, `academy_id`, `username`(전체에서 유일), `password_hash`, `display_name`, `role`, `active`, `created_at`, `failed_logins`·`locked_until`(epoch 밀리초, V2), `session_version`(V8: 비밀번호를 다시 정하거나 계정을 끄면 1 올라간다. 세션은 로그인 때의 번호를 들고 있고 요청마다 비교한다. 기존 계정은 0), (V6 에서 `next_login_at` 칸을 `staff_login_window` 로 옮겼다) |
| `staff_login_window` | `user_id`·`device_id`(쿠키의 기기 번호, 쿠키 없는 시도는 빈 문자열), `failed_logins`, `next_login_at`(그 칸의 다음 시도 허용 시각, epoch 밀리초) — 기본 키 (`user_id`, `device_id`) |
| `classroom` | `id`, `academy_id`, `name`(학원 안에서 유일), `created_at` |
| `classroom_member` | `classroom_id`, `user_id` — 반의 학생·강사 |

마이그레이션 도구는 Flyway 다. 파일 이름 `V<번호>__<이름>.sql`, 이미 적용된 파일은 고치지 않고 새 번호를 더한다. SQLite 는 연결마다 외래 키·WAL·잠금 대기를 켠다(`DataSourceConfig`).

## 진도

학생 진도(별·제출 횟수·힌트·마지막 코드)는 `/api/progress/**` 가 맡는다: [progress.md](progress.md). 모험가 꾸미기(`/api/look`)는 [look.md](look.md), 도감(`/api/dex`)은 [dex.md](dex.md).

## 강사 화면

강사·관리자는 앱(`/`)에서 로그인하면 위 막대에 「반 진도」가 생긴다(`#/class`). 강사는 로그인하면 바로 자기 반 진도로 간다: [teacher.md](teacher.md).

## 관리자 화면

`/admin` 에서 로그인한다. 관리자는 반·학생·강사 탭에서 계정을 만들고, 이름·비밀번호를 고치고, 끄고 켠다(지우지 않는다). 학생은 `이름 ⇥ 아이디 ⇥ 비밀번호` 표를 붙여넣어 한 번에 만든다. 개발 서버는 `/api` 를 `DUNGEON_API`(기본 `http://localhost:8080`)로 넘긴다.
