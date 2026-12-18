package kr.sandcorp.dungeon;

/**
 * 학생 코드의 바탕 클래스. 학생은 이 클래스를 상속해 {@link #run()} 안에 모험가를 조종하는 코드를 쓴다.
 * {@code hero} 는 엔진이 실행 전에 넣어 준다.
 *
 * <p>on 으로 시작하는 메서드는 이벤트 핸들러다(챕터 9). 학생이 덮어쓰면 엔진이 그 일이 일어난 턴 끝에 부른다.
 * 규칙은 docs/student-api.md.
 */
public abstract class Adventure {
    protected Hero hero;

    final void attach(Hero hero) {
        this.hero = hero;
    }

    public abstract void run();

    /** 몬스터가 시야(단계 {@code sight} 칸)에 새로 들어왔다. 실행이 시작될 때 이미 보이는 몬스터도 부른다. */
    public void onEnemySeen(Enemy e) {}

    /** 벽이나 닫힌 문에 막혀 제자리에서 한 턴을 썼다. */
    public void onBlocked() {}

    /** 보물 칸을 처음 밟았다. */
    public void onTreasure() {}
}
