import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int toX(int x) {
        return x - hero.getX();
    }

    int toY(int y) {
        return y - hero.getY();
    }

    @Override
    public void run() {
        hero.step(toX(5));
        hero.turn(Direction.RIGHT);
        hero.step(toY(3));
        hero.turn(Direction.LEFT);
        hero.step(toX(9));
        hero.turn(Direction.RIGHT);
        hero.step(toY(6));
    }
}
