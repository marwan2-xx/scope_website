import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import ClipForm from '../components/ClipForm.jsx';
import VideoEdits, { emptyVideoEdits } from '../components/VideoEdits.jsx';
import { ErrorBox, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function EditClip() {
  const { id } = useParams();
  return <ClipEditor key={id} id={id} />;
}

function ClipEditor({ id }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [clip, setClip] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [edits, setEdits] = useState(null);

  useEffect(() => {
    let active = true;
    api.get(`/clips/${id}`)
      .then(({ clip }) => {
        if (!active) return;
        setClip(clip);
        setEdits(clip.videoEdits || emptyVideoEdits);
      })
      .catch((error) => { if (active) setLoadError(error.message); });
    return () => { active = false; };
  }, [id]);

  const rendering = clip?.editStatus === 'processing';
  useEffect(() => {
    if (!rendering) return;
    let active = true;
    let timer;
    const check = async () => {
      try {
        const { clip } = await api.get(`/clips/${id}`);
        if (!active) return;
        setClip(clip);
        if (clip.editStatus !== 'processing') return;
      } catch (error) {
        if (!active) return;
        if (error.status === 404) { setLoadError(error.message); return; }
      }
      timer = setTimeout(check, 2000);
    };
    timer = setTimeout(check, 2000);
    return () => { active = false; clearTimeout(timer); };
  }, [id, rendering]);

  if (loadError) return <ErrorBox message={loadError} />;
  if (!clip) return <Loading label="Loading clip…" />;
  if (clip.uploader?._id !== user.id && user.role !== 'admin') {
    return <ErrorBox message="You can only edit your own clips." />;
  }

  const save = async (form) => {
    setSaving(true);
    setSaveError('');
    try {
      const videoChanged = JSON.stringify(edits) !== JSON.stringify(clip.videoEdits || emptyVideoEdits);
      const render = clip.originalFile && (videoChanged || clip.editStatus === 'failed');
      const { clip: updated } = await api.patch(
        `/clips/${id}`, render ? { ...form, videoEdits: edits } : form
      );
      if (render) {
        setClip(updated);
        setEdits(updated.videoEdits);
        toast.success('Video edits queued');
      } else {
        toast.success('Clip updated');
        navigate(`/clips/${id}`, { replace: true });
      }
    } catch (error) {
      setSaveError(error.message);
    } finally { setSaving(false); }
  };

  return (
    <div className="auth-wrap">
      <section className="panel form clip-editor">
        <Link to="/my-clips">My clips</Link>
        <h1>Edit clip</h1>
        {rendering && <p role="status">Rendering your edits. You can leave this page while it finishes.</p>}
        {clip.editStatus === 'ready' && <Link to={`/clips/${id}`}>Watch rendered clip</Link>}
        {clip.editStatus === 'failed' && <div className="alert" role="alert">The edit could not be rendered. Save changes to retry.</div>}
        {saveError && <div className="alert" role="alert">{saveError}</div>}
        <ClipForm
          initial={clip}
          onSubmit={save}
          onCancel={() => navigate(`/clips/${id}`, { replace: true })}
          busy={saving || rendering}
        >
          {clip.originalFile && (
            <VideoEdits source={clip.originalFile} edits={edits} onChange={setEdits} disabled={saving || rendering} />
          )}
        </ClipForm>
      </section>
    </div>
  );
}
