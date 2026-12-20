package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 단계 JSON 의 `naiveExpect`(순진한 풀이가 받는 별·놓치는 별·보물을 못 줍는 판·못 줍는 열쇠)와 순진한 풀이를 돌린 Trace 를 맞춰 본다.
 * 칸 뜻은 docs/level-format.md 「순진한 풀이 기대」.
 */
final class NaiveExpect {
    private NaiveExpect() {
    }

    private static final List<Trace.Star> KINDS = List.of(Trace.Star.ESCAPE, Trace.Star.TREASURE, Trace.Star.CODE);

    /** 어긋난 곳을 한 줄씩. 비면 기대와 같다. `level` 은 단계 JSON 을 파싱한 Map. */
    static List<String> problems(Map<?, ?> level, Trace t) {
        List<String> out = new ArrayList<>();
        if (!(level.get("naiveExpect") instanceof Map<?, ?> e)) {
            out.add("naiveExpect 가 없다 — 순진한 풀이가 받는 별(earns)·놓치는 별(misses)·보물을 못 줍는 판(missedWorlds)·못 줍는 열쇠(missedKeys)를 적는다");
            return out;
        }
        Set<String> earns = names(e.get("earns"), "earns", out);
        Set<String> misses = names(e.get("misses"), "misses", out);
        Set<String> worlds = names(e.get("missedWorlds"), "missedWorlds", out);
        List<Integer> keys = numbers(e.get("missedKeys"), "missedKeys", out);
        // 보스방(boss)은 출구에 못 닿는 변형 판 이름을 적는다. 다른 단계는 칸을 두지 않는다(= 빈 목록).
        Set<String> escapeWorlds = e.containsKey("missedEscapeWorlds") ? names(e.get("missedEscapeWorlds"), "missedEscapeWorlds", out) : new LinkedHashSet<>();
        if (!out.isEmpty()) return out;
        for (Trace.Star s : KINDS) {
            Trace.StarState got = t.star(s);
            boolean wantEarn = earns.contains(s.json);
            boolean wantMiss = misses.contains(s.json);
            if (wantEarn && wantMiss) out.add(s.json + " 별이 earns 와 misses 에 모두 있다");
            else if (wantEarn && got != Trace.StarState.EARNED) out.add(s.json + " 별: 받을 줄 알았는데 " + got.name().toLowerCase());
            else if (wantMiss && got != Trace.StarState.MISSED) out.add(s.json + " 별: 놓칠 줄 알았는데 " + got.name().toLowerCase());
            else if (!wantEarn && !wantMiss && got != Trace.StarState.PENDING) out.add(s.json + " 별이 기대에 없는데 " + got.name().toLowerCase());
        }
        if (!new LinkedHashSet<>(t.missedWorlds).equals(worlds)) {
            out.add("보물을 못 주운 판: 기대 " + worlds + " ≠ 실제 " + t.missedWorlds);
        }
        if (!new LinkedHashSet<>(t.missedEscapeWorlds).equals(escapeWorlds)) {
            out.add("출구에 못 닿은 판: 기대 " + escapeWorlds + " ≠ 실제 " + t.missedEscapeWorlds);
        }
        if (!t.missedKeys.equals(keys)) {
            out.add("못 주운 열쇠: 기대 " + keys + " ≠ 실제 " + t.missedKeys);
        }
        return out;
    }

    private static List<Integer> numbers(Object v, String field, List<String> out) {
        List<Integer> list = new ArrayList<>();
        if (!(v instanceof List<?> l)) {
            out.add("naiveExpect." + field + " 가 없거나 목록이 아니다");
            return list;
        }
        for (Object o : l) {
            if (!(o instanceof Long n) || list.contains(n.intValue())) out.add("naiveExpect." + field + " 에 정수가 아니거나 겹친 값 " + o);
            else list.add(n.intValue());
        }
        return list;
    }

    private static Set<String> names(Object v, String field, List<String> out) {
        Set<String> set = new LinkedHashSet<>();
        if (!(v instanceof List<?> l)) {
            out.add("naiveExpect." + field + " 가 없거나 목록이 아니다");
            return set;
        }
        for (Object o : l) {
            if (!(o instanceof String s) || !set.add(s)) out.add("naiveExpect." + field + " 에 문자열이 아니거나 겹친 값 " + o);
        }
        return set;
    }
}
