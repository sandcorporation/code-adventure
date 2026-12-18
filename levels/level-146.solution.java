import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Direction[] turns = new Direction[]{Direction.RIGHT, Direction.LEFT, Direction.RIGHT, Direction.LEFT, Direction.RIGHT, Direction.LEFT};
        for (Direction t : turns) {
            while (hero.canStep()) {
                hero.step();
            }
            hero.turn(t);
        }
        while (hero.canStep()) {
            hero.step();
        }
    }
}
