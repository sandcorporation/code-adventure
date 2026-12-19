package kr.sandcorp.dungeon.backend.security;

import java.io.Serializable;
import java.util.Collection;
import java.util.List;
import kr.sandcorp.dungeon.backend.account.AccountRow;
import kr.sandcorp.dungeon.backend.account.AccountView;
import kr.sandcorp.dungeon.backend.account.Role;
import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/** 세션에 담기는 로그인 계정. 로그인이 끝나면 비밀번호 해시는 지워진다. {@code sessionVersion} 은 옛 세션에 없어도 0 으로 읽힌다. */
public final class AccountPrincipal implements UserDetails, CredentialsContainer, Serializable {
    private static final long serialVersionUID = 1L;

    private final long id;
    private final long academyId;
    private final String username;
    private final String displayName;
    private final Role role;
    private final boolean active;
    private final long sessionVersion;
    private String passwordHash;

    AccountPrincipal(AccountRow row) {
        this.id = row.id();
        this.academyId = row.academyId();
        this.username = row.username();
        this.displayName = row.displayName();
        this.role = row.role();
        this.active = row.active();
        this.sessionVersion = row.sessionVersion();
        this.passwordHash = row.passwordHash();
    }

    public long id() {
        return id;
    }

    public long academyId() {
        return academyId;
    }

    /** 로그인 때의 세션 무효 번호. 지금 DB 의 번호와 다르면 이 세션은 끊긴다. */
    long sessionVersion() {
        return sessionVersion;
    }

    public Role role() {
        return role;
    }

    public AccountView view() {
        return new AccountView(id, academyId, username, displayName, role, active);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }

    @Override
    public void eraseCredentials() {
        passwordHash = null;
    }
}
