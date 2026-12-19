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

    int toY(int y) {
        return y - hero.getY();
    }

    @Override
    public void run() {
        int sum = 0;
        for (int i = 0; i < 3; i++) {
            hero.step(toY(4 + i * 3));
            Direction d = Direction.LEFT;
            if (i % 2 == 1) {
                d = Direction.RIGHT;
            }
            int n = probe(d);
            sum += n;
        }
        hero.step(toY(11));
        hero.answer(sum - hero.ask());
        hero.step();
    }
}
