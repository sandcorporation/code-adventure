package kr.sandcorp.dungeon;

/**
 * 학생 코드의 바탕 클래스. 학생은 이 클래스를 상속해 {@link #run()} 안에 모험가를 조종하는 코드를 쓴다.
 * {@code hero} 는 엔진이 실행 전에 넣어 준다.
 */
public abstract class Adventure {
    protected Hero hero;

    final void attach(Hero hero) {
        this.hero = hero;
    }

    public abstract void run();
}
