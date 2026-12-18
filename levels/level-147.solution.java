import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walk() {
        while (hero.canStep()) {
            hero.step();
        }
    }

    @Override
    public void run() {
        Direction[] turns = new Direction[]{Direction.RIGHT, Direction.RIGHT, Direction.LEFT, Direction.LEFT, Direction.LEFT, Direction.RIGHT, Direction.RIGHT};
        for (int i = 0; i < turns.length; i++) {
            walk();
            hero.turn(turns[i]);
        }
        walk();
    }
}
