import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int dist(int a, int b) {
        if (a > b) {
            return a - b;
        }
        return b - a;
    }

    @Override
    public void run() {
        hero.step(dist(hero.getX(), 7));
        hero.turn(Direction.RIGHT);
        hero.step(dist(hero.getY(), 5));
        hero.turn(Direction.RIGHT);
        hero.step(dist(hero.getX(), 3));
        hero.turn(Direction.RIGHT);
        hero.step(dist(hero.getY(), 3));
    }
}
