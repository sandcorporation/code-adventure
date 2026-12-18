import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean got = false;

    @Override
    public void onBlocked() {
        if (got) {
            hero.turnLeft();
        } else {
            hero.turnRight();
        }
    }

    @Override
    public void onTreasure() {
        got = true;
        hero.turnLeft();
        hero.turnLeft();
    }

    @Override
    public void onEnemySeen(Enemy e) {
        hero.turnLeft();
        hero.turnRight();
    }

    @Override
    public void run() {
        hero.step(120);
    }
}
