import "./player.css";
import levelJson from "../../levels/level-001.json";
import traceJson from "../fixtures/level-001.trace.json";
import worldLevel from "../fixtures/world.level.json";
import worldFailLevel from "../fixtures/world-fail.level.json";
import worldTrace from "../fixtures/world.trace.json";
import worldFailTrace from "../fixtures/world-fail.trace.json";
import { loadAssets } from "./assets";
import { Player, type PlayerState } from "./player";
import { Stage } from "./stage";
import { applyTheme, currentTheme, defaultTheme, themeKeys, themeName } from "./theme";
import { startPose, type LevelData, type Trace } from "./trace";

declare const __BRAND_NAME__: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

applyTheme(defaultTheme);
$("brand").textContent = __BRAND_NAME__;

// ?fixture=world(순찰·문·함정) · world-fail(몬스터에 닿음). 없으면 level-001.
const pick = new URLSearchParams(location.search).get("fixture");
const level = (pick === "world" ? worldLevel : pick === "world-fail" ? worldFailLevel : levelJson) as LevelData;
const trace = (pick === "world" ? worldTrace : pick === "world-fail" ? worldFailTrace : traceJson) as Trace;
await loadAssets();
const player = new Player(trace, startPose(level));
const stage = new Stage($("view"), level, player);

const sel = $<HTMLSelectElement>("themeSel");
themeKeys.forEach((k) => sel.add(new Option(themeName(k), k)));
sel.value = currentTheme();
sel.onchange = () => applyTheme(sel.value);

const seek = $<HTMLInputElement>("seek");
seek.max = String(player.total);
$("play").onclick = () => (player.state().playing ? player.pause() : player.play());
$("next").onclick = () => player.stepOnce();
$("back").onclick = () => player.stepBack();
$<HTMLSelectElement>("speed").onchange = (e) => player.setSpeed(Number((e.target as HTMLSelectElement).value));
seek.oninput = () => player.goTo(Number(seek.value));

const STAR_TEXT = { earned: "★", missed: "☆", pending: "·" } as const;

function show(s: PlayerState): void {
  $("play").textContent = s.playing ? "❚❚" : "▶";
  $("turn").textContent = `${s.turn} / ${s.total}`;
  seek.value = String(s.turn);
  const app = $("app");
  app.dataset.turn = String(s.turn);
  app.dataset.total = String(s.total);
  app.dataset.finished = String(s.finished);
  app.dataset.playing = String(s.playing);
  const stars = Object.values(trace.stars).map((v) => STAR_TEXT[v]).join(" ");
  $("result").innerHTML = s.finished
    ? `<span class="${s.endReason === "escaped" ? "ok" : ""}">${s.endReason}</span> <span class="star">${stars}</span>`
    : "";
}
player.subscribe(show);
show(player.state());

// 시험·되감기·한 턴 실행이 쓰는 문
(window as unknown as { dungeon: unknown }).dungeon = { player, stage };

let last = performance.now();
function frame(now: number): void {
  player.tick((now - last) / 1000);
  last = now;
  stage.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
player.play();
