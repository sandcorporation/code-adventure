import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void uTurn() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        while (hero.canStep()) {
            hero.step();
        }
        uTurn();
        while (hero.canStep()) {
            hero.step();
        }
    }
}
