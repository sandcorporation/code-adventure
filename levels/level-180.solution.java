import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void onBlocked() {
        hero.turnRight();
        if (hero.isBlocked()) {
            hero.turnLeft();
            hero.turnLeft();
        }
    }

    @Override
    public void onTreasure() {
        turnAround();
    }

    void turnAround() {
        for (int i = 0; i < 2; i++) {
            hero.turnLeft();
        }
    }

    @Override
    public void onEnemySeen(Enemy e) {
        hero.rest(2);
    }

    @Override
    public void run() {
        hero.step(400);
    }
}
