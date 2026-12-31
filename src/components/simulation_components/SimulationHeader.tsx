import { useState, useRef, useEffect } from 'react';
import CreateSimulation from '../CreateSimulation';
import { useLanguage } from '../../contexts/LanguageContext';

interface SimulationHeaderProps {
  title?: string;
  description?: string;
  onEdit?: (json: any, userPrompt: string | null) => void;
  simulationId?: number;
  currentJSON?: any;
  /** Facts about the sim's start, sent with a remix request (`buildRemixNotes`). */
  remixNotes?: readonly string[];
  /** Opens the JSON editor panel. The same action as Debug Mode's "Tweak Simulation JSON". */
  onEditJSON?: () => void;
  /** Saves `currentJSON` to the teacher's downloads as a file. */
  onExport?: () => void;
}

function SimulationHeader({
  title,
  description,
  onEdit,
  simulationId,
  currentJSON,
  remixNotes,
  onEditJSON,
  onExport,
}: SimulationHeaderProps) {
  const { t } = useLanguage();
  const [showEditPopup, setShowEditPopup] = useState(false);
  // True while the remix popup is mid-stream — prevents click-outside from
  // dismissing the popup and discarding an in-flight generation.
  const [editPopupLocked, setEditPopupLocked] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  // Close the remix popup when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        showEditPopup &&
        !editPopupLocked &&
        popupRef.current &&
        !popupRef.current.contains(event.target as Node) &&
        editButtonRef.current &&
        !editButtonRef.current.contains(event.target as Node)
      ) {
        setShowEditPopup(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showEditPopup, editPopupLocked]);

  const handleJSONExtracted = (json: any, userPrompt: string | null) => {
    if (onEdit) {
      onEdit(json, userPrompt);
    }
    setShowEditPopup(false);
  };

  return (
    <div className="flex flex-row bg-gray-50 rounded-lg shadow-sm justify-between items-center relative">
      <div className="flex flex-col items-start px-3 py-2 md:px-5 md:py-3 xl:px-8 xl:py-4 gap-2 md:gap-3 xl:gap-4">
        <div className="flex items-center gap-4">
          <div>
            {title && (
              <h1 className="m-0 text-gray-800 text-3xl font-semibold">
                {title}
                {simulationId !== undefined && (
                  <span className="text-gray-400 font-normal"> - #{simulationId}</span>
                )}
              </h1>
            )}
            {description && (
              <p className="mt-2 mb-0 text-gray-600 text-base leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Right side - Export, Edit JSON and Remix buttons */}
      <div className="flex flex-row items-center justify-center gap-2 md:gap-3 xl:gap-4 px-3 py-2 md:px-5 md:py-3 xl:px-8 xl:py-4 relative">
        {onExport && (
          <button
            onClick={onExport}
            title={t('header.exportTitle')}
            data-testid="export-sim"
            className="px-4 py-2 bg-white text-blue-600 border border-blue-500 rounded-lg hover:bg-blue-50 transition-colors font-medium text-sm whitespace-nowrap"
          >
            {t('header.export')}
          </button>
        )}
        {onEditJSON && (
          <button
            onClick={onEditJSON}
            data-testid="edit-json"
            className="px-4 py-2 bg-white text-blue-600 border border-blue-500 rounded-lg hover:bg-blue-50 transition-colors font-medium text-sm whitespace-nowrap"
          >
            {t('header.editJson')}
          </button>
        )}
        {onEdit && (
          <>
            <button
              ref={editButtonRef}
              onClick={() => setShowEditPopup(!showEditPopup)}
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors font-medium text-sm"
            >
              {t('header.remix')}
            </button>
            {showEditPopup && (
              <div
                ref={popupRef}
                className="absolute top-full right-0 mt-2 z-50"
                style={{ transform: 'translateX(0)' }}
              >
                <CreateSimulation
                  isOpen={showEditPopup}
                  existingJSON={currentJSON}
                  remixNotes={remixNotes}
                  onJSONExtracted={handleJSONExtracted}
                  onClose={() => setShowEditPopup(false)}
                  onStreamingChange={setEditPopupLocked}
                  compact={true}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default SimulationHeader;
