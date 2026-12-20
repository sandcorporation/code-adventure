import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(24);
        hero.turnRight();
        hero.step(5);
        hero.rest(2);
        hero.step(5);
        hero.turnRight();
        hero.step(11);
        hero.rest(2);
        hero.step(13);
        hero.turnRight();
        hero.step(8);
        hero.turnRight();
        hero.step(10);
        hero.rest(2);
        hero.step(12);
        hero.turnRight();
        hero.step(3);
        hero.rest(2);
        hero.step(3);
        hero.turnRight();
        hero.step(20);
        hero.turnRight();
        hero.step(4);
        hero.turnRight();
        hero.step(18);
        hero.turnRight();
        hero.step(2);
        hero.turnRight();
        hero.rest(2);
        hero.step(16);
    }
}
