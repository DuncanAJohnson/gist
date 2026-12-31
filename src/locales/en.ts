export const en = {
  // Navigation
  'nav.appTitle': 'Generative Interactive Simulations for Teaching',
  'nav.libraryLink': 'Simulation Library',
  'nav.createButton': 'Create New Simulation',

  // Home page
  'home.heroPrompt': 'What physics concept do you want to simulate today?',
  'home.topThisWeek': 'Top Endorsed This Week',
  'home.browseAll': 'Browse all published simulations →',
  'home.loading': 'Loading...',
  'home.emptyTopWeek': 'No endorsed simulations yet this week. Create one and endorse it to get started!',
  'home.saveFailed': 'Failed to save simulation. Please try again.',
  'controls.lockedHint': 'Press Reset (⟲) to change these settings.',

  // Library page
  'library.heading': 'Simulation Library',
  'library.sortLabel': 'Sort:',
  'library.sortMostEndorsed': 'Most Endorsed',
  'library.sortRecent': 'Recent',
  'library.windowLabel': 'Window:',
  'library.windowThisWeek': 'This Week',
  'library.windowAllTime': 'All Time',
  'library.loading': 'Loading simulations...',
  'library.empty': 'No published simulations yet.',

  // Create simulation modal
  'create.modalTitle': 'Create New Simulation',
  'create.modalSubtitle': 'Describe the physics simulation you would like to create',
  'create.toggleUseAi': 'Use AI instead',
  'create.toggleUseJson': 'Create from JSON',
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
  'create.jsonPlaceholder': 'Paste JSON simulation configuration here...',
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

  // Simulation list item
  'list.untitled': 'Untitled Simulation',
  'list.noDescription': 'No description',
  'list.newSimulation': 'New Simulation',
  'list.remixedFrom': 'Remixed from Simulation {id}',
  'list.endorse': 'Endorse',
  'list.removeEndorsement': 'Remove endorsement',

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
  'header.publish': 'Publish',
  'header.published': 'Published ✓',
  'header.publishedTooltip': 'Only the publisher can unpublish this simulation',
  'header.giveFeedback': 'Give Feedback',
  'header.remix': 'Remix',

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
