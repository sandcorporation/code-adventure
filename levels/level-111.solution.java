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
        walkTurn(20, Direction.RIGHT);
        walkTurn(20, Direction.LEFT);
        walkTurn(20, Direction.LEFT);
        walkTurn(20, Direction.RIGHT);
        walkTurn(20, Direction.RIGHT);
    }
}
