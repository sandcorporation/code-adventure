#!/usr/bin/env python3
"""변형마다 모범 답안이 쓴 턴 수를 재서 variants[].turnLimit 을 `쓴 턴 + 여유` 로 맞춘다.
사용: scripts/variants/tune.py [--slack 3] 121 124-130   (변형에 turnLimit 칸이 이미 있는 판만 고친다. 처음엔 임시로 999 를 적어 둔다)"""
import json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))
from variants import load, path, ROOT

def main():
    args = sys.argv[1:]
    slack = 3
    if args and args[0] == "--slack":
        slack = int(args[1]); args = args[2:]
    out = subprocess.run([os.path.join(ROOT, "scripts/variants/check.sh"), "--worlds"] + args, capture_output=True, text=True).stdout
    cur = None
    turns = {}
    for line in out.splitlines():
        m = re.match(r"level-(\d+) ", line)
        if m:
            cur = int(m.group(1)); continue
        m = re.match(r"\s+판 \[(.+)\] .*?모범 \d+별 \w+ 턴(\d+)", line)
        if m and cur:
            turns.setdefault(cur, {})[m.group(1)] = int(m.group(2))
    for n, per in turns.items():
        d = load(n)
        for v in d.get("variants", []):
            if "turnLimit" in v and v["name"] in per:
                v["turnLimit"] = per[v["name"]] + slack
        with open(path(n), "w", encoding="utf-8") as f:
            f.write(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    print("조정:", {n: sorted(p.values()) for n, p in turns.items()})

main()
