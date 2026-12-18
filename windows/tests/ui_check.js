// Checks the panel's and the recording box's scripts on any computer with Node, with no window and no
// camera or mic: the real app.js and box.js run against a small stand-in for the page, the messages the
// C++ side sends are played to them, and what they show and send back is checked.
//
// usage: node ui_check.js <path to windows/app/ui>
const fs = require("fs"), vm = require("vm"), path = require("path");
const ui = process.argv[2];
if (!ui) { console.error("usage: node ui_check.js <path to windows/app/ui>"); process.exit(2); }
let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"}  ${what}`); if (!ok) failed++; };

function page(htmlFile) {
  const html = fs.readFileSync(path.join(ui, htmlFile), "utf8");
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const made = new Map();
  function el(id) {
    const classes = new Set();
    const e = { id, hidden: false, disabled: false, value: "", textContent: "", className: "", checked: false, children: [], listeners: {}, attrs: {}, _html: "",
      classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) },
      append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; },
      addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
      setAttribute(k, v) { this.attrs[k] = v; },
      // Adds in front and keeps what is there, with its listeners, as a browser does.
      insertAdjacentHTML(where, html) { if (where !== "afterbegin") throw new Error(where); this._html = html + this._html; },
      click() { (this.listeners.click || []).forEach((f) => f({})); } };
    Object.defineProperty(e, "innerHTML", { get() { return this._html; }, set(v) { this._html = v; for (const k of [...made.keys()]) if (!ids.has(k)) made.delete(k); } });
    return e;
  }
  const document = {
    visibilityState: "visible",
    getElementById(id) {
      // An element exists when the page has it, or when something wrote it into another element.
      const written = [...made.values()].some((e) => e._html.includes(`id="${id}"`));
      if (!ids.has(id) && !written) return null;
      if (!made.has(id)) made.set(id, el(id));
      return made.get(id);
    },
    createElement: () => el(null), createTextNode: (t) => ({ textContent: t }),
    querySelectorAll: () => [], addEventListener() {},
  };
  const sent = [];
  let onMessage = null;
  const windowListeners = {};
  const window = { chrome: { webview: { postMessage: (m) => sent.push(m), addEventListener: (t, f) => { onMessage = f; } } },
    addEventListener: (t, f) => { windowListeners[t] = f; } };
  const sandbox = { window, document, localStorage: { getItem: () => null, setItem() {} }, setInterval: () => 0, clearInterval() {},
    AudioContext: function () { throw new Error("no sound in the test"); }, console };
  return { sandbox, sent, $: (id) => document.getElementById(id), say: (m) => onMessage({ data: m }), focus: () => windowListeners.focus(),
    load(js) { vm.runInNewContext(fs.readFileSync(path.join(ui, js), "utf8"), sandbox, { filename: js }); } };
}

console.log("The panel (app.js)");
const p = page("index.html");
p.load("app.js");
const status = () => p.$("status").innerHTML;
p.say({ type: "devices", cameras: [{ id: "c1", name: "Cam" }], microphones: [{ id: "m1", name: "Mic" }, { id: "m2", name: "Other mic" }], screens: [{ id: 1, name: "Screen 1", primary: true }] });
p.say({ type: "opened", camera: "Cam", microphone: "Mic", size: "1280 x 720", problems: [] });
check(p.$("record").disabled === false, "Record can be pressed once a camera and a mic are open");
p.say({ type: "tick", level: -20, cameraOk: true, micOk: true });
check(p.$("record").disabled === false && status() === "", "a tick with a working mic changes nothing");
p.say({ type: "tick", level: -160, cameraOk: true, micOk: false });
check(p.$("record").disabled === true, "the mic stopping while idle turns Record off");
check(p.$("mic-lamp").className === "lamp fail", "and turns the mic's lamp red");
check(status().includes("The microphone stopped"), "and says so");
p.sent.length = 0;
p.focus();
check(p.sent.some((m) => m.type === "open"), "coming back to the window tries the mic again");
p.say({ type: "opened", camera: "Cam", microphone: "Mic", size: "1280 x 720", problems: [] });
check(p.$("record").disabled === false && p.$("mic-lamp").className === "lamp ok" && status() === "", "a mic that opens again turns Record back on and clears the note");

p.say({ type: "tick", level: -160, cameraOk: true, micOk: false });
p.sent.length = 0;
p.say({ type: "devices", cameras: [{ id: "c1", name: "Cam" }], microphones: [{ id: "m2", name: "Other mic" }], screens: [{ id: 1, name: "Screen 1", primary: true }] });
check(p.sent.some((m) => m.type === "open"), "an unplugged mic gone from the list has Vidlark open one that is there");
p.say({ type: "opened", camera: "Cam", microphone: "Other mic", size: "1280 x 720", problems: [] });
check(status().includes("The microphone stopped, so Vidlark is using Other mic now."), "and the panel says which mic it is using now");
check(p.$("record").disabled === false, "and Record is on again");
p.say({ type: "opened", camera: "Cam", microphone: "Mic", size: "1280 x 720", problems: [] });
check(status() === "", "a mic she picks herself is not announced as a swap");

p.say({ type: "recording" });
p.say({ type: "take-problem", message: "Other mic could not be opened, so this take has no file for it." });
check(status().includes("Other mic could not be opened") && status().includes('class="bad"'), "a mic left out of the take is said, in red");
check(p.$("record").classList.contains("stop") && p.$("record").disabled === false, "and the take goes on: the button is still Stop");
p.say({ type: "tick", seconds: 12, level: -160, cameraOk: true, micOk: false });
check(p.$("mic-lamp").className === "lamp fail" && status().includes("Other mic"), "the mic stopping during a take turns its lamp red and leaves the take's note to the C++ side");
p.say({ type: "take-problem", message: "The microphone stopped <b>" });
check(status().includes("The microphone stopped &lt;b&gt;"), "a take's problem is shown as text, not as HTML");
check(status().includes("Other mic could not be opened"), "an earlier problem of the same take stays on screen with it");
check(p.$("record").classList.contains("stop") && p.$("record").disabled === false, "Stop still works with the mic gone");

p.say({ type: "stopped" });
check(status() === "Lining up and finishing the files…" && p.$("record").disabled === true, "after Stop it says the files are being finished");
p.say({ type: "closing" });
check(status().startsWith("Vidlark closes by itself when this take is finished. "), "closing the window during finishing says Vidlark will close by itself");
p.say({ type: "finishing", line: "STEP 2/5 Lining up" });
check(status() === "Vidlark closes by itself when this take is finished. Finishing: STEP 2/5 Lining up", "and keeps saying so on each step");
p.say({ type: "finished", ok: true, message: "The take is ready.", folder: "C:\\Recordings\\take" });
check(!!p.$("show-take") && p.$("record").disabled === true, "when finished the take can be shown, and Record stays off while the mic is gone");
check(status().includes("The take is ready.") && status().includes("Other mic could not be opened") && status().includes("The microphone stopped &lt;b&gt;"), "what went wrong during the take is said again when it is finished");
p.sent.length = 0;
p.$("show-take").click();
check(p.sent.length === 1 && p.sent[0].type === "show-take" && p.sent[0].folder === "C:\\Recordings\\take", "Show the take asks for that take's folder");
p.say({ type: "opened", camera: "Cam", microphone: "Mic", size: "1280 x 720", problems: [] });
check(!!p.$("show-take") && p.$("record").disabled === false, "the mic opening again keeps the finished take's note and turns Record on");
p.say({ type: "opened", camera: "Cam", microphone: "", size: "", problems: ["The microphone could not open."] });
check(status().includes("The microphone could not open.") && p.$("record").disabled === true, "a mic that will not open is said, and Record is off");
check(!!p.$("show-take") && status().includes("The take is ready."), "and the finished take's note and button are still there under it");
p.say({ type: "opened", camera: "Cam", microphone: "Mic", size: "1280 x 720", problems: [] });
p.say({ type: "recording" });
p.say({ type: "stopped" });
p.say({ type: "finished", ok: true, message: "Every file is ready.", folder: "C:\\Recordings\\take 2" });
check(!status().includes("Other mic could not be opened") && !status().includes('class="bad"'), "the next take starts with no problems carried over");

console.log("The panel, when a mic is lost and found (app.js)");
{
  const q = page("index.html");
  q.load("app.js");
  const said = () => q.$("status").innerHTML;
  const cams = [{ id: "c1", name: "Cam" }], screens = [{ id: 1, name: "Screen 1", primary: true }];
  const usb = { id: "usb-1", name: "USB mic" }, twin = { id: "usb-2", name: "USB mic" };
  q.say({ type: "devices", cameras: cams, microphones: [usb], screens });
  check(!q.sent.some((m) => m.type === "open"), "before the app has said what it opened, the panel opens nothing by itself");
  q.say({ type: "opened", camera: "Cam", microphone: "USB mic", microphoneId: "usb-1", size: "", problems: [] });

  // A take is finished, then the mic stops: the take's result and its button stay.
  q.say({ type: "recording" });
  q.say({ type: "stopped" });
  q.say({ type: "finished", ok: true, message: "Every file is ready.", folder: "C:\\Recordings\\a" });
  q.say({ type: "tick", level: -160, cameraOk: true, micOk: false });
  check(said().includes("The microphone stopped") && said().includes("Every file is ready.") && !!q.$("show-take"),
    "a mic that stops after a take leaves the take's result and its button on screen");
  q.sent.length = 0;
  q.$("show-take").click();
  check(q.sent.length === 1 && q.sent[0].folder === "C:\\Recordings\\a", "and the button still shows that take");

  // She comes back to the window before the list has caught up: the try finds no mic.
  q.sent.length = 0;
  q.focus();
  check(q.sent.some((m) => m.type === "open"), "coming back to the window tries the mic again");
  q.say({ type: "opened", camera: "Cam", microphone: "", microphoneId: "", size: "", problems: [] });
  check(q.$("record").disabled === true && said().includes("The microphone stopped") && !!q.$("show-take"),
    "a try that finds no mic still says the mic stopped, with Record off");
  q.say({ type: "devices", cameras: cams, microphones: [], screens });
  q.sent.length = 0;
  q.say({ type: "devices", cameras: cams, microphones: [usb], screens });
  check(q.sent.some((m) => m.type === "open"), "and when the mic is plugged back in, it is tried again");
  q.say({ type: "opened", camera: "Cam", microphone: "USB mic", microphoneId: "usb-1", size: "", problems: [] });
  check(q.$("record").disabled === false && !said().includes("The microphone stopped") && !said().includes("is using"),
    "the same mic coming back turns Record on, with no talk of a swap");
  check(said().includes("Every file is ready.") && !!q.$("show-take"), "and the last take's result is still there");

  // The mic drops out and is back before any list showed it gone: the list never changes.
  q.say({ type: "tick", level: -160, cameraOk: true, micOk: false });
  q.focus();
  q.say({ type: "opened", camera: "Cam", microphone: "", microphoneId: "", size: "", problems: [] });
  q.sent.length = 0;
  q.say({ type: "devices", cameras: cams, microphones: [usb], screens });
  check(q.sent.filter((m) => m.type === "open").length === 1, "after a try that found no mic, an unchanged device list brings one more try");
  q.say({ type: "opened", camera: "Cam", microphone: "", microphoneId: "", size: "", problems: [] });
  q.sent.length = 0;
  q.say({ type: "devices", cameras: cams, microphones: [usb], screens });
  q.say({ type: "devices", cameras: cams, microphones: [usb], screens });
  check(!q.sent.some((m) => m.type === "open"), "but only one: a mic that keeps failing is not tried on every list");
  q.focus();
  q.say({ type: "opened", camera: "Cam", microphone: "USB mic", microphoneId: "usb-1", size: "", problems: [] });
  check(q.$("record").disabled === false && !said().includes("The microphone stopped"), "and coming back to the window still gets the mic back");

  // Two mics with one name: the one that takes over is a different mic, and that is said.
  q.say({ type: "tick", level: -160, cameraOk: true, micOk: false });
  q.say({ type: "devices", cameras: cams, microphones: [twin], screens });
  q.say({ type: "opened", camera: "Cam", microphone: "USB mic", microphoneId: "usb-2", size: "", problems: [] });
  check(said().includes("so Vidlark is using USB mic now"), "another mic with the same name taking over is said as a swap");

  // A mic she picks herself is her choice, not a swap.
  q.say({ type: "tick", level: -160, cameraOk: true, micOk: false });
  (q.$("mic").listeners.change || []).forEach((f) => f({}));
  q.say({ type: "opened", camera: "Cam", microphone: "Other", microphoneId: "m9", size: "", problems: [] });
  check(!said().includes("is using"), "a mic picked by hand after a loss is not called a swap");

  // Closed during a take that then cannot be finished: the window stays, and says why.
  q.say({ type: "recording" });
  q.say({ type: "stopped" });
  q.say({ type: "closing" });
  q.say({ type: "finished", ok: false, message: "vidlark-finish.exe could not start", folder: "C:\\Recordings\\b" });
  check(said().includes("vidlark-finish.exe could not start") && said().includes("Vidlark did not close") && !!q.$("show-take"),
    "a take that could not be finished after Close keeps the window, the reason and the way to the files");
  q.say({ type: "recording" });
  q.say({ type: "stopped" });
  check(!said().includes("closes by itself"), "and the next take is not told that Vidlark is closing");
}

console.log("The recording box (box.js)");
{
  const c = page("box.html");
  c.load("box.js");
  c.say({ type: "take", recording: true, hasScreen: true, showing: "screen", problems: 1 });
  check(c.$("note").textContent === "A problem with this take. Click Vidlark.", "a box that opens after a problem still says the take has one");
  const d = page("box.html");
  d.load("box.js");
  d.say({ type: "take", recording: true, hasScreen: true, showing: "screen", problems: 0 });
  check(d.$("note").textContent === "", "and a take with no problems has an empty note");

  // The note about the computer's sound is added to a problem, never put in its place.
  const on = { type: "take", recording: true, hasScreen: true, showing: "screen", sound: true, hearsComputer: false };
  const off = { ...on, sound: false };
  c.say({ ...on, problems: 1 });
  check(c.$("note").textContent === "A problem with this take. Click Vidlark. No PC sound.", "a PC with no sound to record does not hide a problem from before the box opened");
  c.say({ ...off, problems: 1 });
  check(c.$("note").textContent === "A problem with this take. Click Vidlark.", "and with Sound off again the problem is still said");
  d.say({ ...on, problems: 0 });
  check(d.$("note").textContent === "This PC has no sound to record.", "with no problem, a PC with no sound to record is said by itself");
  d.say({ ...off, problems: 0 });
  check(d.$("note").textContent === "", "and that note goes when Sound is turned off");
  d.say({ type: "take-problem", message: "long text" });
  d.say({ ...on, problems: 1 });
  check(d.$("note").textContent === "A problem with this take. Click Vidlark. No PC sound.", "a problem during the take is not hidden by the sound note either");
  d.say({ type: "take", recording: true, sharing: true, problems: 1 });
  check(d.$("note").textContent === "A problem with this take. Click Vidlark.", "nor by the screen starting");
  const e = page("box.html");
  e.load("box.js");
  e.say({ type: "take", recording: true, sharing: true });
  check(e.$("note").textContent === "Starting the screen…", "a take with no problem says the screen is starting");
  e.say({ type: "take", recording: true, hasScreen: true, showing: "screen" });
  check(e.$("note").textContent === "", "and that note goes when the screen is on");
  e.say({ type: "share-failed", message: "That window closed." });
  check(e.$("note").textContent === "That window closed.", "a screen that could not be shared is said in the box");
}
const b = page("box.html");
b.load("box.js");
b.say({ type: "take", recording: true, hasScreen: true, showing: "screen" });
b.say({ type: "tick", seconds: 5, level: -30, micOk: true });
check(b.$("note").textContent === "", "a working mic leaves the box's note empty");
b.say({ type: "take-problem", message: "long text" });
check(b.$("note").textContent === "A problem with this take. Click Vidlark.", "a take's problem sends her to the Vidlark window");
b.say({ type: "tick", seconds: 6, level: -160, micOk: false });
check(b.$("note").textContent === "The microphone stopped. Click Vidlark.", "the mic stopping is said in the box");
b.say({ type: "take", recording: true, hasScreen: true, showing: "screen", sound: true, hearsComputer: false });
b.say({ type: "tick", seconds: 7, level: -160, micOk: false });
check(b.$("note").textContent === "The microphone stopped. Click Vidlark. No PC sound.", "the mic stopping stays said when the PC has no sound to record");
b.say({ type: "share-failed", message: "That window closed." });
check(b.$("note").textContent.startsWith("The microphone stopped."), "and when something else goes wrong after it");
check(b.$("stop").disabled === false, "Stop still works in the box");

console.log(`${failed} failed`);
process.exit(failed ? 1 : 0);
