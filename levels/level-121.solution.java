import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int len() {
        return 4;
    }

    @Override
    public void run() {
        hero.step(len());
        hero.turn(Direction.RIGHT);
        hero.step(len());
    }
}
