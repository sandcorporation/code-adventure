import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int scout() {
        int n = 0;
        while (hero.canStep()) {
            hero.step();
            n++;
        }
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        hero.step(n);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        return n;
    }

    @Override
    public void run() {
        hero.step(2);
        hero.turn(Direction.LEFT);
        int a = scout();
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        int b = scout();
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        int c = scout();
        int shortest = a;
        if (b < shortest) {
            shortest = b;
        }
        if (c < shortest) {
            shortest = c;
        }
        hero.turn(Direction.RIGHT);
        hero.step(shortest);
    }
}
