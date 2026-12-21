package kr.sandcorp.dungeon;

import java.io.ByteArrayInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/**
 * 학생 코드의 클래스 파일이 기대도 되는 클래스만 쓰는지 본다(서버 재판정의 보안 경계, JVM 전용).
 * 브라우저의 TeaVM 은 `System`·`Runtime` 도 컴파일해 주므로 브라우저 컴파일도 같은 목록(`class-allowlist.json`, web 의 `runner/class-allowlist.ts`)으로
 * 실행하기 전에 막는다. 서버는 진짜 JDK 에서 돌리므로 같은 울타리를 클래스 파일의 상수 풀로 세운다: 클래스 항목(메서드·필드의 주인, 클래스 상수)과 메서드·필드 서술자(`(…)Ljava/lang/Class;`)에
 * 나오는 클래스가 모두 허용 목록 안이어야 한다. `System`·`Runtime`·`Thread`·`java.io`·`java.net`·`java.nio`·`Class`(반사) 는 목록에 없다.
 */
public final class ClassAllowlist {
    private ClassAllowlist() {}

    private static final String RESOURCE = "/kr/sandcorp/dungeon/class-allowlist.json";

    // 정본은 class-allowlist.json 한 곳이다(브라우저 컴파일도 같은 글을 읽는다): 학생 API 의 클래스(`kr.sandcorp.dungeon`, 엔진 안쪽은 뺀다) ·
    // `java.lang` 에서 열어 두는 것(기본 값·문자열·수학·예외, 열거형·레코드·람다·문자열 이어 붙이기가 쓰는 바탕) ·
    // 람다·문자열 이어 붙이기·레코드·switch 패턴이 컴파일되면 쓰는 부트스트랩(이것만으로는 반사에 못 닿는다 — `Class` 가 서술자에 나오면 걸린다) ·
    // `java.util` 에서 열어 두는 것(모음·도우미, 입출력(Scanner)·시계(Timer)·파일 읽기(Properties) 는 뺀다) ·
    // 컴파일러가 열거형·레코드·람다·문자열 이어 붙이기에 끼워 넣는 호출(서술자에 `Class`·`TypeDescriptor` 가 나오지만 학생이 반사에 닿는 길이 아니라 서술자는 검사하지 않고 주인 클래스만 검사한다).
    private static final Set<String> ENGINE;
    private static final Set<String> LANG;
    private static final Set<String> BOOTSTRAP;
    private static final Set<String> UTIL;
    private static final List<String> OPEN_PACKAGES;
    private static final Set<String> SYNTHETIC_CALLS;

    static {
        try (java.io.InputStream in = ClassAllowlist.class.getResourceAsStream(RESOURCE)) {
            if (in == null) throw new IllegalStateException(RESOURCE + " 가 없다");
            @SuppressWarnings("unchecked")
            java.util.Map<String, Object> m = (java.util.Map<String, Object>) Json.parse(new String(in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
            ENGINE = strings(m, "engine");
            LANG = strings(m, "lang");
            BOOTSTRAP = strings(m, "bootstrap");
            UTIL = strings(m, "util");
            OPEN_PACKAGES = List.copyOf(strings(m, "openPackages"));
            SYNTHETIC_CALLS = strings(m, "syntheticCalls");
        } catch (IOException e) {
            throw new IllegalStateException(RESOURCE + " 를 못 읽었다", e);
        }
    }

    @SuppressWarnings("unchecked")
    private static Set<String> strings(java.util.Map<String, Object> m, String key) {
        return Set.copyOf(((List<Object>) m.get(key)).stream().map(String.class::cast).toList());
    }

    /** 클래스 파일 하나가 허용 밖 클래스를 쓰면 그 이름(내부 이름 `java/lang/System`)들을, 아니면 빈 목록을 돌려준다. `own` 은 학생이 만든 클래스 이름들. */
    public static List<String> violations(byte[] classFile, Set<String> own) {
        Set<String> bad = new TreeSet<>();
        for (String name : referencedClasses(classFile)) if (!allowed(name, own)) bad.add(name);
        return new ArrayList<>(bad);
    }

    static boolean allowed(String internalName, Set<String> own) {
        String top = internalName;
        int dollar = top.indexOf('$');
        // 학생의 안쪽 클래스(`Walker$Leg`)는 own 에 통째로 있고, 표준 안쪽 클래스(`Map$Entry`)는 바깥 이름으로 본다.
        if (own.contains(top)) return true;
        if (dollar > 0) top = top.substring(0, dollar);
        if (own.contains(top)) return true;
        if (ENGINE.contains(top) || BOOTSTRAP.contains(internalName) || BOOTSTRAP.contains(top)) return true;
        if (top.startsWith("java/lang/") && top.indexOf('/', 10) < 0) return LANG.contains(top.substring(10));
        for (String open : OPEN_PACKAGES) if (top.startsWith(open)) return top.indexOf('/', open.length()) < 0;
        if (top.startsWith("java/util/") && top.indexOf('/', 10) < 0) return UTIL.contains(top.substring(10));
        return false;
    }

    /** 상수 풀에서 클래스 항목·서술자에 나오는 클래스의 내부 이름들(배열은 원소 클래스, 기본형은 뺌). */
    static Set<String> referencedClasses(byte[] classFile) {
        Set<String> out = new TreeSet<>();
        try (DataInputStream in = new DataInputStream(new ByteArrayInputStream(classFile))) {
            if (in.readInt() != 0xCAFEBABE) throw new IllegalArgumentException("클래스 파일이 아니다");
            in.readUnsignedShort();
            in.readUnsignedShort();
            int count = in.readUnsignedShort();
            String[] utf8 = new String[count];
            int[] classNames = new int[count];
            int[] descriptors = new int[count];
            int[] nameOf = new int[count]; // NameAndType 의 이름 칸
            int[] refOwner = new int[count]; // Methodref·InterfaceMethodref 의 주인 클래스 칸
            int[] refNameAndType = new int[count];
            java.util.Arrays.fill(classNames, -1);
            java.util.Arrays.fill(descriptors, -1);
            for (int i = 1; i < count; i++) {
                int tag = in.readUnsignedByte();
                switch (tag) {
                    case 1 -> utf8[i] = in.readUTF();
                    case 3, 4 -> in.readInt();
                    case 5, 6 -> {
                        in.readLong();
                        i++;
                    }
                    case 7 -> classNames[i] = in.readUnsignedShort();
                    case 8, 16, 19, 20 -> {
                        int idx = in.readUnsignedShort();
                        if (tag == 16) descriptors[i] = idx; // MethodType
                    }
                    case 10, 11 -> {
                        refOwner[i] = in.readUnsignedShort();
                        refNameAndType[i] = in.readUnsignedShort();
                    }
                    case 9, 17, 18 -> in.readInt();
                    case 12 -> {
                        nameOf[i] = in.readUnsignedShort();
                        descriptors[i] = in.readUnsignedShort();
                    }
                    case 15 -> {
                        in.readUnsignedByte();
                        in.readUnsignedShort();
                    }
                    default -> throw new IllegalArgumentException("알 수 없는 상수 풀 태그 " + tag);
                }
            }
            // 서술자 검사를 건너뛸 NameAndType: 그것을 쓰는 호출이 모두 컴파일러가 끼워 넣는 호출인 것
            boolean[] used = new boolean[count];
            boolean[] onlySynthetic = new boolean[count];
            java.util.Arrays.fill(onlySynthetic, true);
            for (int i = 1; i < count; i++) {
                int nt = refNameAndType[i];
                if (nt <= 0) continue;
                used[nt] = true;
                String owner = classNames[refOwner[i]] > 0 ? utf8[classNames[refOwner[i]]] : null;
                String call = owner + "." + utf8[nameOf[nt]];
                if (!SYNTHETIC_CALLS.contains(call)) onlySynthetic[nt] = false;
            }
            for (int i = 1; i < count; i++) {
                if (classNames[i] > 0 && utf8[classNames[i]] != null) addClass(out, utf8[classNames[i]]);
                boolean skip = used[i] && onlySynthetic[i];
                if (!skip && descriptors[i] > 0 && utf8[descriptors[i]] != null) addDescriptor(out, utf8[descriptors[i]]);
            }
        } catch (IOException e) {
            throw new IllegalArgumentException("클래스 파일을 읽지 못했다", e);
        }
        return out;
    }

    private static void addClass(Set<String> out, String name) {
        if (name.startsWith("[")) {
            addDescriptor(out, name);
        } else {
            out.add(name);
        }
    }

    /** 서술자 `(ILjava/lang/String;[J)Ljava/lang/Class;` 에서 `L…;` 를 모두 뽑는다. */
    private static void addDescriptor(Set<String> out, String d) {
        for (int i = 0; i < d.length(); i++) {
            if (d.charAt(i) == 'L') {
                int end = d.indexOf(';', i);
                if (end < 0) return;
                out.add(d.substring(i + 1, end));
                i = end;
            }
        }
    }
}
