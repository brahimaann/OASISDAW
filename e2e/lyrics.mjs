// Lyrics test: a long multi-line paste reaches the other person whole, two
// people can type at once, and chat keeps line breaks. Needs the app in DEV mode.
// Run: node e2e/lyrics.mjs [baseUrl]
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.argv[2] ?? "http://localhost:5173";
const room = `lyr${Date.now().toString(36)}`;
const fail = (msg) => { console.error("FAIL:", msg); process.exitCode = 1; };
const ok = (msg) => console.log("ok  ", msg);
const browser = await chromium.launch();

async function join(name) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error(`[${name}] pageerror`, e.message));
  await page.goto(`${base}/room/${room}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("play").waitFor();
  return page;
}

// A song-sized sheet: 70 lines, about 2,600 characters (more than the old chat cap).
const song = Array.from({ length: 70 }, (_, i) => (i % 17 === 16 ? "" : `Line ${i + 1}: you just gotta keep going, keep going`)).join("\n");
const paste = (page, selector, value) => page.evaluate(([sel, v]) => {
  const el = document.querySelector(sel);
  el.focus();
  const dt = new DataTransfer();
  dt.setData("text/plain", v);
  el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  // Chrome doesn't run the default paste for synthetic events; insertText is what a real paste does.
  document.execCommand("insertText", false, v);
}, [selector, value]);

const a = await join("Hima");
const b = await join("Artist");

await a.getByTestId("lyrics-button").click();
await paste(a, '[data-testid="lyrics-text"]', song);
await b.waitForTimeout(600);
const got = await b.evaluate(() => window.__oasisDoc.getText("lyrics").toString());
if (got === song) ok(`the whole sheet reached B (${song.split("\n").length} lines, ${song.length} chars)`); else fail(`lyrics mismatch: ${got.length} vs ${song.length}`);
await b.getByTestId("lyrics-button").click();
if ((await b.getByTestId("lyrics-text").inputValue()) === song) ok("B's lyrics box shows it, line breaks kept"); else fail("B box");

// Both type at once: A at the top, B at the end. Neither edit is lost.
await a.getByTestId("lyrics-text").focus();
await a.evaluate(() => { const el = document.querySelector('[data-testid="lyrics-text"]'); el.setSelectionRange(0, 0); });
await b.getByTestId("lyrics-text").focus();
await b.evaluate(() => { const el = document.querySelector('[data-testid="lyrics-text"]'); el.setSelectionRange(el.value.length, el.value.length); });
await Promise.all([a.keyboard.type("[Intro] ", { delay: 15 }), b.keyboard.type("\n[Outro]", { delay: 15 })]);
await a.waitForTimeout(800);
const [ta, tb] = await Promise.all([a, b].map((p) => p.evaluate(() => window.__oasisDoc.getText("lyrics").toString())));
if (ta === tb && ta.startsWith("[Intro] Line 1") && ta.endsWith("\n[Outro]")) ok("two people typing at once: both edits kept"); else fail(`concurrent: ${JSON.stringify(ta.slice(0, 30))} … ${JSON.stringify(ta.slice(-20))} same=${ta === tb}`);

// Chat keeps line breaks and long pastes.
await a.getByTestId("chat-button").click();
await paste(a, 'textarea[aria-label="Message"]', song);
await a.keyboard.press("Enter");
await b.waitForTimeout(500);
const msg = await b.evaluate(() => window.__oasisDoc.getArray("chat").toArray().at(-1)?.text ?? "");
if (msg === song) ok("chat: a multi-line paste arrives whole, with its line breaks"); else fail(`chat: ${msg.length} chars, ${msg.split("\n").length} lines`);
await a.getByLabel("Message").fill("");
await a.getByLabel("Message").type("one");
await a.keyboard.press("Shift+Enter");
await a.getByLabel("Message").type("two");
await a.keyboard.press("Enter");
await b.waitForTimeout(400);
if ((await b.evaluate(() => window.__oasisDoc.getArray("chat").toArray().at(-1)?.text)) === "one\ntwo") ok("chat: Shift+Enter is a new line, Enter sends"); else fail("shift-enter");

await a.screenshot({ path: process.env.SHOT ?? "e2e-lyrics.png" });
await browser.close();
console.log(process.exitCode ? "SOME CHECKS FAILED" : "ALL CHECKS PASSED");
