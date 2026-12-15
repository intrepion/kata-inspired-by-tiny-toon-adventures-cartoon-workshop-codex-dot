// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { blank, decode } from "../src/model";

const keyName = "pocket-picture-workshop.v1";
const q = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const click = (id: string) => q(id).click();
const change = (id: string, value: string, event = "change") => {
  const control = q<HTMLInputElement>(id);
  control.value = value;
  control.dispatchEvent(new Event(event, { bubbles: true }));
};
const key = (
  key: string,
  extra: KeyboardEventInit = {},
  target: EventTarget = document.body,
) =>
  target.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...extra,
    }),
  );
const saved = () => decode(localStorage.getItem(keyName))!;
let keyboard: EventListener | undefined;
const original = Object.getOwnPropertyDescriptor(
  HTMLDialogElement.prototype,
  "showModal",
);

async function mount(raw: string | null = null) {
  document.body.innerHTML = '<div id="app"></div>';
  localStorage.clear();
  if (raw !== null) localStorage.setItem(keyName, raw);
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  const add = document.addEventListener.bind(document);
  vi.spyOn(document, "addEventListener").mockImplementation(
    (name, callback, options) => {
      if (name === "keydown") keyboard = callback as EventListener;
      add(name, callback, options);
    },
  );
  vi.resetModules();
  await import("../src/main");
}

afterEach(() => {
  if (keyboard) document.removeEventListener("keydown", keyboard);
  keyboard = undefined;
  if (original)
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", original);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("recorded cast and movement, caption, playback and scene confirmation preserve the correct take", async () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) =>
    frames.push(f),
  );
  const cue = vi.fn();
  vi.stubGlobal(
    "AudioContext",
    class {
      currentTime = 1;
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createOscillator() {
        return {
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          start: cue,
          stop: vi.fn(),
          connect: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    },
  );
  await mount();
  expect(q("status").textContent).toContain("Ready");
  click("stage");
  click("film");
  key("ArrowRight");
  expect(q("counter").textContent).toMatch(/^001/);
  click("back");
  expect(q("counter").textContent).toMatch(/^000/);
  click("next");
  click("rewind");
  click("prepare");
  expect(q("stage")).toBe(document.activeElement);
  key("ArrowRight", { shiftKey: true });
  key("ArrowLeft");
  key("ArrowDown");
  key("ArrowUp");
  expect(q<HTMLInputElement>("x").value).toBe("248");
  change("action", "walk");
  q("stage").getBoundingClientRect = () => new DOMRect(0, 0, 800, 420);
  q("stage").dispatchEvent(
    new MouseEvent("click", { clientX: 500, clientY: 320, bubbles: true }),
  );
  expect(q<HTMLInputElement>("x").value).toBe("500");
  click("film");
  key("ArrowRight");
  key("ArrowLeft");
  key("ArrowDown");
  key("ArrowUp");
  change("vx", "-12");
  expect(q<HTMLInputElement>("vx").value).toBe("-6");
  click("film");
  expect(saved().lanes[0][0]).toMatchObject({
    frame: 0,
    actor: "pip",
    action: "walk",
    x: 500,
    y: 320,
    vx: -6,
  });
  click("slot1");
  document.querySelector<HTMLButtonElement>('[data-actor="moth"]')!.click();
  change("action", "jump");
  click("film");
  change("vy", "3");
  click("film");
  expect(saved().lanes[1][0]).toMatchObject({
    frame: 0,
    actor: "moth",
    action: "jump",
    vy: 3,
  });
  click("next");
  document.querySelector<HTMLButtonElement>('[data-actor="moon"]')!.click();
  change("action", "spin");
  click("film");
  click("film");
  change("action", "wave");
  click("prepare");
  expect(q<HTMLInputElement>("x").value).toBe(String(saved().lanes[1][1]!.x));
  click("cancel");

  q<HTMLSelectElement>("phrase").selectedIndex = 1;
  q<HTMLInputElement>("cueSound").checked = true;
  click("add-caption");
  expect(saved().captions).toHaveLength(1);
  expect(q("caption").textContent).toBe(saved().captions[0]!.text);
  expect(q("caption").hidden).toBe(false);
  q<HTMLInputElement>("audio").checked = true;
  q("audio").dispatchEvent(new Event("change"));
  expect(cue).toHaveBeenCalledTimes(1);
  click("from-here");
  expect(cue).toHaveBeenCalledTimes(2);
  click("play");
  const paused = frames.shift()!;
  paused(performance.now() + 125);
  expect(q("counter").textContent).toMatch(/^001/);
  key(" ", { code: "Space" });
  let time = performance.now();
  for (let i = 0; i < 45 && frames.length; i++) frames.shift()!((time += 250));
  expect(q("counter").textContent).toMatch(/^119/);
  expect(q("play").textContent).toMatch(/Play cartoon/);
  click("edit");
  change("length", "24");
  expect(saved().length).toBe(24);
  expect(q("counter").textContent).toMatch(/^023/);
  change("scrub", "0", "input");
  change("scrub", "0");
  document
    .querySelector<HTMLButtonElement>('.cue[data-lane="1"][data-frame="1"]')!
    .click();
  click("cut");
  expect(saved().lanes[1]).toHaveLength(1);
  expect(saved().lanes[0]).toHaveLength(1);
  change("scene", "rooftop");
  expect(q("keep")).toBe(document.activeElement);
  key("Tab");
  expect(q("confirm")).toBe(document.activeElement);
  key("Tab");
  expect(q("keep")).toBe(document.activeElement);
  key("Escape");
  expect(q("scene")).toBe(document.activeElement);
  expect(saved().lanes[1]).toHaveLength(1);
  click("new");
  click("keep");
  expect(q("new")).toBe(document.activeElement);
  change("scene", "rooftop");
  click("confirm");
  expect(saved()).toEqual(blank("rooftop"));
  change("scene", "theater");
  click("confirm");
  expect(saved()).toEqual(blank("theater"));
  expect(q("stage")).toBe(document.activeElement);
  key("s", { ctrlKey: true });
  expect(q("status").textContent).toMatch(/Saved/);
});

test("a stored take is validated and survives browser storage refusing later writes", async () => {
  const seeded = blank("rooftop");
  await mount(JSON.stringify(seeded));
  expect(q("status").textContent).toMatch(/Saved cartoon restored/);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("writes blocked");
  });
  click("save");
  expect(q("status").textContent).toMatch(/storage unavailable/);
  change("length", "24");
  expect(q("counter").textContent).toContain("/ 23");
  expect(saved()).toEqual(seeded);
});

test("an unreadable take stays intact while editing controls handle empty and modal states", async () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) =>
    frames.push(f),
  );
  await mount("{bad take");
  expect(q("status").textContent).toMatch(/Unreadable save/);
  click("film");
  expect(localStorage.getItem(keyName)).toBe("{bad take");
  key("ArrowUp");
  key("ArrowUp");
  key("ArrowDown");
  expect(q("counter").textContent).toMatch(/^001/);
  key("ArrowRight", {}, q("length"));
  expect(q("counter").textContent).toMatch(/^001/);
  click("slot0");
  document.querySelector<HTMLButtonElement>('[data-actor="pip"]')!.click();
  expect(q<HTMLInputElement>("x").value).toBe("240");
  // A number field normally sanitizes invalid text; override only the read
  // to model an invalid value from a browser or input integration.
  const x = q<HTMLInputElement>("x");
  vi.spyOn(x, "value", "get").mockReturnValueOnce("not-a-number");
  x.dispatchEvent(new Event("change", { bubbles: true }));
  expect(x.value).toBe("0");
  click("cancel");
  click("rewind");
  q<HTMLInputElement>("cueSound").checked = true;
  click("add-caption");
  click("new");
  const waiting = frames.length;
  key(" ", { code: "Space" });
  expect(frames).toHaveLength(waiting);
  expect(q("keep")).toBe(document.activeElement);
  key("Escape");
  click("next");
  click("play");
  expect(q("counter").textContent).toMatch(/^000/);
  key("Escape");
  expect(q("stage")).toBe(document.activeElement);
});

test("blocked startup storage still allows authoring and preserves the warning", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
    throw Error("read denied");
  });
  await mount();
  expect(q("status").textContent).toMatch(/Storage unavailable/);
  click("prepare");
  expect(q("stage")).toBe(document.activeElement);
});
