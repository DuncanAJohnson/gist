import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';

const DISMISSED_KEY = 'gist.welcomeDismissed';

// A browser that blocks storage shows the banner on every visit.
function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * The home page's link to the Welcome page. It stays, visit after visit, until
 * the teacher presses "All set"; after that it is gone until this browser's
 * data is cleared (Bill, 2026-12-30). Following the link does not dismiss it.
 */
function WelcomeBanner() {
  const { t } = useLanguage();
  const [dismissed, setDismissed] = useState(wasDismissed);
  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Storage is full or blocked: hidden for this visit only.
    }
  };

  return (
    <div
      className="mx-auto mb-8 flex max-w-[500px] items-center justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-left text-sm text-gray-700"
      data-testid="welcome-banner"
    >
      <span>
        {t('home.welcomeNew')}{' '}
        <Link to="/docs/welcome" className="underline">{t('home.welcomeLink')}</Link>
      </span>
      <button
        type="button"
        onClick={dismiss}
        title={t('home.welcomeDismissTitle')}
        className="shrink-0 rounded-lg border border-gray-300 bg-white px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50"
        data-testid="welcome-dismiss"
      >
        {t('home.welcomeDismiss')}
      </button>
    </div>
  );
}

export default WelcomeBanner;
