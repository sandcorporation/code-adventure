import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean safe() {
        return hero.canStep() && !hero.isTrapAhead();
    }

    void walk(int n) {
        for (int i = 0; i < n; i++) {
            while (!safe()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }

    int measure() {
        int n = 0;
        while (hero.canStep()) {
            walk(1);
            n++;
        }
        return n;
    }

    @Override
    public void run() {
        int n = measure();
        for (int i = 0; i < 2; i++) {
            hero.turn(Direction.RIGHT);
            walk(n);
        }
        hero.turn(Direction.RIGHT);
        for (int k = n - 2; k >= 2; k -= 2) {
            walk(k);
            hero.turn(Direction.RIGHT);
            walk(k);
            hero.turn(Direction.RIGHT);
        }
    }
}
