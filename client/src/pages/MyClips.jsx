import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import ClipCard from '../components/ClipCard.jsx';
import { Loading, ErrorBox, Empty } from '../components/States.jsx';

export default function MyClips() {
  const toast = useToast();
  const [clips, setClips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setClips((await api.get('/clips/mine')).clips); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const remove = async (clip) => {
    if (!window.confirm(`Delete "${clip.title}"? This removes the video and its comments.`)) return;
    try {
      await api.del(`/clips/${clip._id}`);
      setClips(clips.filter((c) => c._id !== clip._id));
      toast.success('Clip deleted');
    } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div className="row between">
        <h1>My clips</h1>
        <Link to="/upload" className="btn btn-primary">Upload clip</Link>
      </div>
      {loading && <Loading />}
      {error && <ErrorBox message={error} onRetry={load} />}
      {!loading && !error && clips.length === 0 && (
        <Empty title="You have not uploaded anything yet">
          <Link to="/upload" className="btn btn-primary">Upload your first clip</Link>
        </Empty>
      )}
      <div className="grid">
        {clips.map((c) => (
          <ClipCard key={c._id} clip={c}>
            <div className="row">
              <Link className="btn btn-ghost btn-sm" to={`/clips/${c._id}/edit`}>Edit</Link>
              <button className="btn btn-danger btn-sm" onClick={() => remove(c)}>Delete</button>
            </div>
          </ClipCard>
        ))}
      </div>

    </>
  );
}
