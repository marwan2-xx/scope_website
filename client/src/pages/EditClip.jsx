import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import ClipForm from '../components/ClipForm.jsx';
import VideoEdits, { emptyVideoEdits } from '../components/VideoEdits.jsx';
import { ErrorBox, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function EditClip({ returnTo }) {
  const { id } = useParams();
  return <ClipEditor key={id} id={id} returnTo={returnTo} />;
}

function ClipEditor({ id, returnTo }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [clip, setClip] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [edits, setEdits] = useState(null);
  const [appliedEdits, setAppliedEdits] = useState(null);

  useEffect(() => {
    let active = true;
    api.post(`/clips/${id}/editor-source`)
      .then(({ clip }) => {
        if (!active) return;
        setClip(clip);
        setEdits(clip.videoEdits || emptyVideoEdits);
        setAppliedEdits(clip.videoEdits || emptyVideoEdits);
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
        if (clip.editStatus === 'ready' && publishing) {
          navigate(returnTo ?? `/clips/${id}`, { replace: true });
          return;
        }
        setClip(clip);
        if (clip.editStatus === 'ready') {
          setEdits(clip.videoEdits || emptyVideoEdits);
          setAppliedEdits(clip.videoEdits || emptyVideoEdits);
        }
        if (clip.editStatus !== 'processing') return;
      } catch (error) {
        if (!active) return;
        if (error.status === 404) { setLoadError(error.message); return; }
      }
      timer = setTimeout(check, 2000);
    };
    timer = setTimeout(check, 2000);
    return () => { active = false; clearTimeout(timer); };
  }, [id, navigate, publishing, rendering, returnTo]);

  if (loadError) return <ErrorBox message={loadError} />;
  if (!clip) return <Loading label="Loading clip…" />;
  const uploaderId = typeof clip.uploader === 'string' ? clip.uploader : clip.uploader?._id;
  if (uploaderId !== user.id && user.role !== 'admin') {
    return <ErrorBox message="You can only edit your own clips." />;
  }
  const hasUnappliedEdits = JSON.stringify(edits) !== JSON.stringify(appliedEdits);
  const needsPublish = clip.status === 'draft' || clip.status === 'failed' || clip.editStatus === 'failed' ||
    JSON.stringify(appliedEdits) !== JSON.stringify(clip.videoEdits || emptyVideoEdits);

  const save = async (form) => {
    if (hasUnappliedEdits) return;
    setSaving(true);
    setSaveError('');
    try {
      const render = clip.originalFile && needsPublish;
      const { clip: updated } = await api.patch(
        `/clips/${id}`, render ? { ...form, videoEdits: appliedEdits } : form
      );
      if (render) {
        setPublishing(true);
        setClip(updated);
        setEdits(updated.videoEdits);
        setAppliedEdits(updated.videoEdits);
        toast.success('Clip queued for publishing');
      } else {
        toast.success('Clip updated');
        navigate(returnTo ?? `/clips/${id}`, { replace: true });
      }
    } catch (error) {
      setSaveError(error.message);
    } finally { setSaving(false); }
  };

  return (
      <section className="form clip-editor">
        <div className="row clip-editor-header">
        <h1>{clip.status === 'draft' ? 'Edit draft' : 'Edit clip'}</h1>
        {clip.editStatus === 'ready' && <Link to={`/clips/${id}`}>Watch published clip</Link>}
        </div>
        {rendering && <p role="status">{publishing
          ? 'Preparing playback resolutions. You can leave this page while it finishes.'
          : 'Preparing the published video for editing…'}</p>}
        {clip.editStatus === 'failed' && <div className="alert" role="alert">Rendering failed. Publish again to retry.</div>}
        {saveError && <div className="alert" role="alert">{saveError}</div>}
        <ClipForm
          initial={clip}
          onSubmit={save}
          onCancel={() => navigate(returnTo ?? (clip.status === 'draft' ? '/my-clips' : `/clips/${id}`), { replace: true })}
          busy={saving || rendering}
          submitLabel={needsPublish ? 'Publish clip' : 'Save changes'}
          submitDisabled={hasUnappliedEdits}
        >
          {(details) => clip.originalFile && !rendering ? (
            <VideoEdits key={clip.originalFile} source={clip.originalFile} edits={edits} appliedEdits={appliedEdits}
              sourceLabel={clip.status === 'ready' && !clip.videoEdits ? 'Published video' : 'Original video'}
              onChange={setEdits} onApply={setAppliedEdits} hasUnappliedEdits={hasUnappliedEdits}
              disabled={saving || rendering} details={details} />
          ) : details}
        </ClipForm>
      </section>
  );
}
