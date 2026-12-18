// The small recording box while the screen is shared: Me or Screen, the time and level, Stop, her face
// in the video or not, the computer's sound, and the way back to the Vidlark window. It is kept out of
// the video. The C++ side does the work; this only sends clicks and shows the take's state.
const bridge = window.chrome && window.chrome.webview;
const $ = (id) => document.getElementById(id);
const send = (message) => bridge && bridge.postMessage(message);
let take = {};
let micOk = true;
let problem = false; // a problem with this take was reported while this box was open
let failed = ""; // why the screen could not be shared

// The one line under the buttons. A problem with the take stays said for the rest of the take, whatever
// else there is to say: the computer's sound is added to it, never put in its place. The panel has the
// problem's own words.
function note() {
  const noSound = !!take.hasScreen && take.hearsComputer === false && !!take.sound;
  const wrong = !micOk
    ? "The microphone stopped. Click Vidlark."
    : problem || take.problems
      ? "A problem with this take. Click Vidlark."
      : "";
  if (wrong) return wrong + (noSound ? " No PC sound." : "");
  if (take.sharing) return "Starting the screen…";
  return noSound ? "This PC has no sound to record." : failed;
}

const segments = Array.from({ length: 12 }, (_, i) => {
  const segment = document.createElement("i");
  if (i >= 8) segment.className = i >= 10 ? "red" : "amber";
  $("meter").append(segment);
  return segment;
});

function timecode(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function show() {
  const ready = !!take.hasScreen;
  const screen = take.showing === "screen";
  $("me").setAttribute("aria-pressed", String(!screen));
  $("screen").setAttribute("aria-pressed", String(screen));
  $("bubble").setAttribute("aria-pressed", String(take.bubble !== false));
  $("sound").setAttribute("aria-pressed", String(!!take.sound));
  for (const id of ["me", "screen", "sound"]) $(id).disabled = !ready;
  $("stop").disabled = !take.recording;
  // Written only when it changes, so a screen reader is not told the same line again.
  const said = note();
  if ($("note").textContent !== said) $("note").textContent = said;
}

$("me").addEventListener("click", () => send({ type: "show", what: "camera" }));
$("screen").addEventListener("click", () => send({ type: "show", what: "screen" }));
$("bubble").addEventListener("click", () => send({ type: "bubble", on: take.bubble === false }));
$("sound").addEventListener("click", () => send({ type: "sound", on: !take.sound }));
$("back").addEventListener("click", () => send({ type: "back" }));
$("stop").addEventListener("click", () => send({ type: "stop" }));

const handlers = {
  take(m) {
    take = m;
    show();
  },
  tick(m) {
    if (typeof m.seconds === "number") $("time").textContent = timecode(m.seconds);
    const level = typeof m.level === "number" ? m.level : -160;
    const lit = Math.round(Math.max(0, Math.min(1, (level + 60) / 60)) * segments.length);
    segments.forEach((segment, i) => segment.classList.toggle("on", i < lit));
    if (typeof m.micOk === "boolean" && m.micOk !== micOk) {
      micOk = m.micOk;
      show();
    }
  },
  "share-failed"(m) {
    failed = m.message;
    show();
  },
  // Something went wrong during the take, which is still recording. The panel has the whole message.
  "take-problem"() {
    problem = true;
    show();
  },
};

if (bridge) {
  bridge.addEventListener("message", (event) => {
    const message = event.data;
    if (message && handlers[message.type]) handlers[message.type](message);
  });
  send({ type: "take" });
}
show();
