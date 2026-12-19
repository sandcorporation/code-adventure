import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walk() {
        while (hero.canStep()) {
            hero.step();
        }
    }

    @Override
    public void run() {
        walk();
        hero.turn(Direction.RIGHT);
        walk();
        hero.turn(Direction.RIGHT);
        walk();
        hero.turn(Direction.LEFT);
        walk();
        hero.turn(Direction.LEFT);
        walk();
    }
}
