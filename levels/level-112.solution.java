import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walkTurn(int n, Direction d) {
        hero.step(n);
        hero.turn(d);
    }

    @Override
    public void run() {
        walkTurn(2, Direction.LEFT);
        walkTurn(4, Direction.RIGHT);
        walkTurn(2, Direction.RIGHT);
        walkTurn(4, Direction.LEFT);
        hero.step(2);
    }
}
