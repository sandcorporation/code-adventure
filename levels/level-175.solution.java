import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int sightings = 0;

    @Override
    public void onEnemySeen(Enemy e) {
        sightings++;
        if (sightings == 1) {
            hero.turnLeft();
            hero.turnRight();
        } else {
            hero.turnLeft();
            hero.turnRight();
            hero.turnLeft();
            hero.turnRight();
        }
    }

    @Override
    public void run() {
        hero.step(60);
    }
}
