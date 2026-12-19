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

    void go(int n) {
        hero.step(n);
    }

    @Override
    public void run() {
        int sum = 0;
        for (int i = 0; i < 4; i++) {
            go(3);
            sum += probe(i % 2 == 0 ? Direction.LEFT : Direction.RIGHT);
        }
        go(2);
        hero.answer(sum);
        hero.step();
    }
}
