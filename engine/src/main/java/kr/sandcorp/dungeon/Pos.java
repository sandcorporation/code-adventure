package kr.sandcorp.dungeon;

public record Pos(int x, int y) {
    Pos plus(Dir d) {
        return new Pos(x + d.dx, y + d.dy);
    }
}
