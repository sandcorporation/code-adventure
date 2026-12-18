import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void pause(int turns) {
        for (int i = 0; i < turns / 2; i++) {
            hero.turnLeft();
            hero.turnRight();
        }
    }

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
        hero.turnLeft();
        hero.turnLeft();
    }

    @Override
    public void onEnemySeen(Enemy e) {
        pause(2);
    }

    @Override
    public void run() {
        hero.step(120);
    }
}
