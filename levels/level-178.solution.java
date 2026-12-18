import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean turnRightNext = true;

    @Override
    public void onBlocked() {
        if (turnRightNext) {
            hero.turnRight();
        } else {
            hero.turnLeft();
        }
        turnRightNext = !turnRightNext;
    }

    @Override
    public void onEnemySeen(Enemy e) {
        hero.rest(2);
    }

    @Override
    public void run() {
        hero.step(80);
    }
}
