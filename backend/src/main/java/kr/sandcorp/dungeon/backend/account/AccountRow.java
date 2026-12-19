package kr.sandcorp.dungeon.backend.account;

/** 저장소 안에서만 쓰는 계정 행(해시 포함). */
public record AccountRow(
        long id, long academyId, String username, String passwordHash, String displayName, Role role, boolean active, long sessionVersion) {
    public AccountView view() {
        return new AccountView(id, academyId, username, displayName, role, active);
    }
}
