
import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AgoraRTC from 'agora-rtc-sdk-ng';
import { io } from 'socket.io-client';
import { api, API } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Loading } from '../components/States.jsx';

// Simple Socket.IO endpoint derivation from API URL
const SOCKET_URL = API.replace('/api', '');

export default function Live() {
  const { channelName } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null); // 'publisher' or 'subscriber'
  const [joined, setJoined] = useState(false);
  const [remoteUsers, setRemoteUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [poll, setPoll] = useState({ question: 'Who is winning?', options: ['Team A', 'Team B'], votes: [0, 0] });

  const clientRef = useRef(null);
  const socketRef = useRef(null);
  const localTracksRef = useRef([]);

  useEffect(() => {
    if (!user) {
      toast.error('You must be logged in to access live streams');
      navigate('/login');
      return;
    }

    // Initialize Socket.IO
    const socket = io(SOCKET_URL);
    socketRef.current = socket;
    socket.emit('join_stream', channelName);

    socket.on('receive_chat', (msg) => {
      setMessages((prev) => [...prev, msg].slice(-50));
    });

    socket.on('poll_updated', ({ optionIndex }) => {
      setPoll((prev) => {
        const newVotes = [...prev.votes];
        newVotes[optionIndex] += 1;
        return { ...prev, votes: newVotes };
      });
    });

    // Initialize Agora
    const initAgora = async () => {
      try {
        // Ask if host or viewer (simple simulation for demo)
        const isHost = window.confirm('Do you want to start the stream as a Host? (Cancel for Viewer)');
        const currentRole = isHost ? 'publisher' : 'subscriber';
        setRole(currentRole);

        const { token, uid, appId } = await api.get(`/streams/token?channelName=${channelName}&role=${currentRole}`);
        
        const client = AgoraRTC.createClient({ mode: 'live', codec: 'vp8' });
        clientRef.current = client;
        client.setClientRole(isHost ? 'host' : 'audience');

        client.on('user-published', async (user, mediaType) => {
          await client.subscribe(user, mediaType);
          if (mediaType === 'video') {
            setRemoteUsers((prev) => [...prev.filter(u => u.uid !== user.uid), user]);
          }
          if (mediaType === 'audio') user.audioTrack.play();
        });

        client.on('user-unpublished', (user) => {
          setRemoteUsers((prev) => prev.filter((u) => u.uid !== user.uid));
        });

        await client.join(appId, channelName, token, uid);
        setJoined(true);

        if (isHost) {
          const [audioTrack, videoTrack] = await AgoraRTC.createMicrophoneAndCameraTracks();
          localTracksRef.current = [audioTrack, videoTrack];
          videoTrack.play('local-player');
          await client.publish([audioTrack, videoTrack]);
        }

        setLoading(false);
      } catch (err) {
        console.error('Agora init failed:', err);
        toast.error('Could not join the live stream');
        navigate('/');
      }
    };

    initAgora();

    return () => {
      socket.disconnect();
      if (clientRef.current) {
        clientRef.current.leave();
        localTracksRef.current.forEach(t => { t.stop(); t.close(); });
      }
    };
  }, [channelName, user]);

  const sendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    socketRef.current.emit('send_chat', { streamId: channelName, user: user.username, text: chatInput });
    setChatInput('');
  };

  const vote = (idx) => {
    socketRef.current.emit('vote_poll', { streamId: channelName, pollId: 'default', optionIndex: idx });
  };

  if (loading) return <Loading />;

  return (
    <div className="live-container">
      <div className="live-main">
        <div className="video-grid">
          {role === 'publisher' && (
            <div className="video-card">
              <div id="local-player" className="video-view"></div>
              <div className="video-label">Host (You)</div>
            </div>
          )}
          {remoteUsers.map((user) => (
            <div key={user.uid} className="video-card">
              <div id={`remote-player-${user.uid}`} className="video-view" ref={(el) => el && user.videoTrack?.play(el)}></div>
              <div className="video-label">Remote User ({user.uid})</div>
            </div>
          ))}
          {role === 'subscriber' && remoteUsers.length === 0 && (
            <div className="empty-state">Waiting for host to start streaming...</div>
          )}
        </div>

        <div className="poll-section card">
          <h3>Live Poll: {poll.question}</h3>
          <div className="poll-options">
            {poll.options.map((opt, i) => (
              <button key={i} className="btn btn-ghost" onClick={() => vote(i)}>
                {opt} ({poll.votes[i]})
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="live-sidebar">
        <div className="chat-box card">
          <div className="chat-header">Live Chat</div>
          <div className="chat-messages">
            {messages.map((m, i) => (
              <div key={i} className="chat-msg">
                <span className="chat-user">{m.user}:</span> {m.text}
              </div>
            ))}
          </div>
          <form className="chat-input-form" onSubmit={sendChat}>
            <input 
              type="text" 
              placeholder="Type a message..." 
              value={chatInput} 
              onChange={(e) => setChatInput(e.target.value)} 
            />
            <button className="btn btn-primary btn-sm">Send</button>
          </form>
        </div>
      </div>
    </div>
  );
}
