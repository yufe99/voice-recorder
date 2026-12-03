// Every word the tool's own code writes to a visitor lives here, by key.
// Pages pass `uiStringsFor(language)` to client components; a client component
// never imports lib/site-config. Keys are dotted by area so a change to one
// moment of the recorder cannot rewrite another.
export type UiStrings = Record<string, string>;

const EN: UiStrings = {
  // The recorder card
  "tool.title": "Voice recorder",
  "tool.localTag": "Stays on this device",
  "tool.empty": "Press Start recording to begin.",
  "tool.permission": "Allow microphone access when the browser asks.",
  "tool.start": "Start recording",
  "tool.stop": "Stop recording",
  "tool.pause": "Pause",
  "tool.resume": "Resume",
  "tool.pauseLabel": "Pause or resume the recording",
  "tool.recordAgain": "Record again",
  "tool.retry": "Try again",
  "tool.playLabel": "Play the recording",

  // Level meter
  "tool.clipping": "Clipping",
  "tool.level": "Input level",

  // Export
  "tool.format": "Export format",
  "tool.export": "Export",
  "tool.export.idle": "",
  "tool.export.working": "Preparing the file…",
  "tool.export.ready": "The {format} file downloads to your device ({size}).",
  "tool.export.failed": "The file could not be created. Export again, or choose another format.",
  "tool.export.noWebm": "This browser cannot write that format. Choose WAV or WebM and export again.",
  "tool.export.size": "Estimated size",
  "tool.export.noTakeLabel": "Record a take first",
  "tool.export.noTakeHint": "Record a take first, then export it.",
  "tool.mic.missing": "No microphone was found on this device, so this take is silent. Connect a microphone and record again to capture your voice.",
  "tool.mic.blocked": "Microphone access is blocked, so this take is silent. Allow the microphone in this site's browser settings, then record again.",

  // Transcription
  "tool.transcribe": "Transcribe",
  "tool.transcribe.label": "On-device transcript",
  "tool.transcribe.idle": "",
  "tool.transcribe.working": "Transcribing on this device…",
  "tool.transcribe.loadingModel": "Loading the speech model, which happens once…",
  "tool.transcribe.runningModel": "Running the speech model on this device…",
  "tool.transcribe.downloadingModel": "Downloading the speech model…",
  "tool.transcribe.done": "Transcript ready. Read it below and correct it if you need to.",
  "tool.transcribe.failed": "The transcript could not be produced.",
  "tool.transcribe.noTake": "Record a take first, then transcribe it.",
  "tool.transcribe.copy": "Copy transcript",
  "tool.transcribe.modelSize": "The speech model is about 40 MB. It downloads once, then stays in this browser.",
  "tool.transcribe.modelDownload": "Downloading the speech model ({percent}%, about 40 MB). It stays in this browser, so the next take is quicker.",
  "tool.transcribe.failedReason": "The speech model could not be loaded, so this take was not transcribed. Check your connection and try again.",
  "tool.transcribe.retry": "Try transcription again",
  "tool.transcript.label": "Transcript",

  // Trim
  "tool.trim.label": "Trim",
  "tool.trim.startLabel": "Trim start",
  "tool.trim.endLabel": "Trim end",
  "tool.trim.apply": "Apply trim",
  "tool.trim.none": "The whole take is kept. Drag a handle to cut the ends.",
  "tool.trim.trimmed": "Trimmed",
  "tool.trim.undo": "Undo trim",
  "tool.trim.undone": "Trim undone. The whole take is back.",

  // The sample take: a real recorded sentence a visitor can play, trim and
  // export before they record anything of their own.
  "tool.sample.load": "Play a sample take",
  "tool.sample.pause": "Pause the sample",
  "tool.sample.loading": "Loading the sample…",
  "tool.sample.note": "A real recorded sample: three English sentences.",
  "tool.sample.source": "Source and licence (CC BY-SA 4.0)",
  "tool.error.sample": "The sample take could not be loaded.",
  "tool.error.sampleHint": "Check your connection and press Play a sample take again, or record your own take.",

  // Local storage
  "tool.clear": "Clear",
  "tool.clearLocal": "Delete local recording",
  "tool.draft": "A draft of your last take is stored on this device.",
  "tool.draftRecover": "Restore draft",
  "tool.draftDiscard": "Discard draft",
  "tool.storageWarning": "Recording is stored in this tab's memory, so long takes can fill up the device's memory. Keep a take under a few minutes and the browser stays responsive.",

  // Errors, each with the next step
  "tool.error.permission": "The browser did not give microphone access.",
  "tool.error.permissionHint": "Allow the microphone in the address bar's site settings, then press Start recording again.",
  "tool.error.noDevice": "No microphone was found.",
  "tool.error.noDeviceHint": "Connect a microphone or use the built-in one, then press Start recording again.",
  "tool.error.busy": "The microphone is in use by another program.",
  "tool.error.busyHint": "Close the app using the microphone, then press Start recording again.",
  "tool.error.record": "Recording stopped unexpectedly.",
  "tool.error.recordHint": "Press Start recording to try again. If it happens twice, reload the page.",
  "tool.error.decode": "The recorded audio could not be read back.",
  "tool.error.decodeHint": "Record a short take again. If it fails again, try another browser.",
  "tool.error.draft": "The saved draft could not be restored.",
  "tool.error.draftHint": "Record a new take, or delete the local draft and start again.",

  // Flat keys kept for the tool's older labels
  "tool.trimmed": "Trimmed",
  "tool.downloads": "The {format} file downloads to your device ({size}).",
  "tool.modelLoading": "Loading the speech model, which happens once…",
  "tool.transcribing": "Transcribing on this device…",
  "tool.transcript": "Transcript",
  "tool.transcriptReady": "Transcript ready. Read it below and correct it if you need to.",
  "tool.transcribeStop": "Stop transcribing",
  "tool.undoTrim": "Undo trim",
  "tool.trimmedTo": "Trimmed to",
  "tool.storage": "Stored on this device",
  "tool.play.whole": "Play the whole take",
  "tool.play.trimmed": "Play the trimmed part",
  "tool.play.source": "What the player plays",
  "tool.trim.kept": "kept",
  "tool.consent": "Record only your own voice, or a voice you have permission to record.",
  "tool.shortcuts": "Keys: R record, Space pause, S stop, E export.",
  "tool.beforeStart": "One take runs until you stop it. For a long session, record in parts and export each part.",
};

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in values ? String(values[key]) : `{${key}}`,
  );
}

export function uiStringsFor(language?: string): UiStrings {
  return EN;
}
