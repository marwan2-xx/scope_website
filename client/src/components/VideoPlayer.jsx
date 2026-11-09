import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { fileUrl } from '../api.js';

// Plays HLS (with a quality picker) when the clip has been transcoded, otherwise the original mp4.
export default function VideoPlayer({ clip }) {
  const ref = useRef(null);
  const hlsRef = useRef(null);
  const [levels, setLevels] = useState([]);
  const [level, setLevel] = useState(-1); // -1 = auto

  useEffect(() => {
    const video = ref.current;
    setLevels([]);
    if (clip.hlsMasterPlaylist && Hls.isSupported()) {
      const hls = new Hls();
      hlsRef.current = hls;
      hls.loadSource(fileUrl(clip.hlsMasterPlaylist));
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_, d) => setLevels(d.levels.map((l) => l.height)));
      return () => { hls.destroy(); hlsRef.current = null; };
    }
    video.src = fileUrl(clip.hlsMasterPlaylist || clip.originalFile);
  }, [clip.hlsMasterPlaylist, clip.originalFile]);

  const changeLevel = (e) => {
    const v = Number(e.target.value);
    setLevel(v);
    if (hlsRef.current) hlsRef.current.currentLevel = v;
  };

  return (
    <div className="player">
      <video ref={ref} controls playsInline />
      {levels.length > 0 && (
        <label className="quality">
          Quality
          <select value={level} onChange={changeLevel}>
            <option value={-1}>Auto</option>
            {levels.map((h, i) => <option key={i} value={i}>{h}p</option>)}
          </select>
        </label>
      )}
    </div>
  );
}