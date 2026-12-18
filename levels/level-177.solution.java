import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void onTreasure() {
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
        hero.step(60);
    }
}
