"use client";

// One source of truth for the recorder's live phase.
//
// The recorder card and the wrappers that carry a capability id (the
// platform's real-use script opens `[data-capability="voice-record-take"]`)
// must always read the same value, so the phase lives here and every element
// that names a capability publishes it as `data-state`.

export type CapabilityState =
  | "idle"
  | "requesting"
  | "recording"
  | "paused"
  | "processing"
  | "success"
  | "error";

export const CAPABILITY_IDS = [
  "voice-record-take",
  "voice-pause-resume",
  "voice-trim-take",
  "voice-export-audio",
  "voice-transcribe-on-device",
] as const;

export type CapabilityId = (typeof CAPABILITY_IDS)[number];

let current: CapabilityState = "idle";
const listeners = new Set<() => void>();

export function getPhase(): CapabilityState {
  return current;
}

export function subscribePhase(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// The recorder publishes its phase here; every capability element reads it.
export function publishPhase(next: CapabilityState): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}
