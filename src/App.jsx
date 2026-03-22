import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const AuthCtx = createContext(null);
const useAuth = () => useContext(AuthCtx);

function useApi() {
  const { session } = useAuth();
  return useCallback(async (path, opts = {}) => {
    const r = await fetch(`/api${path}`, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token}`,
        ...opts.headers
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || "Request failed");
    return data;
  }, [session]);
}

function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId) => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('*, team:teams(*)')
        .eq('id', userId)
        .single();
      setProfile(data);
    } catch (err) {
      console.error('Error loading profile:', err);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) loadProfile(session.user.id);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) loadProfile(session.user.id);
      else setProfile(null);
    });

    return () => subscription.unsubscribe();
  }, [loadProfile]);

  const logout = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthCtx.Provider value={{ session, profile, loading, logout, loadProfile }}>
      {children}
    </AuthCtx.Provider>
  );
}

function AuthPage() {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [teamMode, setTeamMode] = useState('solo');
  const [teamName, setTeamName] = useState('');
  const [teamToken, setTeamToken] = useState('');
  const [country, setCountry] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { username } }
      });
      if (error) throw error;

      if (data.session && teamMode !== 'solo') {
        const token = data.session.access_token;
        const body = teamMode === 'create'
          ? { action: 'create', team_name: teamName, country }
          : { action: 'join', team_token: teamToken };

        await fetch('/api/profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(body)
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div style={{ width: '100%', maxWidth: '420px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '32px' }}>
        <h1 style={{ fontSize: '32px', fontWeight: '700', marginBottom: '8px', color: 'var(--accent)', textAlign: 'center' }}>
          CHAKRAVYUHA
        </h1>
        <p style={{ color: 'var(--muted)', textAlign: 'center', marginBottom: '24px' }}>
          {mode === 'login' ? 'Sign in to continue' : 'Create your account'}
        </p>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
          <button
            onClick={() => setMode('login')}
            style={{
              flex: 1,
              padding: '10px',
              background: mode === 'login' ? 'var(--accent)' : 'transparent',
              color: mode === 'login' ? '#000' : 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: '600'
            }}
          >
            Login
          </button>
          <button
            onClick={() => setMode('register')}
            style={{
              flex: 1,
              padding: '10px',
              background: mode === 'register' ? 'var(--accent)' : 'transparent',
              color: mode === 'register' ? '#000' : 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: '600'
            }}
          >
            Register
          </button>
        </div>

        <form onSubmit={mode === 'login' ? handleLogin : handleRegister}>
          {mode === 'register' && (
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              style={{
                width: '100%',
                padding: '12px',
                marginBottom: '12px',
                background: 'var(--bg3)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                color: 'var(--text)',
                fontSize: '14px'
              }}
            />
          )}
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{
              width: '100%',
              padding: '12px',
              marginBottom: '12px',
              background: 'var(--bg3)',
              border: '1px solid var(--border)',
              borderRadius: '4px',
              color: 'var(--text)',
              fontSize: '14px'
            }}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{
              width: '100%',
              padding: '12px',
              marginBottom: '16px',
              background: 'var(--bg3)',
              border: '1px solid var(--border)',
              borderRadius: '4px',
              color: 'var(--text)',
              fontSize: '14px'
            }}
          />

          {mode === 'register' && (
            <>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--muted)', fontSize: '14px' }}>
                  Team Mode
                </label>
                <select
                  value={teamMode}
                  onChange={(e) => setTeamMode(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    background: 'var(--bg3)',
                    border: '1px solid var(--border)',
                    borderRadius: '4px',
                    color: 'var(--text)',
                    fontSize: '14px'
                  }}
                >
                  <option value="solo">Solo Player</option>
                  <option value="create">Create Team</option>
                  <option value="join">Join Team</option>
                </select>
              </div>

              {teamMode === 'create' && (
                <>
                  <input
                    type="text"
                    placeholder="Team Name"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '12px',
                      marginBottom: '12px',
                      background: 'var(--bg3)',
                      border: '1px solid var(--border)',
                      borderRadius: '4px',
                      color: 'var(--text)',
                      fontSize: '14px'
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Country (optional)"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px',
                      marginBottom: '12px',
                      background: 'var(--bg3)',
                      border: '1px solid var(--border)',
                      borderRadius: '4px',
                      color: 'var(--text)',
                      fontSize: '14px'
                    }}
                  />
                </>
              )}

              {teamMode === 'join' && (
                <input
                  type="text"
                  placeholder="Team Token"
                  value={teamToken}
                  onChange={(e) => setTeamToken(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '12px',
                    marginBottom: '12px',
                    background: 'var(--bg3)',
                    border: '1px solid var(--border)',
                    borderRadius: '4px',
                    color: 'var(--text)',
                    fontSize: '14px'
                  }}
                />
              )}
            </>
          )}

          {error && (
            <div style={{ padding: '12px', marginBottom: '16px', background: 'rgba(255, 68, 102, 0.1)', border: '1px solid var(--red)', borderRadius: '4px', color: 'var(--red)', fontSize: '14px' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '12px',
              background: 'var(--accent)',
              color: '#000',
              border: 'none',
              borderRadius: '4px',
              fontSize: '16px',
              fontWeight: '700',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1
            }}
          >
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

function Nav({ page, setPage }) {
  const { profile, logout } = useAuth();

  return (
    <nav style={{ position: 'sticky', top: 0, zIndex: 100, background: 'var(--bg2)', borderBottom: '1px solid var(--border)', padding: '16px 24px' }}>
      <div style={{ maxWidth: '1400px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
          <h1 style={{ fontSize: '24px', fontWeight: '700', color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
            CHAKRAVYUHA
          </h1>
          <div style={{ display: 'flex', gap: '16px' }}>
            <button
              onClick={() => setPage('challenges')}
              style={{
                padding: '8px 16px',
                background: page === 'challenges' ? 'var(--accent)' : 'transparent',
                color: page === 'challenges' ? '#000' : 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '600'
              }}
            >
              Challenges
            </button>
            <button
              onClick={() => setPage('scoreboard')}
              style={{
                padding: '8px 16px',
                background: page === 'scoreboard' ? 'var(--accent)' : 'transparent',
                color: page === 'scoreboard' ? '#000' : 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '600'
              }}
            >
              Scoreboard
            </button>
            {profile?.role === 'admin' && (
              <button
                onClick={() => setPage('admin')}
                style={{
                  padding: '8px 16px',
                  background: page === 'admin' ? 'var(--accent)' : 'transparent',
                  color: page === 'admin' ? '#000' : 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: '600'
                }}
              >
                Admin
              </button>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '14px', color: 'var(--text)', fontWeight: '600' }}>
              {profile?.username}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--muted)', fontFamily: 'var(--mono)' }}>
              {profile?.score || 0} pts
            </div>
          </div>
          <button
            onClick={logout}
            style={{
              padding: '8px 16px',
              background: 'transparent',
              color: 'var(--red)',
              border: '1px solid var(--red)',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: '600'
            }}
          >
            Logout
          </button>
        </div>
      </div>
    </nav>
  );
}

function ChallengesPage() {
  const [challenges, setChallenges] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [selectedChallenge, setSelectedChallenge] = useState(null);
  const [loading, setLoading] = useState(true);
  const api = useApi();
  const { loadProfile } = useAuth();

  useEffect(() => {
    loadChallenges();
  }, []);

  const loadChallenges = async () => {
    try {
      const data = await api('/challenges');
      setChallenges(data);
      
      const uniqueCategories = [...new Set(data.map(c => c.category))];
      setCategories(uniqueCategories);
    } catch (err) {
      console.error('Error loading challenges:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSolve = (challengeId) => {
    setChallenges(cs => cs.map(c => c.id === challengeId ? { ...c, solved: true } : c));
    loadProfile();
  };

  const filteredChallenges = challenges.filter(c => {
    if (selectedCategory !== 'all' && c.category?.name !== selectedCategory) return false;
    if (selectedDifficulty !== 'all' && c.difficulty !== selectedDifficulty) return false;
    return true;
  });

  const groupedChallenges = filteredChallenges.reduce((acc, ch) => {
    const catName = ch.category?.name || 'Uncategorized';
    if (!acc[catName]) acc[catName] = [];
    acc[catName].push(ch);
    return acc;
  }, {});

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>Loading challenges...</div>;
  }

  return (
    <div style={{ padding: '24px', maxWidth: '1400px', margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          style={{
            padding: '10px 16px',
            background: 'var(--bg2)',
            border: '1px solid var(--border)',
            borderRadius: '4px',
            color: 'var(--text)',
            fontSize: '14px',
            cursor: 'pointer'
          }}
        >
          <option value="all">All Categories</option>
          {categories.map(cat => (
            <option key={cat.name} value={cat.name}>{cat.icon} {cat.name}</option>
          ))}
        </select>
        <select
          value={selectedDifficulty}
          onChange={(e) => setSelectedDifficulty(e.target.value)}
          style={{
            padding: '10px 16px',
            background: 'var(--bg2)',
            border: '1px solid var(--border)',
            borderRadius: '4px',
            color: 'var(--text)',
            fontSize: '14px',
            cursor: 'pointer'
          }}
        >
          <option value="all">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
          <option value="insane">Insane</option>
        </select>
      </div>

      {Object.entries(groupedChallenges).map(([catName, challs]) => (
        <div key={catName} style={{ marginBottom: '32px' }}>
          <h2 style={{ fontSize: '24px', fontWeight: '700', marginBottom: '16px', color: 'var(--text)' }}>
            {challs[0]?.category?.icon} {catName}
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
            {challs.map(ch => (
              <div
                key={ch.id}
                onClick={() => setSelectedChallenge(ch)}
                style={{
                  padding: '20px',
                  background: 'var(--bg2)',
                  border: `2px solid ${ch.solved ? 'var(--green)' : 'var(--border)'}`,
                  borderRadius: '8px',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  position: 'relative'
                }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--accent)'}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = ch.solved ? 'var(--green)' : 'var(--border)'}
              >
                {ch.solved && (
                  <div style={{ position: 'absolute', top: '12px', right: '12px', color: 'var(--green)', fontSize: '20px' }}>
                    ✓
                  </div>
                )}
                <h3 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '8px', color: ch.solved ? 'var(--green)' : 'var(--text)' }}>
                  {ch.title}
                </h3>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                  <span style={{
                    padding: '4px 8px',
                    background: ch.difficulty === 'easy' ? 'var(--green)' : ch.difficulty === 'medium' ? 'var(--amber)' : ch.difficulty === 'hard' ? 'var(--red)' : 'var(--purple)',
                    color: '#000',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: '600',
                    textTransform: 'uppercase'
                  }}>
                    {ch.difficulty}
                  </span>
                  <span style={{
                    padding: '4px 8px',
                    background: 'var(--accent)',
                    color: '#000',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: '600',
                    fontFamily: 'var(--mono)'
                  }}>
                    {ch.points} pts
                  </span>
                </div>
                <p style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '12px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                  {ch.description}
                </p>
                <div style={{ fontSize: '12px', color: 'var(--muted)', fontFamily: 'var(--mono)' }}>
                  {ch.solve_count} solves
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {selectedChallenge && (
        <ChallengeModal
          challenge={selectedChallenge}
          onClose={() => setSelectedChallenge(null)}
          onSolve={handleSolve}
        />
      )}
    </div>
  );
}

function ChallengeModal({ challenge, onClose, onSolve }) {
  const [flag, setFlag] = useState('');
  const [hints, setHints] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const api = useApi();

  useEffect(() => {
    loadHints();
  }, [challenge.id]);

  const loadHints = async () => {
    try {
      const data = await api(`/hints?challenge_id=${challenge.id}`);
      setHints(data);
    } catch (err) {
      console.error('Error loading hints:', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (challenge.solved) return;
    
    setLoading(true);
    setResult(null);
    try {
      const data = await api('/submit', {
        method: 'POST',
        body: { challenge_id: challenge.id, flag }
      });
      
      setResult(data);
      if (data.correct) {
        onSolve(challenge.id);
      }
    } catch (err) {
      setResult({ correct: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleUnlockHint = async (hintId, cost) => {
    if (!window.confirm(`Unlock this hint for ${cost} points?`)) return;
    
    try {
      const data = await api('/hints', {
        method: 'POST',
        body: { hint_id: hintId }
      });
      
      setHints(hints.map(h => h.id === hintId ? { ...h, unlocked: true, content: data.content } : h));
    } catch (err) {
      alert('Error unlocking hint: ' + err.message);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0, 0, 0, 0.8)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '700px',
          maxHeight: '90vh',
          overflow: 'auto',
          background: 'var(--bg2)',
          border: '2px solid var(--border)',
          borderRadius: '8px',
          padding: '32px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '24px' }}>
          <div>
            <h2 style={{ fontSize: '28px', fontWeight: '700', marginBottom: '8px', color: challenge.solved ? 'var(--green)' : 'var(--text)' }}>
              {challenge.title}
            </h2>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{
                padding: '4px 8px',
                background: challenge.category?.color || 'var(--border)',
                color: '#000',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600'
              }}>
                {challenge.category?.icon} {challenge.category?.name}
              </span>
              <span style={{
                padding: '4px 8px',
                background: challenge.difficulty === 'easy' ? 'var(--green)' : challenge.difficulty === 'medium' ? 'var(--amber)' : challenge.difficulty === 'hard' ? 'var(--red)' : 'var(--purple)',
                color: '#000',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                textTransform: 'uppercase'
              }}>
                {challenge.difficulty}
              </span>
              <span style={{
                padding: '4px 8px',
                background: 'var(--accent)',
                color: '#000',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                fontFamily: 'var(--mono)'
              }}>
                {challenge.points} pts
              </span>
              <span style={{
                padding: '4px 8px',
                background: 'var(--bg3)',
                color: 'var(--muted)',
                borderRadius: '4px',
                fontSize: '12px',
                fontFamily: 'var(--mono)'
              }}>
                {challenge.solve_count} solves
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: '8px 12px',
              background: 'transparent',
              color: 'var(--muted)',
              border: '1px solid var(--border)',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '18px'
            }}
          >
            ✕
          </button>
        </div>

        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px', color: 'var(--text)' }}>
            Description
          </h3>
          <p style={{ fontSize: '14px', color: 'var(--muted)', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
            {challenge.description}
          </p>
          {challenge.author && (
            <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '8px', fontStyle: 'italic' }}>
              by {challenge.author}
            </p>
          )}
        </div>

        {challenge.files && challenge.files.length > 0 && (
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px', color: 'var(--text)' }}>
              Files
            </h3>
            {challenge.files.map((file, i) => (
              <a
                key={i}
                href={file}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-block',
                  padding: '8px 12px',
                  marginRight: '8px',
                  marginBottom: '8px',
                  background: 'var(--bg3)',
                  color: 'var(--accent)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  textDecoration: 'none',
                  fontSize: '14px'
                }}
              >
                📎 Download {i + 1}
              </a>
            ))}
          </div>
        )}

        {challenge.links && challenge.links.length > 0 && (
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px', color: 'var(--text)' }}>
              Links
            </h3>
            {challenge.links.map((link, i) => (
              <a
                key={i}
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-block',
                  padding: '8px 12px',
                  marginRight: '8px',
                  marginBottom: '8px',
                  background: 'var(--bg3)',
                  color: 'var(--accent)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  textDecoration: 'none',
                  fontSize: '14px'
                }}
              >
                🔗 {link}
              </a>
            ))}
          </div>
        )}

        {hints.length > 0 && (
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px', color: 'var(--text)' }}>
              Hints
            </h3>
            {hints.map((hint, i) => (
              <div
                key={hint.id}
                style={{
                  padding: '12px',
                  marginBottom: '8px',
                  background: 'var(--bg3)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text)' }}>
                    Hint {i + 1}
                  </span>
                  {!hint.unlocked ? (
                    <button
                      onClick={() => handleUnlockHint(hint.id, hint.cost)}
                      style={{
                        padding: '6px 12px',
                        background: 'var(--amber)',
                        color: '#000',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: '600'
                      }}
                    >
                      Unlock ({hint.cost} pts)
                    </button>
                  ) : (
                    <span style={{ fontSize: '12px', color: 'var(--green)', fontWeight: '600' }}>
                      ✓ Unlocked
                    </span>
                  )}
                </div>
                {hint.unlocked && (
                  <p style={{ fontSize: '14px', color: 'var(--muted)', marginTop: '8px' }}>
                    {hint.content}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {challenge.solved ? (
          <div style={{ padding: '16px', background: 'rgba(0, 255, 136, 0.1)', border: '2px solid var(--green)', borderRadius: '4px', textAlign: 'center' }}>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--green)' }}>
              ✓ SOLVED
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px', color: 'var(--text)' }}>
              Submit Flag
            </h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                value={flag}
                onChange={(e) => setFlag(e.target.value)}
                placeholder="CTF{...}"
                required
                style={{
                  flex: 1,
                  padding: '12px',
                  background: 'var(--bg3)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  color: 'var(--text)',
                  fontSize: '14px',
                  fontFamily: 'var(--mono)'
                }}
              />
              <button
                type="submit"
                disabled={loading}
                style={{
                  padding: '12px 24px',
                  background: 'var(--accent)',
                  color: '#000',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  fontSize: '14px',
                  fontWeight: '700',
                  opacity: loading ? 0.6 : 1
                }}
              >
                {loading ? 'Checking...' : 'Submit'}
              </button>
            </div>
            {result && (
              <div style={{
                marginTop: '12px',
                padding: '12px',
                background: result.correct ? 'rgba(0, 255, 136, 0.1)' : 'rgba(255, 68, 102, 0.1)',
                border: `1px solid ${result.correct ? 'var(--green)' : 'var(--red)'}`,
                borderRadius: '4px',
                color: result.correct ? 'var(--green)' : 'var(--red)',
                fontSize: '14px',
                fontWeight: '600'
              }}>
                {result.correct ? `✓ Correct! +${result.points} points` : `✗ ${result.error || 'Incorrect flag'}`}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

function ScoreboardPage() {
  const [type, setType] = useState('users');
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const api = useApi();

  useEffect(() => {
    loadScoreboard();
  }, [type]);

  const loadScoreboard = async () => {
    setLoading(true);
    try {
      const result = await api(`/scoreboard?type=${type}`);
      setData(result);
    } catch (err) {
      console.error('Error loading scoreboard:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '32px', fontWeight: '700', marginBottom: '24px', color: 'var(--text)' }}>
        Leaderboard
      </h1>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
        <button
          onClick={() => setType('users')}
          style={{
            padding: '10px 20px',
            background: type === 'users' ? 'var(--accent)' : 'transparent',
            color: type === 'users' ? '#000' : 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: '600'
          }}
        >
          Individual
        </button>
        <button
          onClick={() => setType('teams')}
          style={{
            padding: '10px 20px',
            background: type === 'teams' ? 'var(--accent)' : 'transparent',
            color: type === 'teams' ? '#000' : 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: '600'
          }}
        >
          Teams
        </button>
      </div>

      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>Loading...</div>
      ) : (
        <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg3)', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  Rank
                </th>
                <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  {type === 'users' ? 'Player' : 'Team'}
                </th>
                {type === 'teams' && (
                  <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                    Country
                  </th>
                )}
                <th style={{ padding: '16px', textAlign: 'right', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  Score
                </th>
                <th style={{ padding: '16px', textAlign: 'right', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  Solves
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((entry, i) => (
                <tr key={entry.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '16px', color: 'var(--text)', fontWeight: '700', fontFamily: 'var(--mono)' }}>
                    {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ fontSize: '16px', fontWeight: '600', color: 'var(--text)' }}>
                      {type === 'users' ? entry.username : entry.name}
                    </div>
                    {type === 'users' && entry.team_name && (
                      <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                        {entry.team_name}
                      </div>
                    )}
                    {type === 'teams' && (
                      <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                        {entry.member_count} members
                      </div>
                    )}
                  </td>
                  {type === 'teams' && (
                    <td style={{ padding: '16px', color: 'var(--muted)', fontSize: '14px' }}>
                      {entry.country || '—'}
                    </td>
                  )}
                  <td style={{ padding: '16px', textAlign: 'right', color: 'var(--accent)', fontSize: '18px', fontWeight: '700', fontFamily: 'var(--mono)' }}>
                    {entry.score}
                  </td>
                  <td style={{ padding: '16px', textAlign: 'right', color: 'var(--muted)', fontSize: '14px', fontFamily: 'var(--mono)' }}>
                    {entry.solves}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminPage() {
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category_id: '',
    difficulty: 'medium',
    points: 100,
    flag: '',
    author: '',
    is_visible: false
  });
  const api = useApi();

  useEffect(() => {
    if (tab === 'overview') loadStats();
    if (tab === 'challenges') {
      loadChallenges();
      loadCategories();
    }
    if (tab === 'users') loadUsers();
  }, [tab]);

  const loadStats = async () => {
    try {
      const data = await api('/admin?resource=stats');
      setStats(data);
    } catch (err) {
      console.error('Error loading stats:', err);
    }
  };

  const loadChallenges = async () => {
    try {
      const data = await api('/admin?resource=challenges');
      setChallenges(data);
    } catch (err) {
      console.error('Error loading challenges:', err);
    }
  };

  const loadCategories = async () => {
    try {
      const { data } = await supabase.from('categories').select('*').order('sort_order');
      setCategories(data || []);
    } catch (err) {
      console.error('Error loading categories:', err);
    }
  };

  const loadUsers = async () => {
    try {
      const data = await api('/admin?resource=users');
      setUsers(data);
    } catch (err) {
      console.error('Error loading users:', err);
    }
  };

  const handleCreateChallenge = async (e) => {
    e.preventDefault();
    try {
      await api('/admin?resource=challenges', {
        method: 'POST',
        body: formData
      });
      setShowCreateForm(false);
      setFormData({
        title: '',
        description: '',
        category_id: '',
        difficulty: 'medium',
        points: 100,
        flag: '',
        author: '',
        is_visible: false
      });
      loadChallenges();
    } catch (err) {
      alert('Error creating challenge: ' + err.message);
    }
  };

  const handleToggleVisibility = async (id, currentVisibility) => {
    try {
      await api(`/admin?resource=challenges&id=${id}`, {
        method: 'PATCH',
        body: { is_visible: !currentVisibility }
      });
      loadChallenges();
    } catch (err) {
      alert('Error updating challenge: ' + err.message);
    }
  };

  const handleDeleteChallenge = async (id) => {
    if (!window.confirm('Delete this challenge? This will also delete all submissions and hints.')) return;
    try {
      await api(`/admin?resource=challenges&id=${id}`, { method: 'DELETE' });
      loadChallenges();
    } catch (err) {
      alert('Error deleting challenge: ' + err.message);
    }
  };

  return (
    <div style={{ padding: '24px', maxWidth: '1400px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '32px', fontWeight: '700', marginBottom: '24px', color: 'var(--text)' }}>
        Admin Panel
      </h1>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
        <button
          onClick={() => setTab('overview')}
          style={{
            padding: '10px 20px',
            background: tab === 'overview' ? 'var(--accent)' : 'transparent',
            color: tab === 'overview' ? '#000' : 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: '600'
          }}
        >
          Overview
        </button>
        <button
          onClick={() => setTab('challenges')}
          style={{
            padding: '10px 20px',
            background: tab === 'challenges' ? 'var(--accent)' : 'transparent',
            color: tab === 'challenges' ? '#000' : 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: '600'
          }}
        >
          Challenges
        </button>
        <button
          onClick={() => setTab('users')}
          style={{
            padding: '10px 20px',
            background: tab === 'users' ? 'var(--accent)' : 'transparent',
            color: tab === 'users' ? '#000' : 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: '600'
          }}
        >
          Users
        </button>
      </div>

      {tab === 'overview' && stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
          <div style={{ padding: '24px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px' }}>
            <div style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '8px', textTransform: 'uppercase', fontWeight: '600' }}>
              Total Users
            </div>
            <div style={{ fontSize: '36px', fontWeight: '700', color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
              {stats.totalUsers}
            </div>
          </div>
          <div style={{ padding: '24px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px' }}>
            <div style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '8px', textTransform: 'uppercase', fontWeight: '600' }}>
              Total Teams
            </div>
            <div style={{ fontSize: '36px', fontWeight: '700', color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
              {stats.totalTeams}
            </div>
          </div>
          <div style={{ padding: '24px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px' }}>
            <div style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '8px', textTransform: 'uppercase', fontWeight: '600' }}>
              Total Challenges
            </div>
            <div style={{ fontSize: '36px', fontWeight: '700', color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
              {stats.totalChallenges}
            </div>
          </div>
          <div style={{ padding: '24px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px' }}>
            <div style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '8px', textTransform: 'uppercase', fontWeight: '600' }}>
              Total Submissions
            </div>
            <div style={{ fontSize: '36px', fontWeight: '700', color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
              {stats.totalSubmissions}
            </div>
          </div>
        </div>
      )}

      {tab === 'challenges' && (
        <div>
          <div style={{ marginBottom: '24px' }}>
            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              style={{
                padding: '12px 24px',
                background: 'var(--accent)',
                color: '#000',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '700'
              }}
            >
              {showCreateForm ? 'Cancel' : '+ New Challenge'}
            </button>
          </div>

          {showCreateForm && (
            <form onSubmit={handleCreateChallenge} style={{ marginBottom: '24px', padding: '24px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px' }}>
              <h3 style={{ fontSize: '20px', fontWeight: '700', marginBottom: '16px', color: 'var(--text)' }}>
                Create Challenge
              </h3>
              <div style={{ display: 'grid', gap: '16px' }}>
                <input
                  type="text"
                  placeholder="Title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  style={{
                    padding: '12px',
                    background: 'var(--bg3)',
                    border: '1px solid var(--border)',
                    borderRadius: '4px',
                    color: 'var(--text)',
                    fontSize: '14px'
                  }}
                />
                <textarea
                  placeholder="Description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  required
                  rows={4}
                  style={{
                    padding: '12px',
                    background: 'var(--bg3)',
                    border: '1px solid var(--border)',
                    borderRadius: '4px',
                    color: 'var(--text)',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    resize: 'vertical'
                  }}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                  <select
                    value={formData.category_id}
                    onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                    required
                    style={{
                      padding: '12px',
                      background: 'var(--bg3)',
                      border: '1px solid var(--border)',
                      borderRadius: '4px',
                      color: 'var(--text)',
                      fontSize: '14px'
                    }}
                  >
                    <option value="">Select Category</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                    ))}
                  </select>
                  <select
                    value={formData.difficulty}
                    onChange={(e) => setFormData({ ...formData, difficulty: e.target.value })}
                    style={{
                      padding: '12px',
                      background: 'var(--bg3)',
                      border: '1px solid var(--border)',
                      borderRadius: '4px',
                      color: 'var(--text)',
                      fontSize: '14px'
                    }}
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                    <option value="insane">Insane</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Points"
                    value={formData.points}
                    onChange={(e) => setFormData({ ...formData, points: parseInt(e.target.value) })}
                    required
                    style={{
                      padding: '12px',
                      background: 'var(--bg3)',
                      border: '1px solid var(--border)',
                      borderRadius: '4px',
                      color: 'var(--text)',
                      fontSize: '14px'
                    }}
                  />
                </div>
                <input
                  type="text"
                  placeholder="Flag (e.g., CTF{...})"
                  value={formData.flag}
                  onChange={(e) => setFormData({ ...formData, flag: e.target.value })}
                  required
                  style={{
                    padding: '12px',
                    background: 'var(--bg3)',
                    border: '1px solid var(--border)',
                    borderRadius: '4px',
                    color: 'var(--text)',
                    fontSize: '14px',
                    fontFamily: 'var(--mono)'
                  }}
                />
                <input
                  type="text"
                  placeholder="Author (optional)"
                  value={formData.author}
                  onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                  style={{
                    padding: '12px',
                    background: 'var(--bg3)',
                    border: '1px solid var(--border)',
                    borderRadius: '4px',
                    color: 'var(--text)',
                    fontSize: '14px'
                  }}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.is_visible}
                    onChange={(e) => setFormData({ ...formData, is_visible: e.target.checked })}
                  />
                  Make visible immediately
                </label>
                <button
                  type="submit"
                  style={{
                    padding: '12px',
                    background: 'var(--accent)',
                    color: '#000',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '700'
                  }}
                >
                  Create Challenge
                </button>
              </div>
            </form>
          )}

          <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg3)', borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                    Title
                  </th>
                  <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                    Category
                  </th>
                  <th style={{ padding: '16px', textAlign: 'center', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                    Points
                  </th>
                  <th style={{ padding: '16px', textAlign: 'center', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                    Solves
                  </th>
                  <th style={{ padding: '16px', textAlign: 'center', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                    Status
                  </th>
                  <th style={{ padding: '16px', textAlign: 'right', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {challenges.map(ch => (
                  <tr key={ch.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '16px', color: 'var(--text)', fontWeight: '600' }}>
                      {ch.title}
                    </td>
                    <td style={{ padding: '16px', color: 'var(--muted)', fontSize: '14px' }}>
                      {ch.category?.name}
                    </td>
                    <td style={{ padding: '16px', textAlign: 'center', color: 'var(--accent)', fontFamily: 'var(--mono)', fontWeight: '600' }}>
                      {ch.points}
                    </td>
                    <td style={{ padding: '16px', textAlign: 'center', color: 'var(--muted)', fontFamily: 'var(--mono)' }}>
                      {ch.solve_count}
                    </td>
                    <td style={{ padding: '16px', textAlign: 'center' }}>
                      <button
                        onClick={() => handleToggleVisibility(ch.id, ch.is_visible)}
                        style={{
                          padding: '4px 12px',
                          background: ch.is_visible ? 'var(--green)' : 'var(--muted)',
                          color: '#000',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: '600',
                          textTransform: 'uppercase'
                        }}
                      >
                        {ch.is_visible ? 'Visible' : 'Hidden'}
                      </button>
                    </td>
                    <td style={{ padding: '16px', textAlign: 'right' }}>
                      <button
                        onClick={() => handleDeleteChallenge(ch.id)}
                        style={{
                          padding: '6px 12px',
                          background: 'transparent',
                          color: 'var(--red)',
                          border: '1px solid var(--red)',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: '600'
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg3)', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  Username
                </th>
                <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  Team
                </th>
                <th style={{ padding: '16px', textAlign: 'center', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  Role
                </th>
                <th style={{ padding: '16px', textAlign: 'right', color: 'var(--muted)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase' }}>
                  Score
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '16px', color: 'var(--text)', fontWeight: '600' }}>
                    {user.username}
                  </td>
                  <td style={{ padding: '16px', color: 'var(--muted)', fontSize: '14px' }}>
                    {user.team?.name || '—'}
                  </td>
                  <td style={{ padding: '16px', textAlign: 'center' }}>
                    <span style={{
                      padding: '4px 8px',
                      background: user.role === 'admin' ? 'var(--accent)' : 'var(--bg3)',
                      color: user.role === 'admin' ? '#000' : 'var(--muted)',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '600',
                      textTransform: 'uppercase'
                    }}>
                      {user.role}
                    </span>
                  </td>
                  <td style={{ padding: '16px', textAlign: 'right', color: 'var(--accent)', fontFamily: 'var(--mono)', fontWeight: '600' }}>
                    {user.score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState('challenges');

  return (
    <AuthProvider>
      <AppContent page={page} setPage={setPage} />
    </AuthProvider>
  );
}

function AppContent({ page, setPage }) {
  const { session, loading } = useAuth();

  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      :root {
        --bg: #090c14;
        --bg2: #0e1422;
        --bg3: #131929;
        --border: #1e2d4a;
        --border2: #2a3f63;
        --text: #c8d8f0;
        --muted: #5a7499;
        --accent: #00d4ff;
        --green: #00ff88;
        --red: #ff4466;
        --amber: #ffaa00;
        --purple: #a855f7;
        --font: 'Rajdhani', sans-serif;
        --mono: 'Share Tech Mono', monospace;
      }
      
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      
      body {
        font-family: var(--font);
        background: var(--bg);
        color: var(--text);
        min-height: 100vh;
        position: relative;
      }
      
      body::before {
        content: '';
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: repeating-linear-gradient(
          0deg,
          rgba(0, 0, 0, 0.15),
          rgba(0, 0, 0, 0.15) 1px,
          transparent 1px,
          transparent 2px
        );
        pointer-events: none;
        z-index: 9999;
      }
      
      input, select, textarea, button {
        font-family: inherit;
      }
      
      button {
        transition: all 0.2s;
      }
      
      button:hover:not(:disabled) {
        transform: translateY(-1px);
        filter: brightness(1.1);
      }
      
      button:active:not(:disabled) {
        transform: translateY(0);
      }
      
      input:focus, select:focus, textarea:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 2px rgba(0, 212, 255, 0.1);
      }
      
      ::-webkit-scrollbar {
        width: 10px;
        height: 10px;
      }
      
      ::-webkit-scrollbar-track {
        background: var(--bg);
      }
      
      ::-webkit-scrollbar-thumb {
        background: var(--border2);
        border-radius: 5px;
      }
      
      ::-webkit-scrollbar-thumb:hover {
        background: var(--accent);
      }
    `;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>⚡</div>
          <div style={{ fontSize: '18px', color: 'var(--muted)' }}>Loading...</div>
        </div>
      </div>
    );
  }

  if (!session) {
    return <AuthPage />;
  }

  return (
    <div>
      <Nav page={page} setPage={setPage} />
      {page === 'challenges' && <ChallengesPage />}
      {page === 'scoreboard' && <ScoreboardPage />}
      {page === 'admin' && <AdminPage />}
    </div>
  );
}
