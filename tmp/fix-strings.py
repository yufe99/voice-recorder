import re, json, io, os
os.chdir('/home/runner/work/voice-recorder/voice-recorder/repo')
comp = open('components/native/VoiceRecorder.tsx').read()
keys = sorted(set(re.findall(r's\["([^"]+)"\]', comp)))
old = open('lib/ui-strings.ts').read()
entries = dict(re.findall(r'"([^"]+)":\s*"((?:[^"\\]|\\.)*)"', old))
VALUES = {
 "tool.title": "Voice recorder",
 "tool.localTag": "On-device only",
 "tool.empty": "Press Start recording and speak. The lane draws your voice as you talk.",
 "tool.permission": "Your browser will ask for microphone access. Allow it, then press Start recording.",
 "tool.start": "Start recording",
 "tool.stop": "Stop",
 "tool.pause": "Pause",
 "tool.resume": "Resume",
 "tool.clear": "Clear the recording",
 "tool.clearLocal": "Delete the local recording and the saved draft",
 "tool.playLabel": "Play the recording",
 "tool.pauseLabel": "Pause the recording",
 "tool.trim.label": "Trim the take",
 "tool.trim.startLabel": "Start of the trim",
 "tool.trim.endLabel": "End of the trim",
 "tool.trim.apply": "Apply trim",
 "tool.trim.undo": "Undo trim",
 "tool.trim.none": "No trim applied yet. Drag the handles to cut the ends, then press Apply trim.",
 "tool.trim.trimmed": "Trimmed",
 "tool.trim.undone": "Trim undone. The whole take is back.",
 "tool.export.label": "Export",
 "tool.export.idle": "Pick a format and export the take.",
 "tool.export.working": "Encoding the {format} file...",
 "tool.export.ready": "{format} is ready - the file downloads now ({size}).",
 "tool.export.failed": "The export failed. Try another format.",
 "tool.export.noWebm": "This browser cannot write WebM here. Export WAV instead.",
 "tool.transcribe.label": "Transcribe on this device",
 "tool.transcribe.working": "Transcribing on your device.",
 "tool.transcribe.idle": "Optional: transcribe the take on this device with the Whisper tiny model.",
 "tool.transcribe.noTake": "Record something first, then transcribe it.",
 "tool.transcribe.loadingModel": "Loading the speech model on this device.",
 "tool.transcribe.downloadingModel": "Downloading the speech model for this device.",
 "tool.transcribe.runningModel": "The model is running on your device.",
 "tool.transcribe.done": "The transcript is ready below.",
 "tool.transcribe.failed": "The transcription failed. The model may not have downloaded.",
 "tool.transcript.label": "Transcript",
 "tool.transcribe.copy": "Copy the transcript",
 "tool.draft": "A saved draft of your last take was found in this browser.",
 "tool.draftRecover": "Restore the draft",
 "tool.draftDiscard": "Discard the draft",
 "tool.error.decode": "The microphone stream could not be read.",
 "tool.error.decodeHint": "Close the other apps using the microphone, then press Start recording again.",
 "tool.error.record": "The recording stopped early.",
 "tool.error.recordHint": "Press Start recording again. Long takes are safer in short segments.",
 "tool.error.permission": "Microphone access was refused.",
 "tool.error.permissionHint": "Allow the microphone in your browser's site settings, then press Start recording again.",
 "tool.error.noDevice": "No microphone was found.",
 "tool.error.noDeviceHint": "Connect a microphone or use the built-in one, then press Start recording again.",
 "tool.error.busy": "The microphone is busy in another app.",
 "tool.error.busyHint": "Close the app that holds the microphone, then press Start recording again.",
 "tool.error.draft": "The saved draft could not be read.",
}
for k, v in VALUES.items():
    entries[k] = v
missing = [k for k in keys if k not in entries]
lines = ['export type UiStrings = Record<string, string>;', '',
         'export const uiStrings: UiStrings = {']
for k in sorted(entries):
    lines.append('  %s: %s,' % (json.dumps(k), json.dumps(entries[k])))
lines += ['};', '', 'export function uiStringsFor(language?: string): UiStrings {',
          '  return uiStrings;', '}', '']
open('lib/ui-strings.ts', 'w').write('\n'.join(lines))
print('component keys:', len(keys), '| missing after merge:', missing)

# move the export success sentence into the strings file
old_line = 'setExportStatus(`${exportLabel} ready - the file downloads now (${inKb(blob.size)}).`);'
new_line = 'setExportStatus(s["tool.export.ready"].replace("{format}", exportLabel).replace("{size}", inKb(blob.size)));'
c = open('components/native/VoiceRecorder.tsx').read()
if old_line in c:
    c = c.replace(old_line, new_line)
    open('components/native/VoiceRecorder.tsx', 'w').write(c)
    print('export status moved to strings: True')
else:
    print('export status line NOT found - check manually')
