import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int sightings = 0;

    @Override
    public void onEnemySeen(Enemy e) {
        sightings++;
        if (sightings == 1) {
            hero.rest(2);
        } else {
            hero.rest(2);
            hero.rest(2);
        }
    }

    @Override
    public void run() {
        hero.step(60);
    }
}
