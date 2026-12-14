import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { CreatorAvatar } from './Creator.jsx';

export default function LiveCreators() {
  const [creators, setCreators] = useState([]);

  useEffect(() => {
    let active = true;
    let timer;
    const refresh = async () => {
      try {
        const result = await api.get('/streams/live-creators');
        if (active) setCreators(result.creators);
      } catch {
        if (active) setCreators([]);
      } finally {
        if (active) timer = setTimeout(refresh, 15000);
      }
    };
    refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  if (!creators.length) return null;

  return (
    <section className="live-creators" aria-labelledby="live-creators-heading">
      <h2 id="live-creators-heading">Live now</h2>
      <ul className="live-creator-list">
        {creators.map((creator) => (
          <li key={creator._id}>
            <Link className="live-creator-card" to={`/live/${creator.streamId}`}>
              <CreatorAvatar creator={creator} />
              <span className="live-creator-text">
                <strong>{creator.username}</strong>
                {creator.title && <span className="muted small">{creator.title}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
