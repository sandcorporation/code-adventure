import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walkTurn(int n, Direction d) {
        hero.step(n);
        hero.turn(d);
    }

    @Override
    public void run() {
        for (int i = 0; i < 2; i++) {
            walkTurn(3, Direction.RIGHT);
            walkTurn(3, Direction.LEFT);
        }
        hero.step(1);
    }
}
