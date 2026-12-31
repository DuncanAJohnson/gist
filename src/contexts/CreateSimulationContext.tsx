import { createContext, useContext, useState, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import CreateSimulation from '../components/CreateSimulation';
import { createSimulation, StorageFullError } from '../lib/simulationService';
import { useLanguage } from './LanguageContext';

interface CreateSimulationContextType {
  isOpen: boolean;
  openModal: () => void;
  /** The same dialog, opened on its import side. */
  openImport: () => void;
  closeModal: () => void;
}

const CreateSimulationContext = createContext<CreateSimulationContextType | undefined>(undefined);

export function CreateSimulationProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [startWithImport, setStartWithImport] = useState(false);
  const navigate = useNavigate();
  const { t } = useLanguage();

  const open = (withImport: boolean) => {
    setStartWithImport(withImport);
    setIsOpen(true);
  };
  const openModal = () => open(false);
  const openImport = () => open(true);
  const closeModal = () => setIsOpen(false);

  const handleJSONExtracted = async (json: any, userPrompt: string | null) => {
    try {
      const simulationId = await createSimulation(json, true, null, userPrompt);
      closeModal();
      navigate(`/simulation/${simulationId}`);
    } catch (error) {
      console.error('Failed to save simulation:', error);
      alert(error instanceof StorageFullError ? t('storage.full') : t('home.saveFailed'));
    }
  };

  return (
    <CreateSimulationContext.Provider value={{ isOpen, openModal, openImport, closeModal }}>
      {children}
      <CreateSimulation isOpen={isOpen} onClose={closeModal} startWithImport={startWithImport} onJSONExtracted={handleJSONExtracted} />
    </CreateSimulationContext.Provider>
  );
}

export function useCreateSimulation() {
  const context = useContext(CreateSimulationContext);
  if (context === undefined) {
    throw new Error('useCreateSimulation must be used within a CreateSimulationProvider');
  }
  return context;
}

