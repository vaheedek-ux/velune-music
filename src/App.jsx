import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Search, Home, Compass, Library, Heart, Plus, Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, MoreHorizontal, Music2, ListMusic, Upload, X, Shuffle, Repeat2, ChevronDown, Headphones, Disc3, Clock3, LogOut, UserRound } from 'lucide-react';
import { supabase } from './supabase';

const demoTracks = [
  { id:'demo-1', title:'Midnight City', artist:'M83', album:'Hurry Up, We’re Dreaming', duration:'4:03', cover:'linear-gradient(135deg,#382c75,#e06c8c)', audio:'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', genre:'Electronic' },
  { id:'demo-2', title:'Weightless', artist:'Ambient Radio', album:'Slow Motion', duration:'5:12', cover:'linear-gradient(135deg,#154b58,#7ab8a5)', audio:'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', genre:'Chill' },
  { id:'demo-3', title:'Golden Hour', artist:'JVKE', album:'this is what ____ feels like', duration:'3:29', cover:'linear-gradient(135deg,#a84e27,#f4b65c)', audio:'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3', genre:'Pop' },
  { id:'demo-4', title:'Night Drive', artist:'VYBE Radio', album:'After Hours', duration:'4:46', cover:'linear-gradient(135deg,#17234f,#5d8acb)', audio:'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3', genre:'Electronic' },
  { id:'demo-5', title:'Bloom', artist:'The Paper Kites', album:'twelvefour', duration:'3:31', cover:'linear-gradient(135deg,#31513d,#b2a16a)', audio:'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3', genre:'Indie' },
  { id:'demo-6', title:'Ocean Eyes', artist:'Billie Eilish', album:'dont smile at me', duration:'3:20', cover:'linear-gradient(135deg,#174e70,#85b9c8)', audio:'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3', genre:'Chill' }
];

const initialPlaylists = [
  { id:'made-for-you', name:'Made for you', subtitle:'Your personal mix', color:'linear-gradient(135deg,#6d4aff,#d58aff)', icon:'✦' },
  { id:'late-night', name:'Late Night', subtitle:'For the quiet hours', color:'linear-gradient(135deg,#17244f,#7c83d9)', icon:'☾' },
  { id:'focus-flow', name:'Focus Flow', subtitle:'Stay in your zone', color:'linear-gradient(135deg,#15564d,#7cc9aa)', icon:'◉' },
  { id:'good-energy', name:'Good Energy', subtitle:'A little more sunshine', color:'linear-gradient(135deg,#a84e27,#f4bd69)', icon:'☀' }
];

function readStored(key, fallback) {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');
}

export default function App() {
  const [tracks, setTracks] = useState(() => readStored('velune-tracks', demoTracks));
  const [favorites, setFavorites] = useState(() => readStored('velune-favorites', []));
  const [playlists, setPlaylists] = useState(() => readStored('velune-playlists', initialPlaylists));
  const [activePlaylist, setActivePlaylist] = useState('all');
  const [current, setCurrent] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [recentTracks, setRecentTracks] = useState(() => readStored('velune-recent', []));
  const [playing, setPlaying] = useState(false);
  const [query, setQuery] = useState('');
  const [youtubeResults, setYoutubeResults] = useState([]);
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [youtubeError, setYoutubeError] = useState('');
  const [youtubeVideo, setYoutubeVideo] = useState(null);
  const [tab, setTab] = useState('Home');
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.75);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [toast, setToast] = useState('');
  const audioRef = useRef(null);
  const uploadRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('velune-tracks', JSON.stringify(tracks.filter(t => !t.localFile)));
  }, [tracks]);

  useEffect(() => {
    let cancelled = false;
    async function loadSharedMusic() {
      const { data, error } = await supabase
        .from('music_tracks')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const sharedTracks = (data || []).map(track => {
        const { data: publicData } = supabase.storage
          .from('velune-music')
          .getPublicUrl(track.storage_path);
        return {
          id: 'cloud-' + track.id,
          cloudId: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          duration: track.duration || '—',
          cover: track.cover,
          genre: track.genre || 'Community',
          audio: publicData.publicUrl,
          localFile: true,
          cloudFile: true
        };
      });
      if (!cancelled) {
        setTracks(old => [...sharedTracks, ...old.filter(t => !t.cloudFile && !t.localFile)]);
      }
    }
    loadSharedMusic().catch(error => {
      console.error('Shared music load failed:', error);
      if (!cancelled) notify('Could not load the shared music library.');
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => { localStorage.setItem('velune-favorites', JSON.stringify(favorites)); }, [favorites]);
  useEffect(() => { localStorage.setItem('velune-recent', JSON.stringify(recentTracks)); }, [recentTracks]);

  useEffect(() => {
    let alive = true;
    const loadAccountState = async (user) => {
      if (!user) { if (alive) setAuthReady(true); return; }
      const { data, error } = await supabase.from('user_music_state').select('favorites, playlists, recent').eq('user_id', user.id).maybeSingle();
      if (!alive) return;
      if (error) { console.error('Account library load failed:', error); notify('Could not sync your account library.'); }
      else if (data) {
        setFavorites(Array.isArray(data.favorites) ? data.favorites : []);
        setPlaylists(Array.isArray(data.playlists) && data.playlists.length ? data.playlists : initialPlaylists);
        setRecentTracks(Array.isArray(data.recent) ? data.recent : []);
      }
      setAuthReady(true);
    };
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const user = data.session?.user || null;
      setAuthUser(user);
      loadAccountState(user);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user || null;
      setAuthUser(user);
      if (!user) { setAuthReady(true); }
      else { setAuthReady(false); window.setTimeout(() => loadAccountState(user), 0); }
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!authUser || !authReady) return;
    const timer = window.setTimeout(async () => {
      const { error } = await supabase.from('user_music_state').upsert({
        user_id: authUser.id, favorites, playlists, recent: recentTracks, updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' });
      if (error) console.error('Account library sync failed:', error);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [authUser, authReady, favorites, playlists, recentTracks]);

  useEffect(() => {
    if (tab !== 'Search' || query.trim().length < 2) {
      setYoutubeResults([]); setYoutubeError(''); setYoutubeLoading(false); return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setYoutubeLoading(true); setYoutubeError('');
      try {
        const response = await fetch('/api/youtube-search?q=' + encodeURIComponent(query.trim()), { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'YouTube search failed.');
        setYoutubeResults(data.items || []);
      } catch (error) {
        if (error.name !== 'AbortError') setYoutubeError(error.message || 'Could not search YouTube.');
      } finally { if (!controller.signal.aborted) setYoutubeLoading(false); }
    }, 550);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, tab]);
  useEffect(() => { localStorage.setItem('velune-playlists', JSON.stringify(playlists)); }, [playlists]);

  const visibleTracks = useMemo(() => {
    let list = tracks;
    if (tab === 'Liked Songs') list = tracks.filter(t => favorites.includes(t.id));
    else if (tab === 'Recently Played') list = recentTracks;
    else if (activePlaylist !== 'all') {
      if (activePlaylist === 'liked') list = tracks.filter(t => favorites.includes(t.id));
      else list = tracks.filter(t => (t.playlists || []).includes(activePlaylist));
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(t => (t.title+' '+t.artist+' '+t.album+' '+(t.genre||'')).toLowerCase().includes(q));
    }
    return list;
  }, [tracks, favorites, recentTracks, activePlaylist, query, tab]);

  const playTrack = (track) => {
    if (!track) return;
    if (current?.id === track.id) { setPlaying(true); return; }
    setCurrent(track); setPlaying(true); setProgress(0);
    setRecentTracks(old => [track, ...old.filter(item => item.id !== track.id)].slice(0, 12));
  };
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    audio.src = current.audio;
    audio.volume = muted ? 0 : volume;
    if (playing) audio.play().catch(() => { setPlaying(false); notify('Could not play this track. Try another song.'); });
  }, [current]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
    if (playing && current) audio.play().catch(() => setPlaying(false));
    else audio.pause();
  }, [playing, volume, muted]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const update = () => setProgress(audio.currentTime || 0);
    const loaded = () => setDuration(audio.duration || 0);
    const ended = () => {
      if (repeat) { audio.currentTime = 0; audio.play(); }
      else nextTrack();
    };
    audio.addEventListener('timeupdate', update);
    audio.addEventListener('loadedmetadata', loaded);
    audio.addEventListener('ended', ended);
    return () => { audio.removeEventListener('timeupdate', update); audio.removeEventListener('loadedmetadata', loaded); audio.removeEventListener('ended', ended); };
  }, [current, repeat, visibleTracks, shuffle]);

  function notify(message) { setToast(message); window.clearTimeout(window.__vybeToast); window.__vybeToast = window.setTimeout(() => setToast(''), 2400); }
  function nextTrack() {
    if (!visibleTracks.length) return;
    const index = visibleTracks.findIndex(t => t.id === current?.id);
    const next = shuffle ? visibleTracks[Math.floor(Math.random()*visibleTracks.length)] : visibleTracks[(index+1+visibleTracks.length)%visibleTracks.length];
    playTrack(next);
  }
  function previousTrack() {
    if (!visibleTracks.length) return;
    if (progress > 3 && audioRef.current) { audioRef.current.currentTime = 0; return; }
    const index = visibleTracks.findIndex(t => t.id === current?.id);
    playTrack(visibleTracks[(index-1+visibleTracks.length)%visibleTracks.length]);
  }
  function toggleFavorite(id) {
    setFavorites(old => old.includes(id) ? old.filter(x => x !== id) : [...old,id]);
  }
  async function uploadFiles(event) {
    const files = Array.from(event.target.files || []).filter(file => file.type.startsWith('audio/'));
    if (!files.length) {
      notify('Please choose audio files such as MP3 or WAV.');
      event.target.value = '';
      return;
    }
    try {
      const additions = [];
      for (const [i, file] of files.entries()) {
        const id = typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : 'track-' + Date.now() + '-' + i;
        const extension = (file.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
        const storagePath = id + '.' + extension;
        const title = file.name.replace(/\.[^.]+$/, '');
        const cover = [
          'linear-gradient(135deg,#6545a8,#d58aff)',
          'linear-gradient(135deg,#15564d,#7cc9aa)',
          'linear-gradient(135deg,#a84e27,#f4bd69)'
        ][i % 3];

        const { error: uploadError } = await supabase.storage
          .from('velune-music')
          .upload(storagePath, file, {
            contentType: file.type || 'audio/mpeg',
            cacheControl: '3600',
            upsert: false
          });
        if (uploadError) throw uploadError;

        const { error: insertError } = await supabase.from('music_tracks').insert({
          id,
          title,
          artist: 'VYBE community',
          album: 'Community uploads',
          duration: '—',
          cover,
          genre: 'Community',
          storage_path: storagePath
        });
        if (insertError) {
          await supabase.storage.from('velune-music').remove([storagePath]);
          throw insertError;
        }

        const { data: publicData } = supabase.storage
          .from('velune-music')
          .getPublicUrl(storagePath);
        additions.push({
          id: 'cloud-' + id,
          cloudId: id,
          title,
          artist: 'VYBE community',
          album: 'Community uploads',
          duration: '—',
          cover,
          genre: 'Community',
          audio: publicData.publicUrl,
          localFile: true,
          cloudFile: true
        });
      }
      setTracks(old => [...additions, ...old.filter(t => !t.cloudFile)]);
      setActivePlaylist('all');
      setTab('Home');
      notify(additions.length + ' song(s) uploaded to the shared library');
    } catch (error) {
      console.error('Cloud music upload failed:', error);
      notify(error.message || 'Could not upload music. Please try again.');
    }
    event.target.value = '';
  }
  async function submitAuth(event) {
    event.preventDefault();
    if (!authEmail.trim() || authPassword.length < 6) { notify('Enter a valid email and a password with at least 6 characters.'); return; }
    setAuthBusy(true);
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword });
        if (error) throw error;
        if (data.session) { setAuthOpen(false); notify('Welcome to VYBE MUSIC!'); }
        else notify('Check your email to confirm your account, then sign in.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
        if (error) throw error;
        setAuthOpen(false); setAuthPassword(''); notify('Signed in successfully.');
      }
    } catch (error) { notify(error.message || 'Authentication failed.'); }
    finally { setAuthBusy(false); }
  }
  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) notify(error.message); else { setFavorites([]); setPlaylists(initialPlaylists); setRecentTracks([]); notify('Signed out.'); }
  }

  function createPlaylist(event) {
    event.preventDefault();
    if (!playlistName.trim()) return;
    const item = { id:'playlist-'+Date.now(), name:playlistName.trim(), subtitle:'Your playlist', color:'linear-gradient(135deg,#5940a8,#d58aff)', icon:'♫' };
    setPlaylists(old => [...old,item]); setPlaylistName(''); setShowCreate(false); setActivePlaylist(item.id); notify('Playlist created');
  }
  function addToPlaylist(track, playlistId) {
    setTracks(old => old.map(t => t.id === track.id ? {...t, playlists:[...new Set([...(t.playlists||[]),playlistId])]} : t));
    notify('Added to playlist');
  }
  const activeTitle = tab === 'Liked Songs' ? 'Liked Songs' : tab === 'Recently Played' ? 'Recently Played' : activePlaylist === 'all' ? (tab === 'Search' ? 'Search results' : 'Your sound, your space.') : playlists.find(p=>p.id===activePlaylist)?.name || 'Your music';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={e=>{e.preventDefault();setTab('Home');setActivePlaylist('all')}}><span className="brand-mark"><AudioLines size={21}/></span><span>VYBE<span className="brand-dot">.</span> MUSIC</span></a>
        <div className="side-label">MENU</div>
        <nav className="nav-list">
          <button className={tab==='Home'?'nav-item active':'nav-item'} onClick={()=>{setTab('Home');setActivePlaylist('all')}}><Home size={19}/>Home</button>
          <button className={tab==='Search'?'nav-item active':'nav-item'} onClick={()=>setTab('Search')}><Compass size={19}/>Discover</button>
          <button className={tab==='Your Library'?'nav-item active':'nav-item'} onClick={()=>{setTab('Your Library');setActivePlaylist('all')}}><Library size={19}/>Your Library</button>
        </nav>
        <div className="side-divider"/>
        <div className="side-heading"><span>YOUR COLLECTION</span><button className="icon-button tiny" onClick={()=>setShowCreate(true)} title="Create playlist"><Plus size={17}/></button></div>
        <button className="collection-link" onClick={()=>{setTab('Liked Songs');setActivePlaylist('liked')}}><span className="liked-icon"><Heart size={15} fill="currentColor"/></span><span>Liked Songs</span></button>
        <button className="collection-link" onClick={()=>{setTab('Recently Played');setActivePlaylist('all')}}><span className="liked-icon recent-icon"><Clock3 size={15}/></span><span>Recently Played</span></button>
        <div className="playlist-nav">{playlists.map(p=><button key={p.id} className={activePlaylist===p.id?'playlist-link selected':'playlist-link'} onClick={()=>{setActivePlaylist(p.id);setTab('Your Library')}}>{p.name}</button>)}</div>
        <div className="sidebar-bottom"><div className="mini-note"><Headphones size={17}/><span>Made for the moments<br/>that matter.</span></div><span className="side-version">VYBE MUSIC · 2026</span></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="search-wrap"><Search size={18}/><input value={query} onChange={e=>{setQuery(e.target.value);if(e.target.value)setTab('Search')}} placeholder="Search songs, artists, albums..." aria-label="Search music"/>{query && <button className="clear-search" onClick={()=>setQuery('')}><X size={15}/></button>}<kbd>⌘ K</kbd></div>
          <div className="top-actions"><span className="premium-tag"><span/>YOUR PERSONAL SOUNDTRACK</span>{authUser ? <button className="avatar" title={authUser.email || 'Account'} onClick={signOut}><LogOut size={15}/></button> : <button className="account-button" onClick={()=>{setAuthMode('signin');setAuthOpen(true)}}><UserRound size={15}/> Sign in</button>}</div>
        </header>

        <div className="content-scroll">
          {tab==='Home' && activePlaylist==='all' && !query && <section className="hero-banner">
            <div className="hero-orb orb-one"/><div className="hero-orb orb-two"/>
            <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/> THE SOUND OF NOW</div><h1>Find your<br/><em>frequency.</em></h1><p>A little escape. A new discovery. The perfect soundtrack to your day.</p><button className="primary-button" onClick={()=>playTrack(tracks[0])}><Play size={16} fill="currentColor"/> Start listening</button></div>
            <div className="hero-art"><div className="hero-disc"><div className="disc-inner"><AudioLines size={43}/></div></div><div className="floating-label">NOW PLAYING<br/><b>YOUR NEXT FAVOURITE</b></div></div>
            <div className="hero-index">01 <span>/</span> 04</div>
          </section>}

          <section className="section-block">
            <div className="section-head"><div><div className="eyebrow">{tab==='Search'?'EXPLORE YOUR SOUND':tab==='Liked Songs'?'YOUR FAVOURITES':'CURATED FOR YOU'}</div><h2>{activeTitle}</h2></div>{tab==='Home' && <button className="text-link" onClick={()=>setTab('Your Library')}>View library <span>↗</span></button>}</div>
            {tab==='Home' && activePlaylist==='all' && !query && <div className="mood-row"><button className="mood-chip selected" onClick={()=>setQuery('')}>For you</button><button className="mood-chip" onClick={()=>setQuery('Electronic')}>Electronic</button><button className="mood-chip" onClick={()=>setQuery('Chill')}>Chill</button><button className="mood-chip" onClick={()=>setQuery('Pop')}>Pop</button><button className="mood-chip" onClick={()=>setQuery('Indie')}>Indie</button></div>}
            {tab==='Home' && activePlaylist==='all' && !query && <div className="playlist-grid">{playlists.slice(0,4).map((p,i)=><button className="feature-card" key={p.id} onClick={()=>{setActivePlaylist(p.id);setTab('Your Library')}}><span className="feature-art" style={{background:p.color}}><span>{p.icon}</span><i>{String(i+1).padStart(2,'0')}</i></span><span className="feature-info"><b>{p.name}</b><small>{p.subtitle}</small></span><span className="feature-play"><Play size={16} fill="currentColor"/></span></button>)}</div>}
            {tab === 'Search' && query.trim().length >= 2 && <section className="youtube-search-section">
              <div className="youtube-section-title"><span>YOUTUBE RESULTS</span><small>Search videos from YouTube</small></div>
              {youtubeLoading && <p className="youtube-status">Searching YouTube…</p>}
              {youtubeError && <p className="youtube-status youtube-error">{youtubeError}</p>}
              {!youtubeLoading && !youtubeError && youtubeResults.length === 0 && <p className="youtube-status">No YouTube results yet. Try another search.</p>}
              <div className="youtube-results">
                {youtubeResults.map(video => <button className="youtube-result" key={video.id} onClick={() => { setYoutubeVideo(video); setPlaying(false); }}>
                  <img src={video.thumbnail} alt="" loading="lazy"/>
                  <span className="youtube-result-meta"><b>{video.title}</b><small>{video.channelTitle}</small></span>
                  <span className="youtube-result-play"><Play size={16} fill="currentColor"/></span>
                </button>)}
              </div>
              {youtubeVideo && <div className="youtube-player-panel">
                <div className="youtube-playing-label">NOW PLAYING ON YOUTUBE <button onClick={() => setYoutubeVideo(null)} aria-label="Close YouTube player"><X size={16}/></button></div>
                <div className="youtube-embed"><iframe src={'https://www.youtube-nocookie.com/embed/' + youtubeVideo.id + '?autoplay=1&rel=0'} title={youtubeVideo.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>
                <b className="youtube-video-title">{youtubeVideo.title}</b>
              </div>}
            </section>}
            <div className="track-heading"><span>TRACK</span><span>ALBUM</span><span>TIME</span><span/></div>
            <div className="track-list">
              {visibleTracks.length ? visibleTracks.map((track,index)=><div className={current?.id===track.id?'track-row current-track':'track-row'} key={track.id}>
                <button className="track-main" onClick={()=>playTrack(track)}><span className="track-number">{current?.id===track.id && playing ? <AudioLines size={16}/> : String(index+1).padStart(2,'0')}</span><span className="track-cover" style={{background:track.cover}}><Music2 size={19}/></span><span className="track-meta"><b>{track.title}</b><small>{track.artist}</small></span></button>
                <span className="track-album">{track.album}</span><span className="track-duration">{track.duration}</span>
                <div className="track-actions"><button className={favorites.includes(track.id)?'icon-button liked':'icon-button'} onClick={()=>toggleFavorite(track.id)} title="Like song"><Heart size={16} fill={favorites.includes(track.id)?'currentColor':'none'}/></button><div className="more-wrap"><button className="icon-button" title="More options" onClick={()=>{const target=prompt('Add to playlist:\n'+playlists.map((p,i)=>(i+1)+'. '+p.name).join('\n')+'\nEnter playlist number');const n=Number(target)-1;if(target && playlists[n])addToPlaylist(track,playlists[n].id)}}><MoreHorizontal size={18}/></button></div></div>
              </div>) : <div className="empty-state"><div className="empty-icon"><Disc3 size={30}/></div><h3>No tracks here yet</h3><p>Upload your own music to start building your sound.</p><button className="outline-button" onClick={()=>uploadRef.current?.click()}><Upload size={15}/> Upload music</button></div>}
            </div>
          </section>

          <section className="upload-strip"><div className="upload-icon"><Upload size={20}/></div><div><b>Bring your music into the mix</b><p>Upload MP3, WAV, or other audio files from your device.</p></div><button className="outline-button" onClick={()=>uploadRef.current?.click()}>Add music <Plus size={15}/></button></section>
          <footer className="footer"><span>© 2026 VYBE MUSIC</span><span>MADE FOR THE LOVE OF SOUND <span className="footer-heart">♥</span></span></footer>
        </div>
      </main>

      <footer className="player-bar">
        <div className="now-playing">{current ? <><div className="player-cover" style={{background:current.cover}}><Music2 size={19}/></div><div className="player-track"><b>{current.title}</b><small>{current.artist}</small></div><button className={favorites.includes(current.id)?'icon-button liked':'icon-button'} onClick={()=>toggleFavorite(current.id)}><Heart size={16} fill={favorites.includes(current.id)?'currentColor':'none'}/></button></> : <><div className="player-cover idle"><AudioLines size={19}/></div><div className="player-track"><b>Nothing playing</b><small>Choose a track to begin</small></div></>}</div>
        <div className="player-center"><div className="player-controls"><button className={shuffle?'control-button toggled':'control-button'} onClick={()=>setShuffle(!shuffle)} title="Shuffle"><Shuffle size={16}/></button><button className="control-button" onClick={previousTrack} title="Previous"><SkipBack size={19} fill="currentColor"/></button><button className="play-button" onClick={()=>current?setPlaying(!playing):playTrack(tracks[0])} title={playing?'Pause':'Play'}>{playing?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}</button><button className="control-button" onClick={nextTrack} title="Next"><SkipForward size={19} fill="currentColor"/></button><button className={repeat?'control-button toggled':'control-button'} onClick={()=>setRepeat(!repeat)} title="Repeat"><Repeat2 size={16}/></button></div><div className="progress-row"><span>{formatTime(progress)}</span><input type="range" min="0" max={duration||100} value={Math.min(progress,duration||100)} onChange={e=>{if(audioRef.current){audioRef.current.currentTime=Number(e.target.value);setProgress(Number(e.target.value))}}} className="progress-slider"/><span>{duration?formatTime(duration):'0:00'}</span></div></div>
        <div className="player-extra"><ListMusic size={17}/><button className="volume-button" onClick={()=>setMuted(!muted)}>{muted||volume===0?<VolumeX size={18}/>:<Volume2 size={18}/>}</button><input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={muted?0:volume} onChange={e=>{setVolume(Number(e.target.value));setMuted(false)}} className="volume-slider"/></div>
      </footer>
      <audio ref={audioRef} preload="metadata"/>
      <input ref={uploadRef} type="file" accept="audio/*" multiple hidden onChange={uploadFiles}/>
      {authOpen && <div className="modal-backdrop" onClick={()=>setAuthOpen(false)}><form className="create-modal auth-modal" onSubmit={submitAuth} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setAuthOpen(false)}><X size={18}/></button><div className="eyebrow">YOUR MUSIC. YOUR WORLD.</div><h2>{authMode==='signup'?'Create your account':'Welcome back'}</h2><p>Save your favourites and playlists across all your devices.</p><input type="email" autoComplete="email" required value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="Email address"/><input type="password" autoComplete={authMode==='signup'?'new-password':'current-password'} required minLength={6} value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="Password" style={{marginTop:10}}/><button className="primary-button modal-submit" type="submit" disabled={authBusy}>{authBusy?'Please wait…':authMode==='signup'?'Create account':'Sign in'}</button><button type="button" className="auth-switch" onClick={()=>setAuthMode(authMode==='signup'?'signin':'signup')}>{authMode==='signup'?'Already have an account? Sign in':'New to VYBE? Create an account'}</button></form></div>}
      {showCreate && <div className="modal-backdrop" onClick={()=>setShowCreate(false)}><form className="create-modal" onSubmit={createPlaylist} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setShowCreate(false)}><X size={18}/></button><div className="eyebrow">MAKE IT YOURS</div><h2>Create a playlist</h2><p>Give your collection a name.</p><input autoFocus value={playlistName} onChange={e=>setPlaylistName(e.target.value)} placeholder="e.g. Sunday mornings" maxLength={32}/><button className="primary-button modal-submit" type="submit">Create playlist <Plus size={16}/></button></form></div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}