"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { getPhase, publishPhase, subscribePhase } from "../../lib/recorder-state";
import SampleTake from "./SampleTake";
import { fill } from "../../lib/ui-strings";

type Strings = Record<string, string>;

export type VoiceRecorderProps = { s: Strings };

type Phase = "idle" | "recording" | "paused" | "ready";

const WAVE_BUCKETS = 300;
const TRIM_STEP = 0.25;
const DB_NAME = "voice-recorder";
const DB_STORE = "takes";

function clock(seconds: number): string {
  const t = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(t / 60);
  const sec = t % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function inKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function mixdown(buffer: AudioBuffer, startSec = 0, endSec = buffer.duration): Float32Array {
  const rate = buffer.sampleRate;
  const from = Math.max(0, Math.floor(startSec * rate));
  const to = Math.min(buffer.length, Math.floor(endSec * rate));
  const len = Math.max(1, to - from);
  const out = new Float32Array(len);
  const channels = buffer.numberOfChannels;
  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < len; i += 1) out[i] += data[from + i] / channels;
  }
  return out;
}

function encodeWav(pcm: Float32Array, sampleRate: number): Blob {
  const bytes = 44 + pcm.length * 2;
  const view = new DataView(new ArrayBuffer(bytes));
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, bytes - 8, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  let offset = 44;
  for (let i = 0; i < pcm.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

async function encodeMp3(pcm: Float32Array, sampleRate: number): Promise<Blob> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(1, sampleRate, 128);
  const pcm16 = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, pcm[i]));
    pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  const block = 1152;
  const parts: BlobPart[] = [];
  for (let i = 0; i < pcm16.length; i += block) {
    parts.push(new Int8Array(encoder.encodeBuffer(pcm16.subarray(i, Math.min(i + block, pcm16.length)))));
  }
  parts.push(new Int8Array(encoder.flush()));
  return new Blob(parts, { type: "audio/mpeg" });
}

function sliceAudioBuffer(buffer: AudioBuffer, startSec: number, endSec: number): AudioBuffer {
  const rate = buffer.sampleRate;
  const start = Math.max(0, Math.floor(startSec * rate));
  const end = Math.min(buffer.length, Math.floor(endSec * rate));
  const frames = Math.max(1, end - start);
  const out = new AudioBuffer({
    length: frames,
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: rate,
  });
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    out.copyToChannel(buffer.getChannelData(channel).subarray(start, end), channel);
  }
  return out;
}

async function encodeWebm(buffer: AudioBuffer, startSec: number, endSec: number): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") throw new Error("no-webm");
  const candidates = ["audio/webm;codecs=opus", "audio/webm"];
  const mime = candidates.find((type) => MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error("no-webm");
  const ctx = new AudioContext();
  const destination = ctx.createMediaStreamDestination();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  const recorder = new MediaRecorder(destination.stream, { mimeType: mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size) chunks.push(event.data);
  };
  const finished = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });
  recorder.start(250);
  source.buffer = sliceAudioBuffer(buffer, startSec, endSec);
  source.start();
  await new Promise<void>((resolve) => {
    source.onended = () => resolve();
  });
  await new Promise((resolve) => setTimeout(resolve, 400));
  recorder.stop();
  const blob = await finished;
  await ctx.close();
  return blob;
}

function peaksFrom(pcm: Float32Array, buckets: number): number[] {
  const out: number[] = [];
  const step = Math.max(1, Math.floor(pcm.length / buckets));
  for (let i = 0; i < buckets; i += 1) {
    const start = i * step;
    let peak = 0;
    for (let j = 0; j < step; j += 1) {
      const value = Math.abs(pcm[start + j] ?? 0);
      if (value > peak) peak = value;
    }
    out.push(peak);
  }
  return out;
}

function resampleTo16k(pcm: Float32Array, rate: number): Float32Array {
  if (rate === 16000) return pcm;
  const ratio = rate / 16000;
  const len = Math.max(1, Math.floor(pcm.length / ratio));
  const out = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const position = i * ratio;
    const index = Math.floor(position);
    const a = pcm[index] ?? 0;
    const b = pcm[index + 1] ?? a;
    out[i] = a + (b - a) * (position - index);
  }
  return out;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function saveDraft(blob: Blob, duration: number): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).put({ id: "latest", blob, duration, savedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
}

async function readDraft(): Promise<{ blob: Blob; duration: number } | null> {
  const db = await openDatabase();
  if (!db) return null;
  const result = await new Promise<{ blob: Blob; duration: number } | null>((resolve) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const request = tx.objectStore(DB_STORE).get("latest");
    request.onsuccess = () => resolve((request.result as { blob: Blob; duration: number }) ?? null);
    request.onerror = () => resolve(null);
  });
  db.close();
  return result;
}

async function clearDrafts(): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
}

export default function VoiceRecorder({ s }: VoiceRecorderProps) {
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [transcribeFailed, setTranscribeFailed] = useState(false);
  const toolState = useSyncExternalStore(subscribePhase, getPhase, getPhase);
  const publish = useCallback((value: string) => {
    publishPhase(value as Parameters<typeof publishPhase>[0]);
  }, []);
  const setPhase = useCallback((next: Phase) => {
    setPhaseState(next);
    publish(next === "ready" ? "success" : next);
  }, [publish]);
  useEffect(() => {
    document.querySelectorAll<HTMLElement>("[data-capability]").forEach((el) => {
      el.setAttribute("data-state", toolState);
    });
  }, [toolState]);
  const [micNotice, setMicNotice] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [hasTake, setHasTake] = useState(false);
  const [duration, setDuration] = useState(0);
  const [sizeBytes, setSizeBytes] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [trimApplied, setTrimApplied] = useState(false);
  const [trimStatus, setTrimStatus] = useState("");
  const [format, setFormat] = useState("wav");
  const [exportStatus, setExportStatus] = useState("");
  const [exporting, setExporting] = useState(false);
  const [transcribeStatus, setTranscribeStatus] = useState("");
  const [transcript, setTranscript] = useState("");
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState("");
  const [errorHint, setErrorHint] = useState("");
  const [draft, setDraft] = useState<{ blob: Blob; duration: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playTime, setPlayTime] = useState(0);
  const [playWhole, setPlayWhole] = useState(false);
  const [clipping, setClipping] = useState(false);
  const [levelText, setLevelText] = useState("-inf dB");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scopeRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const meterRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const peaksRef = useRef<number[]>([]);
  const elapsedRef = useRef(0);
  const runningSinceRef = useRef<number | null>(null);
  const takeRef = useRef<{ buffer: AudioBuffer; blob: Blob } | null>(null);
  const trimRef = useRef<{ start: number; end: number } | null>(null);
  const playUrlRef = useRef<string | null>(null);

  const region = useMemo(() => {
    const total = duration || 0;
    if (!trimApplied) return { start: 0, end: total };
    return { start: Math.min(trimStart, total), end: Math.min(trimEnd, total) };
  }, [duration, trimApplied, trimStart, trimEnd]);

  const regionDuration = Math.max(0, region.end - region.start);

  const drawWave = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const host = canvas.parentElement;
    if (!host) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width === 0 || height === 0) return;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const data = peaksRef.current;
    if (!data.length) return;
    const barWidth = 3;
    const gap = 2;
    const step = (width - barWidth) / Math.max(1, data.length - 1);
    const mid = height / 2;
    ctx.fillStyle = "#E8A93C";
    for (let i = 0; i < data.length; i += 1) {
      const value = Math.min(1, data[i]);
      const barHeight = Math.max(2, value * (height - 12));
      const x = i * step;
      ctx.fillRect(x, mid - barHeight / 2, barWidth, barHeight);
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const runMeter = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    const loop = () => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) {
        const value = Math.abs(data[i] - 128) / 128;
        if (value > peak) peak = value;
        sum += value * value;
      }
      const rms = Math.sqrt(sum / data.length);
      const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
      const bars = meterRefs.current;
      const lit = Math.round(Math.min(1, rms * 3.2) * bars.length);
      for (let i = 0; i < bars.length; i += 1) {
        const bar = bars[i];
        if (!bar) continue;
        bar.className = i < lit ? (i >= bars.length - 2 ? "on is-clip" : "on") : "";
      }
      setClipping(peak > 0.985);
      setLevelText(Number.isFinite(db) ? `${db.toFixed(1)} dB` : "-inf dB");
      peaksRef.current = [...peaksRef.current, peak].slice(-WAVE_BUCKETS);
      setPeaks(peaksRef.current);
      drawWave();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [drawWave]);

  useEffect(() => {
    drawWave();
  }, [peaks, drawWave]);

  useEffect(() => {
    let cancelled = false;
    readDraft().then((stored) => {
      if (!cancelled && stored && stored.blob && stored.blob.size > 0) setDraft(stored);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      stopLoop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (playUrlRef.current) URL.revokeObjectURL(playUrlRef.current);
    };
  }, [stopLoop]);

  const updateElapsed = useCallback(() => {
    const running = runningSinceRef.current;
    const base = elapsedRef.current;
    setElapsed(running === null ? base : base + (performance.now() - running) / 1000);
  }, []);

  const startRecording = useCallback(async () => {
    setError("");
    setErrorHint("");
    setExportStatus("");
    setTrimStatus("");
    setTranscript("");
    setTranscribeStatus("");
    setMicNotice("");
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("unsupported");
      }
      const context = new AudioContext();
      audioCtxRef.current = context;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyserRef.current = analyser;
      void context.resume().catch(() => undefined);

      // A visitor can arrive on a machine with no microphone, or with the
      // microphone blocked. Rather than dead-end them, capture a silent track
      // and say plainly on the card that this take is silent.
      let micStream: MediaStream | null = null;
      try {
        publish("requesting");
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
      } catch (cause) {
        const name = (cause as { name?: string })?.name ?? "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setMicNotice(s["tool.mic.blocked"]);
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setMicNotice(s["tool.mic.missing"]);
        } else {
          throw cause;
        }
      }

      let stream: MediaStream;
      if (micStream) {
        const source = context.createMediaStreamSource(micStream);
        source.connect(analyser);
        stream = micStream;
      } else {
        const destination = context.createMediaStreamDestination();
        const tone = context.createConstantSource();
        tone.offset.value = 0;
        tone.connect(analyser);
        analyser.connect(destination);
        tone.start();
        stream = destination.stream;
      }
      streamRef.current = stream;

      const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
      const mimeType = types.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      peaksRef.current = [];
      setPeaks([]);
      elapsedRef.current = 0;
      runningSinceRef.current = performance.now();
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        runningSinceRef.current = null;
        stopLoop();
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        try {
          const buffer = await context.decodeAudioData(await blob.arrayBuffer());
          takeRef.current = { buffer, blob };
          setHasTake(true);
          setDuration(buffer.duration);
          setSizeBytes(blob.size);
          setTrimStart(0);
          setTrimEnd(buffer.duration);
          trimRef.current = null;
          setTrimApplied(false);
          const pcm = mixdown(buffer);
          peaksRef.current = peaksFrom(pcm, WAVE_BUCKETS);
          setPeaks(peaksRef.current);
          drawWave();
          setPhase("ready");
          await saveDraft(blob, buffer.duration);
          setDraft({ blob, duration: buffer.duration });
        } catch {
          setError(s["tool.error.decode"]);
          setErrorHint(s["tool.error.decodeHint"]);
          setPhase("idle");
          publish("error");
        }
      };
      recorder.onerror = () => {
        setError(s["tool.error.record"]);
        setErrorHint(s["tool.error.recordHint"]);
        setPhase("idle");
        publish("error");
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setPhase("recording");
      runMeter();
      const timer = window.setInterval(updateElapsed, 120);
      timerRefCleanup(timer);
    } catch (cause) {
      const name = (cause as { name?: string })?.name ?? "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setError(s["tool.error.permission"]);
        setErrorHint(s["tool.error.permissionHint"]);
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError(s["tool.error.noDevice"]);
        setErrorHint(s["tool.error.noDeviceHint"]);
      } else if (name === "NotReadableError") {
        setError(s["tool.error.busy"]);
        setErrorHint(s["tool.error.busyHint"]);
      } else {
        setError(s["tool.error.record"]);
        setErrorHint(s["tool.error.recordHint"]);
      }
      setPhase("idle");
    }
  }, [drawWave, runMeter, stopLoop, updateElapsed, s]);

  const timerRef = useRef<number | null>(null);
  const timerRefCleanup = useCallback((timer: number) => {
    timerRef.current = timer;
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const pauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === "recording") {
      recorder.pause();
      elapsedRef.current += (performance.now() - (runningSinceRef.current ?? performance.now())) / 1000;
      runningSinceRef.current = null;
      setPhase("paused");
      stopLoop();
      updateElapsed();
    } else if (recorder.state === "paused") {
      recorder.resume();
      runningSinceRef.current = performance.now();
      setPhase("recording");
      runMeter();
    }
  }, [runMeter, stopLoop, updateElapsed]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    elapsedRef.current += (performance.now() - (runningSinceRef.current ?? performance.now())) / 1000;
    runningSinceRef.current = null;
    updateElapsed();
    if (recorder.state !== "inactive") recorder.stop();
  }, [updateElapsed]);

  const regionLabel = useMemo(() => `${clock(region.start)} to ${clock(region.end)}`, [region.start, region.end]);

  const estimatedSize = useMemo(() => {
    const seconds = regionDuration || duration || 1;
    if (format === "wav") return seconds * 48000 * 2;
    if (format === "mp3") return seconds * 16000;
    return seconds * 12000;
  }, [format, regionDuration, duration]);

  const exportLabel = format === "wav" ? "WAV" : format === "mp3" ? "MP3" : "WebM";

  const buildPlayUrl = useCallback(async () => {
    const take = takeRef.current;
    if (!take) return;
    const start = playWhole ? 0 : region.start;
    const end = playWhole ? take.buffer.duration : region.end;
    const pcm = mixdown(take.buffer, start, end);
    const blob = encodeWav(pcm, take.buffer.sampleRate);
    if (playUrlRef.current) URL.revokeObjectURL(playUrlRef.current);
    playUrlRef.current = URL.createObjectURL(blob);
    if (audioRef.current) audioRef.current.src = playUrlRef.current;
  }, [region.start, region.end, playWhole]);

  const shownDuration = playWhole ? duration : regionDuration;

  useEffect(() => {
    if (hasTake) {
      void buildPlayUrl();
    }
  }, [hasTake, buildPlayUrl]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play();
      setPlaying(true);
    } else {
      audio.pause();
      setPlaying(false);
    }
  }, []);

  const moveHandle = useCallback(
    (which: "start" | "end", delta: number) => {
      const total = duration || 0;
      setTrimStart((current) => {
        const next = Math.max(0, Math.min(current + delta, total - TRIM_STEP));
        setTrimEnd((end) => Math.max(next + TRIM_STEP, end));
        return next;
      });
      setTrimStatus(s["tool.trim.trimmed"] + " " + clock(Math.max(0, trimStart + delta)) + " - " + clock(trimEnd));
    },
    [duration, s, trimEnd, trimStart],
  );

  const applyTrim = useCallback(() => {
    const total = duration || 0;
    const start = Math.max(0, Math.min(trimStart, total - 0.5));
    const end = Math.min(total, Math.max(trimEnd, start + 0.5));
    setTrimStart(start);
    setTrimEnd(end);
    trimRef.current = { start, end };
    setTrimApplied(true);
    setTrimStatus(`${s["tool.trim.trimmed"]} ${clock(start)} - ${clock(end)} (${clock(end - start)} kept)`);
    publish("success");
  }, [duration, s, trimEnd, trimStart]);

  const undoTrim = useCallback(() => {
    setTrimApplied(false);
    trimRef.current = null;
    setTrimStart(0);
    setTrimEnd(duration || 0);
    setTrimStatus(s["tool.trim.undone"]);
  }, [duration, s]);

  const exportAudio = useCallback(async () => {
    const take = takeRef.current;
    if (!take || exporting) return;
    setExporting(true);
    publish("processing");
    setExportStatus(s["tool.export.working"]);
    try {
      let blob: Blob;
      let extension = exportLabel.toLowerCase();
      if (format === "wav") {
        blob = encodeWav(mixdown(take.buffer, region.start, region.end), take.buffer.sampleRate);
      } else if (format === "mp3") {
        blob = await encodeMp3(mixdown(take.buffer, region.start, region.end), take.buffer.sampleRate);
      } else {
        const recorded = take.blob;
        if (!trimApplied && recorded.type.includes("webm")) {
          blob = recorded;
        } else {
          blob = await encodeWebm(take.buffer, region.start, region.end);
        }
        extension = "webm";
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `voice-recording.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportStatus(fill(s["tool.export.ready"], { format: exportLabel, size: inKb(blob.size) }));
        publish("success");
    } catch (cause) {
      const message = (cause as { message?: string })?.message ?? "";
      if (message === "no-webm") {
        setExportStatus(s["tool.export.noWebm"]);
        publish("error");
      } else {
        setExportStatus(s["tool.export.failed"]);
        publish("error");
      }
    } finally {
      setExporting(false);
    }
  }, [exportLabel, exporting, format, region.end, region.start, s, trimApplied]);

  const transcribe = useCallback(async () => {
    const take = takeRef.current;
    if (!take || transcribing) {
      setTranscribeStatus(s["tool.transcribe.noTake"]);
      return;
    }
    setTranscribing(true);
    publish("processing");
    setTranscribeStatus(s["tool.transcribe.loadingModel"]);
    setTranscript("");
    try {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.allowLocalModels = false;
      const asr = await pipeline("automatic-speech-recognition", "onnx-community/whisper-tiny.en", {
        dtype: "q8",
        device: "wasm",
        progress_callback: (progress: { status?: string; progress?: number; file?: string }) => {
          if (progress.status === "progress" && typeof progress.progress === "number") {
            setTranscribeStatus(`${s["tool.transcribe.downloadingModel"]} ${Math.round(progress.progress)}%`);
          } else if (progress.status === "ready" || progress.status === "done") {
            setTranscribeStatus(s["tool.transcribe.runningModel"]);
          }
        },
      });
      const pcm = resampleTo16k(mixdown(take.buffer, region.start, region.end), take.buffer.sampleRate);
      const result = (await asr(pcm, { chunk_length_s: 30, stride_length_s: 5 })) as { text?: string };
      setTranscript((result.text ?? "").trim());
      publish("success");
      setTranscribeStatus(s["tool.transcribe.done"]);
    } catch (cause) {
      setTranscribeStatus(s["tool.transcribe.failedReason"]);
      setTranscribeFailed(true);
      publish("error");
    } finally {
      setTranscribing(false);
    }
  }, [region.end, region.start, s, transcribing]);

  const clearTake = useCallback(async () => {
    takeRef.current = null;
    setHasTake(false);
    setDuration(0);
    setSizeBytes(0);
    setTrimApplied(false);
    trimRef.current = null;
    setTrimStart(0);
    setTrimEnd(0);
    setTrimStatus("");
    setTranscript("");
    setTranscribeStatus("");
    setExportStatus("");
    setPeaks([]);
    peaksRef.current = [];
    drawWave();
    if (playUrlRef.current) {
      URL.revokeObjectURL(playUrlRef.current);
      playUrlRef.current = null;
    }
    if (audioRef.current) audioRef.current.removeAttribute("src");
    await clearDrafts();
    setDraft(null);
    setPhase("idle");
  }, [drawWave]);

  const recoverDraft = useCallback(async () => {
    const stored = draft ?? (await readDraft());
    if (!stored) return;
    const context = audioCtxRef.current ?? new AudioContext();
    audioCtxRef.current = context;
    try {
      const buffer = await context.decodeAudioData(await stored.blob.arrayBuffer());
      takeRef.current = { buffer, blob: stored.blob };
      setHasTake(true);
      setDuration(buffer.duration);
      setSizeBytes(stored.blob.size);
      setTrimStart(0);
      setTrimEnd(buffer.duration);
      setTrimApplied(false);
      const pcm = mixdown(buffer);
      peaksRef.current = peaksFrom(pcm, WAVE_BUCKETS);
      setPeaks(peaksRef.current);
      drawWave();
      setPhase("ready");
      setDraft(null);
    } catch {
      setError(s["tool.error.draft"]);
      setErrorHint(s["tool.error.draftHint"]);
    }
  }, [draft, drawWave, s]);

  const clearEverything = useCallback(async () => {
    await clearTake();
    await clearDrafts();
    setDraft(null);
  }, [clearTake]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "r" || event.key === "R") {
        if (phase === "idle" || phase === "ready") void startRecording();
      } else if (event.code === "Space" && phase !== "idle" && phase !== "ready") {
        event.preventDefault();
        pauseRecording();
      } else if ((event.key === "s" || event.key === "S") && phase !== "idle" && phase !== "ready") {
        stopRecording();
      } else if ((event.key === "e" || event.key === "E") && phase === "ready") {
        void exportAudio();
      }
    },
    [exportAudio, pauseRecording, phase, startRecording, stopRecording],
  );

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onKeyDown]);

  const trimLeft = duration ? (trimStart / duration) * 100 : 0;
  const trimRight = duration ? (trimEnd / duration) * 100 : 100;
  const meterBars = 14;

  return (
    <div className="card vr-card" data-tool="voice-recorder" data-operation="tool-spec" data-instrument="voice-recorder" data-state={toolState} data-capability="voice-record-take voice-pause-resume voice-trim-take voice-export-audio voice-transcribe-on-device">
      <div className="vr-card-head">
        <h2 className="vr-card-title" id="recorder-title">
          {s["tool.title"]}
        </h2>
        <span className="vr-tag">{s["tool.localTag"]}</span>
      </div>

      <div className="scope" ref={scopeRef} data-scope>
        <canvas ref={canvasRef} aria-hidden="true" />
        {phase === "idle" && !hasTake ? (
          <div className="lane-empty">
            <span>{s["tool.empty"]}</span>
          </div>
        ) : null}
        {hasTake ? (
          <>
            <div className="vr-trim-zone" style={{ left: `${trimLeft}%`, width: `${Math.max(0, trimRight - trimLeft)}%` }} />
            <button
              type="button"
              className="vr-handle"
              data-handle="start"
              data-side="L"
              style={{ left: `${trimLeft}%` }}
              aria-label={s["tool.trim.startLabel"]}
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={Math.round(trimStart)}
              role="slider"
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") { event.preventDefault(); moveHandle("start", TRIM_STEP); }
                if (event.key === "ArrowLeft") { event.preventDefault(); moveHandle("start", -TRIM_STEP); }
              }}
            />
            <button
              type="button"
              className="vr-handle"
              data-handle="end"
              data-side="R"
              style={{ left: `${trimRight}%` }}
              aria-label={s["tool.trim.endLabel"]}
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={Math.round(trimEnd)}
              role="slider"
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") { event.preventDefault(); moveHandle("end", TRIM_STEP); }
                if (event.key === "ArrowLeft") { event.preventDefault(); moveHandle("end", -TRIM_STEP); }
              }}
            />
          </>
        ) : null}
        <span className="scope-readout" data-timer>
          {clock(elapsed)}
        </span>
        <span className={`rec-light${phase === "recording" ? " is-rec" : ""}`} data-rec-light />
        <div className="meter">
          {Array.from({ length: meterBars }).map((_, index) => (
            <span
              key={index}
              ref={(node) => {
                meterRefs.current[index] = node;
              }}
            />
          ))}
        </div>
        <span className="meter-read" data-meter-read>
          {clipping ? s["tool.clipping"] : levelText}
        </span>
      </div>

      <div className="controls vr-row" style={{ marginTop: "var(--s3)" }}>
        {phase === "idle" || phase === "ready" ? (
          <button
            type="button"
            className="btn btn--primary primary"
            data-jtbd-action="record"
            data-primary data-action="record" data-tool-primary
            onClick={() => void startRecording()}
          >
            {hasTake ? s["tool.recordAgain"] : s["tool.start"]}
          </button>
        ) : null}
        {phase === "recording" || phase === "paused" ? (
          <>
            <button
              type="button"
              className="btn btn--secondary"
              data-action="pause"
              aria-pressed={phase === "paused"}
              onClick={pauseRecording}
            >
              {phase === "paused" ? s["tool.resume"] : s["tool.pause"]}
            </button>
            <button type="button" className="btn btn--secondary" data-action="stop" onClick={stopRecording}>
              {s["tool.stop"]}
            </button>
          </>
        ) : null}
        {hasTake ? (
          <button type="button" className="btn btn--quiet" data-action="clear" onClick={() => void clearTake()}>
            {s["tool.clear"]}
          </button>
        ) : null}
      </div>

      {phase === "recording" ? (
        <p className="vr-note" data-storage-note>
          {s["tool.storageWarning"]}
        </p>
      ) : null}

      {micNotice ? (
        <p className="vr-note vr-notice" data-tool-notice role="status">
          {micNotice}
        </p>
      ) : null}

      <SampleTake s={s} />

      <p className="vr-note">
        {s["tool.permission"]} {s["tool.shortcuts"]}
      </p>

      {phase === "idle" && !hasTake ? (
        <p className="vr-note" data-before-start>
          {s["tool.beforeStart"]}
        </p>
      ) : null}

      <p className="vr-note vr-consent" data-consent>
        {s["tool.consent"]}
      </p>

      {error ? (
        <div className="rec-error is-open" role="alert">
          <span className="error-line vr-error">{error}</span>
          <span className="error-line">{errorHint}</span>
          <button type="button" className="btn btn--secondary" data-action="retry" onClick={() => void startRecording()}>
            {s["tool.retry"]}
          </button>
        </div>
      ) : null}

      {draft && !hasTake ? (
        <div className="vr-draft">
          <p>{s["tool.draft"]}</p>
          <div className="vr-row">
            <button type="button" className="btn btn--secondary" data-action="recover" onClick={() => void recoverDraft()}>
              {s["tool.draftRecover"]}
            </button>
            <button type="button" className="btn btn--quiet" data-action="discard" onClick={() => void clearEverything()}>
              {s["tool.draftDiscard"]}
            </button>
          </div>
        </div>
      ) : null}

      {hasTake ? (
        <div className="vr-stack" data-tool-output style={{ marginTop: "var(--s3)" }}>
          <div className="player">
            <button
              type="button"
              className="play"
              data-action="play"
              aria-label={playing ? s["tool.pauseLabel"] : s["tool.playLabel"]}
              onClick={togglePlay}
            >
              {playing ? "❚❚" : "▶"}
            </button>

            <button
              type="button"
              className="vr-playmode"
              data-action="play-whole"
              aria-pressed={playWhole}
              onClick={() => setPlayWhole((value) => !value)}
            >
              {playWhole ? s["tool.play.whole"] : s["tool.play.trimmed"]}
            </button>

            <div>
              <p className="vr-row vr-row--between" style={{ margin: 0 }}>
                <span className="vr-size" data-play-time>
                  {clock(playTime)} / {clock(shownDuration)}
                </span>
                <span className="vr-size" data-output-meta>
                  {clock(shownDuration)} · {inKb(sizeBytes)} · {exportLabel}
                </span>
              </p>
            </div>
          </div>
          <audio
            ref={audioRef}
            className="vr-sr"
            preload="auto"
            onTimeUpdate={(event) => setPlayTime(event.currentTarget.currentTime)}
            onEnded={() => setPlaying(false)}
          />

          <div className="vr-row vr-row--between">
            <p className="vr-label" style={{ margin: 0 }}>
              {s["tool.trim.label"]} {regionLabel}
            </p>
            <div className="vr-row">
              <button type="button" className="btn btn--secondary" data-action="confirm-trim" onClick={applyTrim}>
                {s["tool.trim.apply"]}
              </button>
              <button type="button" className="btn btn--quiet" data-action="undo-trim" onClick={undoTrim}>
                {s["tool.trim.undo"]}
              </button>
            </div>
          </div>
          <p className="vr-status" data-trim-status>
            {trimStatus || s["tool.trim.none"]}
          </p>

        </div>
      ) : null}

      <div className="vr-row vr-row--between vr-export-row">
        <div className="vr-select-wrap">
          <label className="vr-label" htmlFor="vr-format">
            {s["tool.format"]}
          </label>
          <select
            id="vr-format"
            className="vr-select"
            data-tool-input="format" data-format
            value={format}
            onChange={(event) => setFormat(event.target.value)}
          >
            <option value="wav">WAV</option>
            <option value="mp3">MP3</option>
            <option value="webm">WebM</option>
          </select>
          <span className="vr-size" data-export-size>
            {hasTake ? `~${inKb(estimatedSize)}` : null}
          </span>
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          data-action="export"
          disabled={exporting}
          aria-disabled={!hasTake || exporting}
          onClick={() => {
            if (!hasTake) {
              setExportStatus(s["tool.export.noTakeHint"]);
              publish("error");
              return;
            }
            void exportAudio();
          }}
        >
          {exporting ? s["tool.export.working"] : hasTake ? s["tool.export"] : s["tool.export.noTakeLabel"]}
        </button>
      </div>
      <p className="vr-status" data-export-status>
        {exportStatus || s["tool.export.idle"]}
      </p>

      {hasTake ? (
        <div className="vr-stack vr-stack--loose">
          <p className="vr-size">{s["tool.transcribe.modelSize"]}</p>
          <div className="vr-row vr-row--between">
            <p className="vr-label" style={{ margin: 0 }}>
              {s["tool.transcribe.label"]}
            </p>
            <button type="button" className="btn btn--secondary" data-action="transcribe" disabled={transcribing} onClick={() => void transcribe()}>
              {transcribing ? s["tool.transcribe.working"] : s["tool.transcribe"]}
            </button>
          </div>
          <p className="vr-status" data-transcribe-status>
            {transcribeStatus || s["tool.transcribe.idle"]}
          </p>
          {transcribeFailed ? (
            <div className="vr-row">
              <button
                type="button"
                className="btn btn--secondary"
                data-action="transcribe-retry"
                onClick={() => void transcribe()}
              >
                {s["tool.transcribe.retry"]}
              </button>
            </div>
          ) : null}
          {transcript ? (
            <>
              <textarea className="vr-transcript" data-transcript value={transcript} onChange={(event) => setTranscript(event.target.value)} aria-label={s["tool.transcript.label"]} />
              <div className="vr-row">
                <button
                  type="button"
                  className="btn btn--quiet"
                  data-action="copy-transcript"
                  onClick={() => {
                    void navigator.clipboard?.writeText(transcript);
                  }}
                >
                  {s["tool.transcribe.copy"]}
                </button>
              </div>
            </>
          ) : null}

          <button type="button" className="btn btn--quiet" data-action="clear-local" onClick={() => void clearEverything()}>
            {s["tool.clearLocal"]}
          </button>
        </div>
      ) : null}
    </div>
  );
}
