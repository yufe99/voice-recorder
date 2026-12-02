import pathlib

p = pathlib.Path('components/native/VoiceRecorder.tsx')
t = p.read_text()


def rep(old, new):
    global t
    assert t.count(old) == 1, (t.count(old), old[:60])
    t = t.replace(old, new)


rep('  const [exportStatus, setExportStatus] = useState("");',
    '  const [exportStatus, setExportStatus] = useState("");\n'
    '  const [storageLeft, setStorageLeft] = useState("");')

rep('''  useEffect(() => {
    if (hasTake) {
      void buildPlayUrl();
    }
  }, [hasTake, buildPlayUrl]);''',
    '''  useEffect(() => {
    if (hasTake) {
      void buildPlayUrl();
    }
  }, [hasTake, buildPlayUrl]);

  useEffect(() => {
    if (phase !== "recording") return;
    let cancelled = false;
    const read = async () => {
      try {
        const est = await navigator.storage.estimate();
        if (!cancelled && typeof est.quota === "number") {
          setStorageLeft(formatBytes(Math.max(0, est.quota - (est.usage ?? 0))));
        }
      } catch {
        setStorageLeft("");
      }
    };
    void read();
    const id = window.setInterval(() => void read(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [phase]);''')

rep('''            <button
              type="button"
              className="vr-playmode"
              data-action="play-whole"
              aria-pressed={playWhole}
              onClick={() => setPlayWhole((value) => !value)}
            >
              {playWhole ? s["tool.play.whole"] : s["tool.play.trimmed"]}
            </button>''',
    '''            <div className="vr-playmode" role="group" aria-label={s["tool.play.source"]}>
              <button
                type="button"
                data-action="play-mode"
                data-mode="whole"
                aria-pressed={playWhole}
                onClick={() => switchMode(true)}
              >
                {s["tool.mode.whole"]}
              </button>
              <button
                type="button"
                data-action="play-mode"
                data-mode="trimmed"
                aria-pressed={!playWhole}
                onClick={() => switchMode(false)}
              >
                {s["tool.mode.trimmed"]}
              </button>
            </div>''')

rep('''          {phase === "recording" ? (
            <p className="vr-note" data-storage-note>
              {s["tool.storageWarning"]}
            </p>
          ) : null}

''', '')

rep('''      {hasTake ? (
        <div className="vr-stack" data-tool-output style={{ marginTop: "var(--s3)" }}>''',
    '''      {phase === "recording" ? (
        <p className="vr-note" data-storage-note>
          {s["tool.storageWarning"]}
          {storageLeft ? ` ${s["tool.storage.left"]} ${storageLeft}.` : ""}
        </p>
      ) : null}

      {hasTake ? (
        <div className="vr-stack" data-tool-output style={{ marginTop: "var(--s3)" }}>''')

rep('''  const moveHandle = useCallback(''',
    '''  const switchMode = useCallback(
    (whole: boolean) => {
      setPlayWhole(whole);
      const take = takeRef.current;
      const audio = audioRef.current;
      if (!take) return;
      const start = whole ? 0 : region.start;
      const end = whole ? take.buffer.duration : region.end;
      const pcm = mixdown(take.buffer, start, end);
      const blob = encodeWav(pcm, take.buffer.sampleRate);
      if (playUrlRef.current) URL.revokeObjectURL(playUrlRef.current);
      playUrlRef.current = URL.createObjectURL(blob);
      if (audio) {
        audio.src = playUrlRef.current;
        audio.currentTime = 0;
        if (!audio.paused) void audio.play();
      }
      setPlayTime(0);
    },
    [region.start, region.end],
  );

  const moveHandle = useCallback(''')

if 'function formatBytes' not in t:
    anchor = 'function inKb('
    i = t.find(anchor)
    assert i > 0
    j = t.find('\n}\n', i) + 3
    helper = '''
function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
'''
    t = t[:j] + helper + t[j:]

p.write_text(t)
print("patched recorder")
