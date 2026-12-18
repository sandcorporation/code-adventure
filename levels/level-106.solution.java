import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void uTurn() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        uTurn();
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(3);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        uTurn();
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(3);
    }
}
