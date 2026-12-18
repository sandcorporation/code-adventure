import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void onBlocked() {
        hero.turnRight();
    }

    @Override
    public void onEnemySeen(Enemy e) {
        for (int i = 0; i < 2; i++) {
            hero.turnLeft();
            hero.turnRight();
        }
    }

    @Override
    public void run() {
        hero.step(40);
    }
}
