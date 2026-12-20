package kr.sandcorp.dungeon;

/**
 * 학생 코드 원문에 쓸 수 있는 글자(입구 검사). javac 는 식별자 안 무시 글자(U+00AD·U+200B·U+FEFF …)를 빼고 읽고 결합 부호·서로게이트 글자를
 * 식별자로 받는데 판정기의 낱말 나누기는 거기서 끊어, 같은 소스를 둘이 다르게 읽는 길이 있었다(#193·#196·#198·#200).
 * 셈을 키우지 않고 입구에서 글자를 허용 목록으로 제한한다: 인쇄 가능한 ASCII · 탭 · 줄바꿈(LF) · 한글(음절·자모).
 * 한글 구간은 배정된 글자로만 끊는다: 아무것도 안 그려지는 한글 채움 글자(U+115F·U+1160·U+3164)와 아직 배정되지 않은 자리는 빼서,
 * 안 보이는 이름({@code int ㅤ = 1;})이 입구를 지나지 못한다.
 * 글·주석 안이어도 원문 어디든 목록 밖 글자가 있으면 거절한다. 목록·거절 문장의 정본은 리소스 {@code student-code-rules.json}
 * (브라우저 입구가 읽는다)이고, 이 클래스의 값과 같은지 {@code SourceCharsTest} 가 본다.
 */
public final class SourceChars {
    private SourceChars() {}

    /** 허용 구간(양 끝 포함). */
    static final int[][] ALLOWED = {
        {0x0009, 0x000A}, {0x0020, 0x007E}, {0x1100, 0x115E}, {0x1161, 0x11FF}, {0x3131, 0x3163}, {0x3165, 0x318E}, {0xA960, 0xA97C}, {0xAC00, 0xD7A3}, {0xD7B0, 0xD7C6}, {0xD7CB, 0xD7FB},
    };

    public static final String UNICODE_ESCAPE_MESSAGE = "코드에 역슬래시와 u 를 붙여 쓴 곳이 있어요. 이 글자 모양은 쓸 수 없으니 지우고 다시 내 보세요.";
    public static final String NOT_ALLOWED_MESSAGE = "코드에 쓸 수 없는 글자가 있어요. 영어·숫자·키보드 기호·한글만 쓸 수 있으니 그 글자를 지우고 다시 내 보세요.";

    public static boolean allowed(char c) {
        for (int[] r : ALLOWED) if (c >= r[0] && c <= r[1]) return true;
        return false;
    }

    /** 허용 목록 밖인 첫 글자의 자리(UTF-16 칸). 모두 허용이면 -1. */
    public static int firstDisallowed(String source) {
        for (int i = 0; i < source.length(); i++) if (!allowed(source.charAt(i))) return i;
        return -1;
    }

    /** 원문에 역슬래시 + u 가 한 번이라도 있는가(javac 가 글 어디서든 먼저 글자로 푼다, JLS §3.3). */
    public static boolean hasUnicodeEscape(String source) {
        return source.indexOf("\\u") >= 0;
    }

    /** 입구가 거절해야 하는 글이면 그 까닭 문장, 아니면 null. 역슬래시 + u 를 먼저 본다. */
    public static String refusal(String source) {
        if (hasUnicodeEscape(source)) return UNICODE_ESCAPE_MESSAGE;
        if (firstDisallowed(source) >= 0) return NOT_ALLOWED_MESSAGE;
        return null;
    }

    /** 입구를 지나왔다면 javac 와 같게 읽을 수 있는 글인가(Simulation 이 코드를 읽는 별을 줄지 가른다). */
    public static boolean readable(String source) {
        return refusal(source) == null;
    }
}
