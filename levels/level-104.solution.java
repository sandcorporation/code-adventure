import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void uTurn() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        hero.step(4);
        uTurn();
        hero.step(6);
    }
}
