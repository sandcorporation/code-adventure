import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(1);
        hero.rest(2);
        hero.step(5);
        hero.rest(2);
        hero.step(4);
        hero.turnLeft();
        hero.turnLeft();
        hero.step(1);
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(4);
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(4);
    }
}

