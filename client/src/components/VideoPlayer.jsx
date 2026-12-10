
import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { fileUrl } from '../api.js';

// Plays HLS (with a quality picker) when the clip has been transcoded, otherwise the original mp4.
export default function VideoPlayer({ clip, onFirstPlayback, autoPlay = false, muted = false, loop = false }) {
  const ref = useRef(null);
  const hlsRef = useRef(null);
  const playbackStarted = useRef(false);
  const [levels, setLevels] = useState([]);     // heights, in hls.js level order (low -> high)
  const [selected, setSelected] = useState(-1); // -1 = auto
  const [playing, setPlaying] = useState(-1);   // level currently being played

  useEffect(() => {
    const video = ref.current;
    setLevels([]);
    setSelected(-1);
    setPlaying(-1);
    if (clip.hlsMasterPlaylist && Hls.isSupported()) {
      const hls = new Hls();
      hlsRef.current = hls;
      hls.loadSource(fileUrl(clip.hlsMasterPlaylist));
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_, d) => setLevels(d.levels.map((l) => l.height)));
      hls.on(Hls.Events.LEVEL_SWITCHED, (_, d) => setPlaying(d.level));
      return () => { hls.destroy(); hlsRef.current = null; };
    }
    video.src = fileUrl(clip.hlsMasterPlaylist || clip.originalFile);
  }, [clip.hlsMasterPlaylist, clip.originalFile]);

  const changeLevel = (e) => {
    const v = Number(e.target.value);
    setSelected(v);
    if (hlsRef.current) hlsRef.current.currentLevel = v;
  };

  const autoLabel =
    selected === -1 && playing >= 0 && levels[playing] ? `Auto (${levels[playing]}p)` : 'Auto';

  return (
    <div className="player">
      <video ref={ref} controls playsInline autoPlay={autoPlay} muted={muted} loop={loop} onPlaying={() => {
        if (playbackStarted.current) return;
        playbackStarted.current = true;
        onFirstPlayback();
      }} />
      {levels.length > 1 && (
        <label className="quality">
          Quality
          <select value={selected} onChange={changeLevel}>
            <option value={-1}>{autoLabel}</option>
            {levels
              .map((h, i) => ({ h, i }))
              .reverse()
              .map(({ h, i }) => (
                <option key={i} value={i}>{h}p</option>
              ))}
          </select>
        </label>
      )}
    </div>
  );
}
