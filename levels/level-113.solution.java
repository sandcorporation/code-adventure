import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walkTurn(int n, Direction d) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            hero.step();
        }
        hero.turn(d);
    }

    @Override
    public void run() {
        for (int i = 0; i < 10; i++) {
            walkTurn(20, Direction.RIGHT);
            walkTurn(20, Direction.LEFT);
        }
    }
}
