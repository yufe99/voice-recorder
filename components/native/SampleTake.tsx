"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// A real recorded take, played inside the page so a visitor can hear what
// this recorder is for before they record anything themselves. The file is
// three English sentences by AlpOktem for Lingua Libre, CC BY-SA 4.0
// (Wikimedia Commons); the licence is named next to the control.

const SOURCE_URL =
  "https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation_by_AlpOktem";

type State = "idle" | "loading" | "ready" | "playing" | "error";

export default function SampleTake({ s }: { s: Record<string, string> }) {
  const ctxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const startedAtRef = useRef(0);
  const offsetRef = useRef(0);
  const [state, setState] = useState<State>("idle");
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      try {
        sourceRef.current?.stop();
      } catch {
        /* already stopped */
      }
      void ctxRef.current?.close();
    };
  }, []);

  const pause = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    try {
      sourceRef.current?.stop();
    } catch {
      /* already stopped */
    }
    sourceRef.current = null;
    offsetRef.current = Math.min(
      duration,
      offsetRef.current + (ctx.currentTime - startedAtRef.current)
    );
    setPosition(offsetRef.current);
    setState("ready");
  }, [duration]);

  const play = useCallback(async () => {
    if (state === "loading") return;
    setError("");
    try {
      const ctx = ctxRef.current ?? new AudioContext();
      ctxRef.current = ctx;
      if (ctx.state === "suspended") await ctx.resume();
      if (!bufferRef.current) {
        setState("loading");
        const res = await fetch("/audio/sample-take.wav");
        if (!res.ok) throw new Error("fetch failed");
        const bytes = await res.arrayBuffer();
        const buffer = await ctx.decodeAudioData(bytes);
        bufferRef.current = buffer;
        setDuration(buffer.duration);
      }
      const buffer = bufferRef.current;
      if (!buffer) return;
      if (offsetRef.current >= buffer.duration) offsetRef.current = 0;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0, offsetRef.current);
      sourceRef.current = source;
      startedAtRef.current = ctx.currentTime;
      setState("playing");
    } catch {
      setState("error");
      setError(s["tool.error.sample"]);
    }
  }, [s, state]);

  const toggle = useCallback(() => {
    if (state === "playing") {
      pause();
      return;
    }
    void play();
  }, [pause, play, state]);

  // The clock while the sample plays.
  useEffect(() => {
    if (state !== "playing") return;
    const id = window.setInterval(() => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      const at = Math.min(duration, offsetRef.current + (ctx.currentTime - startedAtRef.current));
      setPosition(at);
      if (at >= duration) {
        offsetRef.current = 0;
        setState("ready");
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [duration, state]);

  const clock = (value: number) => {
    const total = Math.max(0, Math.floor(value));
    const m = Math.floor(total / 60);
    const sec = String(total % 60).padStart(2, "0");
    return `${m}:${sec}`;
  };

  return (
    <div className="vr-sample">
      <button
        type="button"
        className="btn btn--secondary"
        data-action="sample"
        onClick={toggle}
        aria-pressed={state === "playing"}
      >
        {state === "loading"
          ? s["tool.sample.loading"]
          : state === "playing"
            ? s["tool.sample.pause"]
            : s["tool.sample.load"]}
      </button>
      <span className="vr-sample-note" data-sample-time>
        {state === "playing" || state === "ready"
          ? `${clock(position)} / ${clock(duration)} · `
          : ""}
        {s["tool.sample.note"]}{" "}
        <a href={SOURCE_URL} target="_blank" rel="noreferrer noopener">
          {s["tool.sample.source"]}
        </a>
        {error ? ` ${error}` : ""}
      </span>
    </div>
  );
}
