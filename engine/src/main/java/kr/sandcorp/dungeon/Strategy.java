package kr.sandcorp.dungeon;

/** 학생이 만드는 클래스가 구현하는 인터페이스: 모험가를 받아 행동 몇 개를 한다. 챕터 10. */
public interface Strategy {
    void act(Hero hero);
}
