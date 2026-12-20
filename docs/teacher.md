# 강사 화면: 반 진도와 강사 호출

강사는 자기 반 학생들의 진도·별·힌트·지금 단계를 한 화면(`#/class`, 반이 여럿이면 `#/class/<반 id>`)에서 본다. 학생이 힌트의 마지막 단계(강사 호출)를 열면 그 반 강사 화면의 학생 행에 「호출」 표시가 뜬다. 화면은 3초마다 서버에 다시 물어 새로고침 없이 바뀐다. 순위표는 없다: 호출 중인 학생이 먼저(오래 기다린 순), 나머지는 이름 순이다.

## 권한

| 누가 | `GET /api/classrooms/{id}/progress` · `DELETE …/students/{userId}/call` |
|---|---|
| 강사 | 자기가 속한 반만. 같은 학원의 다른 반은 403, 다른 학원의 반은 404 |
| 관리자 | 자기 학원의 모든 반. 다른 학원의 반은 404 |
| 학생·로그인 안 함 | 403 · 401 |

반에는 학생 계정(켜진 것)만 나온다. 학생이 두 반에 속하면 두 반 강사 모두에게 보인다.

## 반 진도

`GET /api/classrooms/{id}/progress` → `{classroom, students[]}`. 학생 한 명:

| 칸 | 뜻 |
|---|---|
| `id` `displayName` `username` | 계정 |
| `stars` | 받은 별 전부 |
| `fullStarLevels` · `touchedLevels` | ★3 을 받은 단계 수 · 손댄 단계 수 |
| `hints` | 연 힌트 단계 총수 |
| `current` | 마지막으로 손댄 단계 `{levelId, fails, attempts, hints[], stars, lastEnd, updatedAt}`(진도가 없으면 없음) |
| `chapter` `chapterStars` `chapterStarsMax` | `current` 가 든 챕터(1–10)와 그 챕터에서 받은 별·최대(60). 챕터 밖 단계(숨은 던전 등)면 `chapter` 없고 최대 0 |
| `stuck` | `current` 에서 3번 이상 실패(같은 코드를 다시 실행해도 돌릴 때마다 한 번씩 센다. 컴파일 오류로 끝난 실행도 한 번으로 센다 — 이때 `current.lastEnd` 는 `compile-error`)하고 출구에 못 닿았다. 모든 단계가 3번이다 — 힌트 열림 기준(일반 3번·보스방 2번)과는 보스방에서 한 번 다르고(보스방은 힌트가 막힘보다 먼저 열린다), 컴파일 오류는 막힘에만 세고 힌트 셈에는 세지 않는다(#212) |
| `call` | 열린 강사 호출 `{id, levelId, fails, calledAt, waitingSeconds}`(없으면 없음) |

마지막 코드는 싣지 않는다.

## 강사 호출

학생이 단계에서 힌트 `teacher` 단계를 처음 열면(`POST /api/progress/levels/{id}/hints` 의 `{stage: "teacher"}`) 서버가 그 학생의 호출을 연다. 학생 한 명에게 열린 호출은 하나라, 이미 열려 있으면 부른 때는 그대로 두고 단계·실패 횟수만 새로 가리킨다. 강사가 `DELETE …/call` 로 끝내면(화면의 「끝내기」·`C`) 호출이 닫히고 기록은 남는다(`resolved_at`, `resolved_by`).

강사가 호출을 끝낸 뒤 같은 단계에서 학생이 힌트 화면의 「다시 부르기」(`H`)를 누르면 같은 `{stage: "teacher"}` 가 다시 가고 새 호출이 열린다(힌트 기록은 그대로).

화면 쪽의 `dungeon:teacher-call` 사건은 이 서버 동작과 따로 계속 나온다(손님 모드 시험용).

## 화면

화면을 쓰는 법(찾는 길·갱신·네 숫자·열·키보드)과 상태(호출 · 막힘 · 깼어요 · 풀이 중 · 시작 전)의 뜻은 `docs/install.md` 「강사 화면(반 진도)」가 정본이다 — 설치 묶음의 `INSTALL.md` 에도 같은 글이 실린다.

구현 쪽 약속: 호출 칸에는 부른 단계가 「1-1 에서 부름」으로 붙고, 학생이 그 뒤 다른 단계로 갔으면 「1-1 에서 부름 · 지금 1-3」으로 구별한다(`call.levelId` 와 `current.levelId`). 고른 행은 화면 낭독기가 「선택됨」으로 읽고, 새 호출과 끝낸 호출은 알림 영역(`role=status`)이 학생 이름과 함께 읽는다. 3초마다 다시 읽어도 바뀐 학생의 행만 고치고, 바뀌지 않은 행(고른 행 포함)은 같은 요소로 두어 초점도 낭독도 되풀이되지 않는다. 고른 행이 바뀌거나 순서가 옮겨지면 초점이 그 학생 행을 따라간다.

## 스키마(`V4__teacher_call.sql`)

`teacher_call`: `id`, `user_id`, `level_id`, `fails`, `called_at`, `resolved_at`, `resolved_by`. `user_id` 에 열린 줄(`resolved_at IS NULL`)이 하나만 있게 부분 유일 색인을 둔다.
