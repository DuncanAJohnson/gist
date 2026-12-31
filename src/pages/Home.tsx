import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CreateSimulation from '../components/CreateSimulation';
import {
  createSimulation,
  deleteSimulation,
  listSimulations,
  StorageFullError,
  SimulationListItem,
} from '../lib/simulationService';
import WelcomeBanner from '../components/WelcomeBanner';
import SimulationListItemComponent from '../components/SimulationListItem';
import { useCreateSimulation } from '../contexts/CreateSimulationContext';
import { useLanguage } from '../contexts/LanguageContext';

function Home() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { openImport } = useCreateSimulation();
  const [mySimulations, setMySimulations] = useState<SimulationListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadMine();
  }, []);

  const loadMine = async () => {
    try {
      setLoading(true);
      setMySimulations(await listSimulations());
    } catch (error) {
      console.error('Failed to load saved simulations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleJSONExtracted = async (json: any, userPrompt: string | null) => {
    try {
      const simulationId = await createSimulation(json, true, null, userPrompt);
      navigate(`/simulation/${simulationId}`);
    } catch (error) {
      console.error('Failed to save simulation:', error);
      alert(error instanceof StorageFullError ? t('storage.full') : t('home.saveFailed'));
    }
  };

  const handleDelete = async (simulationId: number) => {
    const sim = mySimulations.find((s) => s.id === simulationId);
    const title = `${sim?.title || t('list.untitled')} - #${simulationId}`;
    if (!window.confirm(t('list.deleteConfirm', { title }))) return;
    try {
      await deleteSimulation(simulationId);
    } catch (error) {
      console.error('Failed to delete simulation:', error);
    }
    loadMine();
  };

  return (
    <div className="max-w-4xl mx-auto px-8 py-12">
      {/* Hero prompt */}
      <div className="text-center mb-8 mt-4">
        <WelcomeBanner />
        <h1 className="text-4xl text-gray-800 mb-8 font-semibold">
          {t('home.heroPrompt')}
        </h1>
        <div className="max-w-2xl mx-auto">
          <CreateSimulation
            isOpen={true}
            onClose={() => {}}
            onJSONExtracted={handleJSONExtracted}
            compact={true}
          />
        </div>
      </div>

      {/* Simulations saved in this browser */}
      <div className="mt-16" data-testid="my-simulations">
        <div className="mb-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-2xl font-semibold text-gray-800">
              {t('home.mySimulations')}
            </h2>
            <button
              type="button"
              onClick={openImport}
              title={t('import.buttonTitle')}
              data-testid="import-sim"
              className="shrink-0 px-4 py-2 bg-white text-blue-600 border border-blue-500 rounded-lg hover:bg-blue-50 transition-colors font-medium text-sm"
            >
              {t('import.button')}
            </button>
          </div>
          <p className="mt-1 text-sm text-gray-500">{t('home.mySimulationsNote')}</p>
        </div>
        {loading ? (
          <div className="text-center text-gray-500 py-8">{t('home.loading')}</div>
        ) : mySimulations.length === 0 ? (
          <div className="text-center text-gray-500 py-8 bg-white rounded-lg border border-gray-200">
            {t('home.emptyMine')}
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-200">
            {mySimulations.map((sim) => (
              <SimulationListItemComponent
                key={sim.id}
                simulation={sim}
                onDelete={handleDelete}
                descriptionPreviewLength={220}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Home;
