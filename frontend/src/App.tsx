import { useState, useEffect, useCallback } from 'react';
import AuthForm from './components/AuthForm';
import Dashboard from './components/Dashboard';
import { User, AppFeatures } from './types';
import { api } from './lib/api';

const DEFAULT_FEATURES: AppFeatures = {
  ai_summarization: true,
  rag_chat: true,
  document_embedding: true,
  encryption_at_rest: true,
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [isReady, setIsReady] = useState(false);
  const [features, setFeatures] = useState<AppFeatures>(DEFAULT_FEATURES);

  const fetchFeatures = useCallback(() => {
    api.getHealth().then((health) => {
      if (health?.features) {
        setFeatures(health.features);
      }
    });
  }, []);

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser && token) {
      setUser(JSON.parse(savedUser));
    }
    setIsReady(true);

    // Fetch feature flags from backend health endpoint
    fetchFeatures();
  }, [token, fetchFeatures]);

  const handleAuthSuccess = (userData: User, authToken: string) => {
    setUser(userData);
    setToken(authToken);
    localStorage.setItem('token', authToken);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  if (!isReady) return null;

  return (
    <div>
      {user ? (
        <Dashboard
          user={user}
          onLogout={handleLogout}
          features={features}
          onRefreshFeatures={fetchFeatures}
        />
      ) : (
        <AuthForm onSuccess={handleAuthSuccess} />
      )}
    </div>
  );
}
