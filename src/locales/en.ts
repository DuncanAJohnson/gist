export const en = {
  // Navigation
  'nav.appTitle': 'Generative Interactive Simulations for Teaching',
  'nav.createButton': 'Create New Simulation',

  // Home page
  'home.heroPrompt': 'Imagine a scene that helps your students explore the physics of force and motion. Describe it.',
  'home.welcomeNew': 'New to GIST?',
  'home.welcomeLink': 'Start here',
  'home.welcomeDismiss': 'All set',
  'home.welcomeDismissTitle': 'Hide this message',
  'home.loading': 'Loading...',
  'home.mySimulations': 'My simulations',
  'home.mySimulationsNote': 'Saved in this browser only. They do not appear on another computer, and clearing the browser\'s data removes them.',
  'home.emptyMine': 'No saved simulations yet. Type a prompt above to make one.',
  'home.saveFailed': 'Failed to save simulation. Please try again.',
  'storage.full': 'Browser storage is full. Delete saved simulations on the home page and try again.',
  'controls.lockedHint': 'Press Reset (⟲) to change these settings.',

  // Import a simulation (the other side of the create dialog)
  'import.button': 'Import',
  'import.buttonTitle': 'Open a simulation file that someone sent you',
  'import.title': 'Import a Simulation',
  'import.subtitle': 'Open a file that another teacher exported from GIST. You get your own copy.',
  'import.chooseFile': 'Choose a file',
  'import.orPaste': 'Or paste the text of a simulation:',
  'import.importText': 'Import this text',
  'import.emptyFile': 'There is no text in this file.',
  'import.unreadable': 'This file could not be read. Try saving it again, then choose it again.',
  'import.wouldNotOpen': 'This simulation would not open, so it was not saved: {problem}.',

  // Create simulation modal
  'create.modalTitle': 'Create New Simulation',
  'create.modalSubtitle': 'Describe the physics simulation you would like to create',
  'create.toggleUseAi': 'Use AI instead',
  'create.toggleUseJson': 'Import a simulation',
  'create.emptyHeading': 'Create a Simulation',
  'create.emptyBody': "Describe the physics simulation you'd like to create.",
  'create.examplePromptsLabel': 'Example prompts:',
  'create.example1': '"Launch a rocket into space"',
  'create.example2': '"Have a pumpkin roll down a hill"',
  'create.example3': '"Show a collision between two objects"',
  'create.generating': 'Generating simulation…',
  'create.connecting': 'Connecting…',
  'create.finalizing': 'Finalizing…',
  'create.done': 'Done',
  'create.regeneratingFromScratch': 'Re-generating from scratch…',
  'create.jsonPlaceholder': 'Paste the simulation text (JSON) here...',
  'create.jsonMissingFields': 'JSON must have "title" and "objects" fields',
  'create.invalidJson': 'Invalid JSON: {message}',
  'create.unknownError': 'Unknown error',
  'create.createSimulation': 'Create Simulation',
  'create.placeholderEdits': 'Describe your edits...',
  'create.placeholderSimulation': 'Describe your simulation...',
  'create.generate': 'Generate',
  'create.jsonDetected': '✓ JSON simulation detected!',
  'create.noJsonFound': 'The AI did not finish its answer. Nothing was saved. Press Generate to try again.',
  'create.noJsonFoundRemix': 'The AI did not finish its answer. Your simulation is unchanged. Press Generate to try again.',
  'create.aiNoAnswer': 'The AI did not answer. Wait a minute and try again.',
  'create.aiNoAnswerRemix': 'The AI did not answer. Your simulation is unchanged. Wait a minute and try again.',
  'create.remixNotConfigured': 'Remix endpoint is not configured (VITE_SIMULATION_REMIX_URL).',
  'create.noChangesNeeded': 'The AI changed nothing. What you asked for may already be there. If it is not, ask in other words.',

  // DynamicSimulation page
  'dynamic.loading': 'Loading simulation...',
  'dynamic.noSimulationHeading': 'No Simulation Loaded',
  'dynamic.noSimulationBody': 'No simulation configuration was provided. Please create a new simulation or upload a JSON file.',
  'dynamic.goHome': 'Go Home',
  'dynamic.notSavedHere': 'This simulation is not saved in this browser. Simulations are saved only in the browser that made them.',
  'dynamic.notFoundHeading': 'Page not found',
  'dynamic.notFoundBody': 'There is no page at this address.',

  // Simulation list item
  'list.untitled': 'Untitled Simulation',
  'list.noDescription': 'No description',
  'list.newSimulation': 'New Simulation',
  'list.remixedFrom': 'Remixed from Simulation {id}',
  'list.delete': 'Delete',
  'list.deleteConfirm': 'Delete "{title}" from this browser? This cannot be undone.',

  // Relative time
  'time.justNow': 'just now',
  'time.minAgo': '{n} min ago',
  'time.minsAgo': '{n} mins ago',
  'time.hrAgo': '{n} hr ago',
  'time.hrsAgo': '{n} hrs ago',
  'time.dayAgo': '{n} day ago',
  'time.daysAgo': '{n} days ago',
  'time.wkAgo': '{n} wk ago',
  'time.wksAgo': '{n} wks ago',
  'time.moAgo': '{n} mo ago',
  'time.mosAgo': '{n} mos ago',
  'time.yrAgo': '{n} yr ago',
  'time.yrsAgo': '{n} yrs ago',

  // Simulation header
  'header.export': 'Export',
  'header.exportTitle': 'Save this simulation as a file, to keep or to send to another teacher',
  'header.remix': 'Remix',
  'header.editJson': 'Edit JSON',

  // Beta notice (contract item Z). The tag is in the nav bar on every page;
  // the box line is in SimInfoBox; the create hint sits by every prompt field.
  // All three point at /docs/facing#beta. Name kinds of error here, never a
  // specific bug, so that a fix does not make the notice false.
  'beta.tag': 'Beta',
  'beta.tagTitle': 'GIST is in beta: what to expect',
  'beta.boxLine': 'GIST is in beta. Shapes and motion are approximate, and a simulation made by AI can look right and still be wrong. Check it before you teach with it.',
  'beta.boxLink': 'What to expect',
  'beta.createHint': 'GIST is in beta. Prompts that describe one setup work best. If the result is wrong, generate it again or use Remix to fix one thing.',
} as const;

export type TranslationKey = keyof typeof en;
