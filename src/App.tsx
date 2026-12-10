import { useCallback, useEffect, useState } from 'react';
import { LandingPortal } from './components/LandingPortal';
import { BlankFormsModal } from './components/PrintableForms';
import { TteVerifyModal } from './components/TteVerifyModal';
import { WorkspaceDashboard } from './components/WorkspaceDashboard';
import type { AuthUser, PublicPortalSummary } from './types';
import { apiFetch, setAuthToken } from './utils/api';

export default function App() {
  const [summary, setSummary] = useState<PublicPortalSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyInitialCode, setVerifyInitialCode] = useState('');

  const [blankModalOpen, setBlankModalOpen] = useState(false);
  const [blankInitialForm, setBlankInitialForm] = useState<1 | 2 | 3 | 4>(1);

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const data = await apiFetch<PublicPortalSummary>('/api/public/summary');
      setSummary(data);
    } catch {
      // Keep graceful state if summary fails transiently
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    const params = new URLSearchParams(window.location.search);
    const tteCode = params.get('verify_tte') || params.get('code');
    if (tteCode) {
      setVerifyInitialCode(tteCode);
      setVerifyModalOpen(true);
    }
  }, [loadSummary]);

  const handleOpenVerifyTte = (code?: string) => {
    setVerifyInitialCode(code || '');
    setVerifyModalOpen(true);
  };

  const handleOpenBlankForms = (formNum?: 1 | 2 | 3 | 4) => {
    setBlankInitialForm(formNum || 1);
    setBlankModalOpen(true);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    void loadSummary();
  };

  return (
    <>
      <div className={blankModalOpen || verifyModalOpen ? 'no-print' : ''}>
        {user ? (
          <WorkspaceDashboard
            user={user}
            demoMode={summary?.demoMode ?? true}
            onLogout={handleLogout}
            onOpenVerifyTte={handleOpenVerifyTte}
            onOpenBlankForms={handleOpenBlankForms}
          />
        ) : (
          <LandingPortal
            summary={summary}
            loadingSummary={loadingSummary}
            onLoginSuccess={(loggedInUser) => setUser(loggedInUser)}
            onOpenVerifyTte={() => handleOpenVerifyTte()}
            onOpenBlankForms={handleOpenBlankForms}
          />
        )}
      </div>

      <TteVerifyModal
        key={verifyModalOpen ? verifyInitialCode || 'open' : 'closed'}
        isOpen={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        initialQuery={verifyInitialCode}
      />

      <BlankFormsModal
        key={blankModalOpen ? `blank_${blankInitialForm}` : 'blank_closed'}
        isOpen={blankModalOpen}
        onClose={() => setBlankModalOpen(false)}
        initialForm={blankInitialForm}
      />
    </>
  );
}
