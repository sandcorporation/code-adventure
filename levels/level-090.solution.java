import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 9) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        while (hero.getY() < 5) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        while (hero.getX() > 3) {
            hero.step();
        }
    }
}
