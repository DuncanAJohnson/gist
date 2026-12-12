import { Link } from 'react-router-dom';
import { useCreateSimulation } from '../contexts/CreateSimulationContext';
import { useLanguage } from '../contexts/LanguageContext';

function Navigation() {
  const { openModal } = useCreateSimulation();
  const { lang, switchLang, t } = useLanguage();

  return (
    <nav className="bg-primary shadow-md sticky top-0 z-[100]">
      <div className="max-w-7xl mx-auto px-8 py-4 flex justify-between items-center">
        {/* Title and Beta tag flow as one line of text, so when a long title
            wraps (Danish) the tag stays after its last word. The tag is the
            beta notice that cannot be closed (contract item Z); it is a
            sibling of the title link, not inside it, so it can link to the
            guide. */}
        <div className="text-2xl font-bold leading-tight">
          <Link
            to="/"
            className="font-bold text-white no-underline transition-opacity duration-200 hover:opacity-90"
          >
            {t('nav.appTitle')}
          </Link>{' '}
          <Link
            to="/docs/facing#beta"
            className="inline-block align-middle whitespace-nowrap rounded-full border border-white/60 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-white no-underline hover:bg-white/10"
            title={t('beta.tagTitle')}
            data-testid="beta-tag"
          >
            {t('beta.tag')}
          </Link>
        </div>
        <div className="flex gap-6 items-center">
          <Link
            to="/library"
            className="text-white no-underline font-medium transition-colors duration-200 px-4 py-2 rounded hover:bg-white/10"
          >
            {t('nav.libraryLink')}
          </Link>
          <button
            onClick={openModal}
            className="text-white no-underline font-medium transition-colors duration-200 px-4 py-2 rounded hover:bg-white/10"
          >
            {t('nav.createButton')}
          </button>
          <Link
            to="/docs"
            className="text-white no-underline font-medium transition-colors duration-200 px-4 py-2 rounded hover:bg-white/10"
          >
            Docs
          </Link>
          <div className="flex items-center border border-white/30 rounded overflow-hidden">
            <button
              onClick={() => switchLang('da')}
              className={`px-2 py-1 text-sm font-medium transition-colors ${
                lang === 'da'
                  ? 'bg-white/20 text-white'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              DA
            </button>
            <button
              onClick={() => switchLang('en')}
              className={`px-2 py-1 text-sm font-medium transition-colors ${
                lang === 'en'
                  ? 'bg-white/20 text-white'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}

export default Navigation;
