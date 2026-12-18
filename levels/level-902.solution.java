import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        for (int i = 0; i < 3; i++) {
            hero.turn(Direction.LEFT);
            hero.turn(Direction.RIGHT);
            hero.turn(Direction.RIGHT);
            hero.step(2);
            hero.turn(Direction.LEFT);
            hero.step(2);
        }
        for (int i = 0; i < 2; i++) {
            hero.turn(Direction.LEFT);
            hero.turn(Direction.RIGHT);
            hero.step(3);
            hero.turn(Direction.RIGHT);
        }
        for (int i = 0; i < 2; i++) {
            hero.turn(Direction.LEFT);
            hero.turn(Direction.RIGHT);
            hero.step(2);
        }
    }
}
