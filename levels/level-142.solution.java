import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void face(Compass c) {
        while (hero.getFacing() != c) {
            hero.turnRight();
        }
    }

    void goX(int x) {
        if (x > hero.getX()) {
            face(Compass.EAST);
            hero.step(x - hero.getX());
        }
        if (x < hero.getX()) {
            face(Compass.WEST);
            hero.step(hero.getX() - x);
        }
    }

    void goY(int y) {
        if (y > hero.getY()) {
            face(Compass.SOUTH);
            hero.step(y - hero.getY());
        }
        if (y < hero.getY()) {
            face(Compass.NORTH);
            hero.step(hero.getY() - y);
        }
    }

    @Override
    public void run() {
        int[] xs = {2, 6, 10, 6};
        int[] ys = {6, 3, 3, 6};
        int[] order = hero.getKeyOrder();
        for (int i = 0; i < order.length; i++) {
            int k = order[i];
            goX(xs[k]);
            goY(ys[k]);
            goY(6);
        }
        goX(11);
    }
}
