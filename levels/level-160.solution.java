import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void face(Compass c) {
        while (hero.getFacing() != c) {
            hero.turnRight();
        }
    }

    void walk(int n) {
        for (int i = 0; i < n; i++) {
            while (hero.isTrapAhead()) {
                hero.rest();
            }
            hero.step();
        }
    }

    void goX(int x) {
        if (x > hero.getX()) {
            face(Compass.EAST);
            walk(x - hero.getX());
        } else if (x < hero.getX()) {
            face(Compass.WEST);
            walk(hero.getX() - x);
        }
    }

    void goY(int y) {
        if (y > hero.getY()) {
            face(Compass.SOUTH);
            walk(y - hero.getY());
        } else if (y < hero.getY()) {
            face(Compass.NORTH);
            walk(hero.getY() - y);
        }
    }

    @Override
    public void run() {
        int[] xs = {3, 3, 7, 11, 13};
        int[] ys = {1, 9, 2, 8, 1};
        int[] order = hero.getKeyOrder();
        for (int k : order) {
            goY(5);
            goX(xs[k]);
            goY(ys[k]);
        }
        goY(5);
        goX(15);
    }
}
