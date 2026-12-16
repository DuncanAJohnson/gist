import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';

/** Any address with no route. Without it an unknown address is a blank page. */
function NotFound() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  return (
    <div className="max-w-7xl mx-auto px-8 py-8">
      <div className="bg-white rounded-xl p-8 shadow-md">
        <h2 className="text-2xl text-gray-800 mb-4">{t('dynamic.notFoundHeading')}</h2>
        <p className="text-gray-600 mb-4">{t('dynamic.notFoundBody')}</p>
        <button
          onClick={() => navigate('/')}
          className="bg-primary text-white px-6 py-2 rounded-lg hover:opacity-90 transition-opacity"
        >
          {t('dynamic.goHome')}
        </button>
      </div>
    </div>
  );
}

export default NotFound;
