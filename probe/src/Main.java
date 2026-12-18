public class Main {
    public static void main(String[] args) {
        Hero hero = new Hero();
        new Student().run(hero);
        System.out.println("steps=" + hero.steps());
    }
}
