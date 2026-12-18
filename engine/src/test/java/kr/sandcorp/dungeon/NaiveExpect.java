package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 단계 JSON 의 `naiveExpect`(순진한 풀이가 받는 별·놓치는 별·보물을 못 줍는 판)와 순진한 풀이를 돌린 Trace 를 맞춰 본다.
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
            out.add("naiveExpect 가 없다 — 순진한 풀이가 받는 별(earns)·놓치는 별(misses)·보물을 못 줍는 판(missedWorlds)을 적는다");
            return out;
        }
        Set<String> earns = names(e.get("earns"), "earns", out);
        Set<String> misses = names(e.get("misses"), "misses", out);
        Set<String> worlds = names(e.get("missedWorlds"), "missedWorlds", out);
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
        return out;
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
