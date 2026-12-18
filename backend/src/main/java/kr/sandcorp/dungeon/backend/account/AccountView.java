package kr.sandcorp.dungeon.backend.account;

/**
 * API 로 나가는 계정. 비밀번호 해시는 여기 없다.
 * {@code locked}(로그인 시도 제한으로 잠김)는 관리자용 계정 목록·조회에서만 채워지고, 그 밖에서는 빠진다.
 */
public record AccountView(
        long id, long academyId, String username, String displayName, Role role, boolean active, Boolean locked) {
    public AccountView(long id, long academyId, String username, String displayName, Role role, boolean active) {
        this(id, academyId, username, displayName, role, active, null);
    }
}
