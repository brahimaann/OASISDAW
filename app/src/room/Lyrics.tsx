/**
 * The lyrics pad: one shared text for the song, so the artist reads the
 * same words the engineer sees while recording. Anyone can type at once;
 * edits merge like the rest of the project.
 */
import { useEffect, useRef, useState } from "react";
import type * as Y from "yjs";
import { applyTextEdit, getLyrics } from "@/doc/schema";
import { useUi } from "@/ui/store";

const countLines = (s: string) => (s ? s.split("\n").length : 0);

export function LyricsButton() {
  const { lyricsOpen, set } = useUi();
  return (
    <button
      aria-pressed={lyricsOpen}
      className="flex h-8 items-center rounded-full border border-border px-3 text-xs hover:bg-accent aria-pressed:bg-accent"
      data-testid="lyrics-button"
      onClick={() => set({ lyricsOpen: !lyricsOpen })}
    >
      Lyrics
    </button>
  );
}

/** Sits on the left of the playlist, so chat (right) and lyrics can be open together. */
export function LyricsPanel({ doc }: { doc: Y.Doc }) {
  const text = getLyrics(doc);
  const { lyricsOpen, set } = useUi();
  const [lines, setLines] = useState(() => countLines(text.toString()));
  const [big, setBig] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  // Someone else's edit: write it straight into the box (not through React,
  // which would jump the cursor to the end) and shift your cursor by what
  // was added or removed before it.
  useEffect(() => {
    const onChange = (e: Y.YTextEvent) => {
      const next = text.toString();
      setLines(countLines(next));
      const el = ref.current;
      if (!el || e.transaction.local || el.value === next) return;
      let selStart = el.selectionStart;
      let selEnd = el.selectionEnd;
      let pos = 0;
      for (const d of e.delta) {
        if (d.retain) pos += d.retain;
        else if (typeof d.insert === "string") {
          const n = d.insert.length;
          if (pos < selStart || (pos === selStart && pos > 0)) selStart += n;
          if (pos < selEnd || (pos === selEnd && pos > 0)) selEnd += n;
          pos += n;
        } else if (d.delete) {
          if (pos < selStart) selStart -= Math.min(d.delete, selStart - pos);
          if (pos < selEnd) selEnd -= Math.min(d.delete, selEnd - pos);
        }
      }
      const focused = document.activeElement === el;
      el.value = next;
      if (focused) el.setSelectionRange(selStart, selEnd);
    };
    text.observe(onChange);
    if (ref.current) ref.current.value = text.toString();
    setLines(countLines(text.toString()));
    return () => text.unobserve(onChange);
  }, [text]);

  return (
    <aside
      aria-label="Lyrics"
      className="absolute top-2 bottom-2 left-2 z-40 flex w-80 max-w-[calc(100%-16px)] flex-col rounded-lg border border-border bg-card p-3 shadow-2xl"
      data-testid="lyrics"
      hidden={!lyricsOpen}
    >
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-sm font-semibold">Lyrics</h2>
        <span className="text-xs text-muted-foreground">{lines} line{lines === 1 ? "" : "s"}</span>
        <button className="btn ml-auto h-6 px-2 text-xs" onClick={() => setBig(!big)} title="Bigger text, easier to read from the mic">
          {big ? "Smaller" : "Bigger"}
        </button>
        <button aria-label="Close lyrics" className="size-6 rounded text-muted-foreground hover:bg-muted" onClick={() => set({ lyricsOpen: false })}>✕</button>
      </div>
      <textarea
        aria-label="Lyrics text"
        className={`input min-h-0 flex-1 resize-none py-2 leading-relaxed ${big ? "text-lg" : "text-sm"}`}
        data-testid="lyrics-text"
        defaultValue={text.toString()}
        onChange={(e) => { applyTextEdit(text, e.target.value); setLines(countLines(e.target.value)); }}
        placeholder="Paste or write the lyrics. Everyone in the room sees the same words."
        ref={ref}
        spellCheck={false}
      />
    </aside>
  );
}
