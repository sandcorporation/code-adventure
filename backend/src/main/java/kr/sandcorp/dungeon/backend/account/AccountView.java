package kr.sandcorp.dungeon.backend.account;

/** API 로 나가는 계정. 비밀번호 해시는 여기 없다. */
public record AccountView(long id, long academyId, String username, String displayName, Role role, boolean active) {}
