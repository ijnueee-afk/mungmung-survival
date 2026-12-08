const $ = (id) => document.getElementById(id);
const sprites = new Image();
sprites.src = new URL("./sprites.png", import.meta.url).href;
const ctx = $("field").getContext("2d");
const portrait = matchMedia("(max-width: 600px) and (orientation: portrait), (pointer: coarse) and (orientation: portrait)");
const arrows = new Map([
  ["ArrowUp", "Up"], ["ArrowDown", "Down"], ["ArrowLeft", "Left"], ["ArrowRight", "Right"],
]);
const keyboard = new Set();
const pointers = new Map();
const cells = { dog: 0, meat: 1, bone: 2, bomb: 3 };
let startRound, advanceRound, frame = 0, previousTime = 0, game;
let state = "home";
let mobile = false;

function sprite(kind, x, y, scale) {
  const size = 80 * scale;
  ctx.drawImage(sprites, cells[kind] * 80, 0, 80, 80,
    x - size / 2, y - 38 * scale, size, size);
}

function draw() {
  const [leftEdge, top, rightEdge, bottom] = game.arena;
  ctx.fillStyle = "#dbe9cb";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = "#f0fae4";
  ctx.fillRect(leftEdge, top, rightEdge - leftEdge, bottom - top);
  ctx.fillStyle = "#a9c797";
  ctx.fillRect(leftEdge - 3, top, 3, bottom - top);
  ctx.fillRect(rightEdge, top, 3, bottom - top);
  ctx.save();
  ctx.beginPath();
  ctx.rect(leftEdge, top, rightEdge - leftEdge, bottom - top);
  ctx.clip();
  ctx.fillStyle = "#e0f0d1";
  for (const [baseX, baseY] of [[100,146],[856,158],[377,201],[609,271],[191,325],
    [780,424],[102,484],[487,527],[287,622],[874,627]]) {
    const x = leftEdge + baseX / 960 * (rightEdge - leftEdge);
    const y = top + (baseY - 84) / 606 * (bottom - top);
    for (const [dx, dy, rx, ry] of [[0,8,13,9],[-16,-5,5,6],[-6,-15,5,6],
      [6,-15,5,6],[16,-5,5,6]]) {
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  sprite("meat", ...game.meat, 1);
  for (const [kind, x, y] of game.obstacles) sprite(kind, x, y, kind === "bone" ? .72 : .95);
  sprite("dog", ...game.player, .40 / .52);
  ctx.restore();
  const left = Math.ceil(game.duration - game.elapsed);
  $("level").textContent = `레벨 ${game.index + 1} / ${game.count}`;
  $("score").textContent = `고기 ${game.score} / ${game.target}`;
  $("time").textContent = `남은 시간 ${String(left).padStart(2,"0")}초`;
  $("time").classList.toggle("low", left <= 5);
  $("progress").value = game.duration - game.elapsed;
}

function play() {
  state = "play";
  $("home").hidden = true;
  $("hud").hidden = false;
  $("pause").disabled = false;
  $("overlay").hidden = true;
  $("touch").hidden = false;
  previousTime = performance.now();
  frame = requestAnimationFrame(tick);
}

function begin(index) {
  clearInput();
  if (state === "home") mobile = portrait.matches;
  game = JSON.parse(startRound(index, mobile));
  [ctx.canvas.width, ctx.canvas.height] = game.size;
  $("game").classList.toggle("portrait-play", mobile);
  draw();
  play();
}

function clearInput() {
  keyboard.clear();
  pointers.clear();
}

function home() {
  cancelAnimationFrame(frame);
  clearInput();
  state = "home";
  $("game").classList.remove("portrait-play");
  $("home").hidden = false;
  $("hud").hidden = true;
  $("overlay").hidden = true;
  $("touch").hidden = true;
  $("start").focus();
}

function panel(title, message, actions) {
  $("result").textContent = title;
  $("message").textContent = message;
  $("pause").disabled = true;
  $("touch").hidden = true;
  $("actions").replaceChildren(...actions.map(([label, run]) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", run);
    return button;
  }));
  $("overlay").hidden = false;
  $("actions").firstElementChild.focus();
}

function finish() {
  state = "result";
  clearInput();
  const retry = ["레벨 재시작", () => begin(game.index)];
  const messages = {
    "GAME OVER": "장애물에 부딪혔어요.",
    "TIME OVER": "제한시간 30초가 지났어요.",
    "LEVEL CLEAR": `레벨 ${game.index + 1}의 고기 ${game.score}개를 모두 모았어요!`,
    "GAME CLEAR": `${game.count}개 레벨을 모두 클리어했어요!`,
  };
  const actions = game.result === "GAME CLEAR" ? [["처음으로", home]] : [retry];
  if (game.result === "LEVEL CLEAR") actions.push(["Next Level", () => begin(game.index + 1)]);
  panel(game.result, messages[game.result], actions);
}

function tick(now) {
  const elapsed = Math.min((now - previousTime) / 1000, 30);
  previousTime = now;
  const held = new Set([...keyboard, ...pointers.values()]);
  game = JSON.parse(advanceRound(elapsed, [...held].join(",")));
  draw();
  if (game.result) finish();
  else frame = requestAnimationFrame(tick);
}

function togglePause() {
  if (state === "play") {
    state = "pause";
    clearInput();
    cancelAnimationFrame(frame);
    panel("일시정지", "Spacebar를 누르면 이어서 플레이합니다.",
      [["계속하기", play], ["처음으로", home]]);
  } else if (state === "pause") {
    play();
  }
}

window.addEventListener("keydown", (event) => {
  if (state === "home") return;
  if (arrows.has(event.key)) {
    event.preventDefault();
    if (state === "play") keyboard.add(arrows.get(event.key));
  } else if (event.code === "Space" && (state === "play" || state === "pause")) {
    event.preventDefault();
    if (!event.repeat) togglePause();
  } else if (event.key === "Escape") {
    event.preventDefault();
    home();
  }
});
window.addEventListener("keyup", (event) => keyboard.delete(arrows.get(event.key)));
window.addEventListener("blur", () => { if (state === "play") togglePause(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "play") togglePause();
});
$("pause").addEventListener("click", togglePause);
$("start").addEventListener("click", () => begin(0));
for (const button of $("touch").querySelectorAll("button")) {
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    if (state === "play") pointers.set(event.pointerId, button.dataset.key);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }
}

async function loadGame() {
  const cdn = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
  const [{ loadPyodide }, response] = await Promise.all([
    import(cdn + "pyodide.mjs"), fetch("./game.py"), sprites.decode(),
  ]);
  if (!response.ok) throw new Error(`Python source: HTTP ${response.status}`);
  const python = await loadPyodide({ indexURL: cdn });
  python.runPython(await response.text());
  startRound = python.globals.get("start_round");
  advanceRound = python.globals.get("advance_round");
  $("start").disabled = false;
  $("status").hidden = true;
  $("mobile-status").hidden = true;
}

loadGame().catch((error) => {
  console.error(error);
  const message = "게임을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침해 주세요.";
  $("status").textContent = message;
  $("mobile-status").textContent = message;
});
