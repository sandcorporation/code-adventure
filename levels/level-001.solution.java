import kr.sandcorp.dungeon.Adventure;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step();
        hero.step();
        hero.step();
        hero.turnRight();
        hero.step();
        hero.step();
    }
}
