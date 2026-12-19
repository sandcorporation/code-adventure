import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int probe(Direction d) {
        hero.turn(d);
        int n = 0;
        while (hero.canStep()) {
            hero.step();
            n++;
        }
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        hero.step(n);
        hero.turn(d);
        return n;
    }

    int dist(int a, int b) {
        if (a > b) {
            return a - b;
        }
        return b - a;
    }

    @Override
    public void run() {
        int sum = 0;
        for (int i = 0; i < 4; i++) {
            hero.step(dist(hero.getX(), 4 + i * 3));
            Direction d = Direction.LEFT;
            if (i % 2 == 1) {
                d = Direction.RIGHT;
            }
            int n = probe(d);
            sum += n;
        }
        hero.step(dist(hero.getX(), 15));
        hero.answer(sum * hero.ask());
        hero.step();
    }
}
