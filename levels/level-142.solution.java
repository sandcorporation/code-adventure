import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Direction[] turns = new Direction[]{Direction.RIGHT, Direction.LEFT, Direction.RIGHT};
        int[] lens = new int[4];
        for (int i = 0; i < lens.length; i++) {
            while (hero.canStep()) {
                hero.step();
                lens[i]++;
            }
            if (i < turns.length) {
                hero.turn(turns[i]);
            }
        }
    }
}
