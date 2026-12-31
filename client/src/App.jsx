import { useCallback, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import useReveal from './useReveal.js';
import { ScrollToTopOnPush } from './useHistoryMemory.js';
import Navbar from './components/Navbar.jsx';
import ScopeBackdrop from './components/ScopeBackdrop.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Home from './pages/Home.jsx';
import Shorts from './pages/Shorts.jsx';
import PublicProfile from './pages/PublicProfile.jsx';
import CreatorAnalytics from './pages/CreatorAnalytics.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Watch from './pages/Watch.jsx';
import Upload from './pages/Upload.jsx';
import EditClip from './pages/EditClip.jsx';
import MyClips from './pages/MyClips.jsx';
import Live from './pages/Live.jsx';
import NotFound from './pages/NotFound.jsx';
import ProfileSettings from './pages/ProfileSettings.jsx';

export default function App() {
  const { pathname } = useLocation();
  const page = useReveal(pathname);
  const [liveStatusRevision, setLiveStatusRevision] = useState(0);
  const refreshLiveStatus = useCallback(() => setLiveStatusRevision((revision) => revision + 1), []);
  return (
    <>
      <ScrollToTopOnPush />
      <ScopeBackdrop />
      <Navbar liveStatusRevision={liveStatusRevision} />
      <main className="container" ref={page}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shorts" element={<Shorts />} />
          <Route path="/users/:id" element={<PublicProfile />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/clips/:id" element={<Watch />} />
          <Route path="/clips/:id/edit" element={<ProtectedRoute><EditClip /></ProtectedRoute>} />
          <Route path="/live" element={<ProtectedRoute><Live onBroadcastChange={refreshLiveStatus} /></ProtectedRoute>} />
          <Route path="/live/:streamId" element={<ProtectedRoute><Live onBroadcastChange={refreshLiveStatus} /></ProtectedRoute>} />
          <Route path="/upload" element={<ProtectedRoute><Upload /></ProtectedRoute>} />
          <Route path="/my-clips" element={<ProtectedRoute><MyClips /></ProtectedRoute>} />
          <Route path="/moderation" element={<ProtectedRoute role="admin"><MyClips key="moderation" moderation /></ProtectedRoute>} />
          <Route path="/moderation/clips/:id/edit" element={<ProtectedRoute role="admin"><EditClip returnTo="/moderation" /></ProtectedRoute>} />
          <Route path="/creator/analytics" element={<ProtectedRoute><CreatorAnalytics /></ProtectedRoute>} />
          <Route path="/profile/edit" element={<ProtectedRoute><ProfileSettings key="profile" /></ProtectedRoute>} />
          <Route path="/profile/preferences" element={<ProtectedRoute><ProfileSettings key="preferences" preferences /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  );
}
