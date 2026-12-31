import type { TranslationKey } from './en';

export const da: Record<TranslationKey, string> = {
  // Navigation
  'nav.appTitle': 'Generative Interaktive Simuleringer til Undervisning',
  'nav.libraryLink': 'Simuleringsbibliotek',
  'nav.createButton': 'Opret Ny Simulering',

  // Home page
  'home.heroPrompt': 'Hvilket fysisk begreb vil du simulere i dag?',
  'home.topThisWeek': 'Mest Anbefalede Denne Uge',
  'home.browseAll': 'Gennemse alle publicerede simuleringer →',
  'home.loading': 'Indlæser...',
  'home.emptyTopWeek': 'Ingen anbefalede simuleringer endnu denne uge. Opret en og anbefal den for at komme i gang!',
  'home.saveFailed': 'Kunne ikke gemme simuleringen. Prøv venligst igen.',
  'controls.lockedHint': 'Tryk på Reset (⟲) for at ændre disse indstillinger.',

  // Library page
  'library.heading': 'Simuleringsbibliotek',
  'library.sortLabel': 'Sortér:',
  'library.sortMostEndorsed': 'Mest Anbefalede',
  'library.sortRecent': 'Nyeste',
  'library.windowLabel': 'Periode:',
  'library.windowThisWeek': 'Denne Uge',
  'library.windowAllTime': 'Hele Tiden',
  'library.loading': 'Indlæser simuleringer...',
  'library.empty': 'Ingen publicerede simuleringer endnu.',

  // Create simulation modal
  'create.modalTitle': 'Opret Ny Simulering',
  'create.modalSubtitle': 'Beskriv den fysiksimulering du gerne vil oprette',
  'create.toggleUseAi': 'Brug AI i stedet',
  'create.toggleUseJson': 'Opret fra JSON',
  'create.emptyHeading': 'Opret en Simulering',
  'create.emptyBody': 'Beskriv den fysiksimulering du gerne vil oprette.',
  'create.examplePromptsLabel': 'Eksempler på prompts:',
  'create.example1': '"Affyr en raket ud i rummet"',
  'create.example2': '"Få et græskar til at rulle ned ad en bakke"',
  'create.example3': '"Vis et sammenstød mellem to objekter"',
  'create.generating': 'Genererer simulering…',
  'create.connecting': 'Forbinder…',
  'create.finalizing': 'Færdiggør…',
  'create.done': 'Færdig',
  'create.regeneratingFromScratch': 'Genererer forfra…',
  'create.jsonPlaceholder': 'Indsæt JSON-simuleringskonfiguration her...',
  'create.jsonMissingFields': 'JSON skal have felterne "title" og "objects"',
  'create.invalidJson': 'Ugyldig JSON: {message}',
  'create.unknownError': 'Ukendt fejl',
  'create.createSimulation': 'Opret Simulering',
  'create.placeholderEdits': 'Beskriv dine ændringer...',
  'create.placeholderSimulation': 'Beskriv din simulering...',
  'create.generate': 'Generér',
  'create.jsonDetected': '✓ JSON-simulering opdaget!',
  'create.noJsonFound': 'AI\'en blev ikke færdig med sit svar. Intet er gemt. Tryk på Generér for at prøve igen.',
  'create.noJsonFoundRemix': 'AI\'en blev ikke færdig med sit svar. Din simulering er uændret. Tryk på Generér for at prøve igen.',
  'create.aiNoAnswer': 'AI\'en svarede ikke. Vent et minut, og prøv igen.',
  'create.aiNoAnswerRemix': 'AI\'en svarede ikke. Din simulering er uændret. Vent et minut, og prøv igen.',
  'create.remixNotConfigured': 'Remix-endepunktet er ikke konfigureret (VITE_SIMULATION_REMIX_URL).',
  'create.noChangesNeeded': 'AI\'en ændrede ikke noget. Det, du bad om, er der måske allerede. Hvis ikke, så spørg med andre ord.',

  // DynamicSimulation page
  'dynamic.loading': 'Indlæser simulering...',
  'dynamic.noSimulationHeading': 'Ingen Simulering Indlæst',
  'dynamic.noSimulationBody': 'Ingen simuleringskonfiguration blev angivet. Opret venligst en ny simulering eller upload en JSON-fil.',
  'dynamic.goHome': 'Gå til Forsiden',

  // Simulation list item
  'list.untitled': 'Unavngivet Simulering',
  'list.noDescription': 'Ingen beskrivelse',
  'list.newSimulation': 'Ny Simulering',
  'list.remixedFrom': 'Remixet fra Simulering {id}',
  'list.endorse': 'Anbefal',
  'list.removeEndorsement': 'Fjern anbefaling',

  // Relative time
  'time.justNow': 'lige nu',
  'time.minAgo': '{n} min siden',
  'time.minsAgo': '{n} min siden',
  'time.hrAgo': '{n} time siden',
  'time.hrsAgo': '{n} timer siden',
  'time.dayAgo': '{n} dag siden',
  'time.daysAgo': '{n} dage siden',
  'time.wkAgo': '{n} uge siden',
  'time.wksAgo': '{n} uger siden',
  'time.moAgo': '{n} måned siden',
  'time.mosAgo': '{n} måneder siden',
  'time.yrAgo': '{n} år siden',
  'time.yrsAgo': '{n} år siden',

  // Simulation header
  'header.publish': 'Publicér',
  'header.published': 'Publiceret ✓',
  'header.publishedTooltip': 'Kun udgiveren kan afpublicere denne simulering',
  'header.giveFeedback': 'Giv Feedback',
  'header.remix': 'Remix',

  // Beta notice. DRAFT Danish written by a model (2026-12-12), not yet
  // checked by a Danish speaker.
  'beta.tag': 'Beta',
  'beta.tagTitle': 'GIST er en betaversion: hvad du kan forvente',
  'beta.boxLine': 'GIST er en betaversion. Former og bevægelser er tilnærmede, og en simulering lavet af AI kan se rigtig ud og stadig være forkert. Tjek den, før du underviser med den.',
  'beta.boxLink': 'Hvad du kan forvente',
  'beta.createHint': 'GIST er en betaversion. Prompter, der beskriver én opstilling, virker bedst. Hvis resultatet er forkert, så generér det igen, eller brug Remix til at rette én ting.',
};
