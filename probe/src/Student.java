public class Student {
    // 학생이 쓰는 코드(20줄 안팎): run() 안에 hero.step() 몇 줄과 for
    public void run(Hero hero) {
        hero.step();
        hero.step();
        hero.step();
        for (int i = 0; i < 4; i++) {
            hero.step();
            hero.step();
        }
        for (int i = 0; i < 3; i++) {
            hero.step();
        }
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
    }
}
