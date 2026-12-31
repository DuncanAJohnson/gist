import type { TranslationKey } from './en';

export const da: Record<TranslationKey, string> = {
  // Navigation
  'nav.appTitle': 'Generative Interaktive Simuleringer til Undervisning',
  'nav.createButton': 'Opret Ny Simulering',

  // Home page
  'home.heroPrompt': 'Forestil dig en scene, der hjælper dine elever med at udforske fysikken bag kraft og bevægelse. Beskriv den.',
  'home.welcomeNew': 'Ny bruger af GIST?',
  'home.welcomeLink': 'Start her (på engelsk)',
  'home.welcomeDismiss': 'Jeg er klar',
  'home.welcomeDismissTitle': 'Skjul denne besked',
  'home.loading': 'Indlæser...',
  'home.mySimulations': 'Mine simuleringer',
  'home.mySimulationsNote': 'Gemt kun i denne browser. De vises ikke på en anden computer, og de forsvinder, hvis browserens data ryddes.',
  'home.emptyMine': 'Ingen gemte simuleringer endnu. Skriv en prompt ovenfor for at lave en.',
  'home.saveFailed': 'Kunne ikke gemme simuleringen. Prøv venligst igen.',
  'storage.full': 'Browserens lager er fuldt. Slet gemte simuleringer på forsiden, og prøv igen.',
  'controls.lockedHint': 'Tryk på Reset (⟲) for at ændre disse indstillinger.',

  // Importér en simulering (den anden side af opret-dialogen)
  'import.button': 'Importér',
  'import.buttonTitle': 'Åbn en simuleringsfil, som nogen har sendt dig',
  'import.title': 'Importér en Simulering',
  'import.subtitle': 'Åbn en fil, som en anden lærer har eksporteret fra GIST. Du får din egen kopi.',
  'import.chooseFile': 'Vælg en fil',
  'import.orPaste': 'Eller indsæt teksten til en simulering:',
  'import.importText': 'Importér denne tekst',
  'import.emptyFile': 'Der er ingen tekst i denne fil.',
  'import.unreadable': 'Filen kunne ikke læses. Prøv at gemme den igen, og vælg den så igen.',
  'import.wouldNotOpen': 'Denne simulering ville ikke kunne åbnes, så den blev ikke gemt: {problem}.',

  // Create simulation modal
  'create.modalTitle': 'Opret Ny Simulering',
  'create.modalSubtitle': 'Beskriv den fysiksimulering du gerne vil oprette',
  'create.toggleUseAi': 'Brug AI i stedet',
  'create.toggleUseJson': 'Importér en simulering',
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
  'create.jsonPlaceholder': 'Indsæt simuleringens tekst (JSON) her...',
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
  'dynamic.notSavedHere': 'Denne simulering er ikke gemt i denne browser. Simuleringer gemmes kun i den browser, der lavede dem.',
  'dynamic.notFoundHeading': 'Siden blev ikke fundet',
  'dynamic.notFoundBody': 'Der er ingen side på denne adresse.',

  // Simulation list item
  'list.untitled': 'Unavngivet Simulering',
  'list.noDescription': 'Ingen beskrivelse',
  'list.newSimulation': 'Ny Simulering',
  'list.remixedFrom': 'Remixet fra Simulering {id}',
  'list.delete': 'Slet',
  'list.deleteConfirm': 'Slet "{title}" fra denne browser? Det kan ikke fortrydes.',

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
  'header.export': 'Eksportér',
  'header.exportTitle': 'Gem denne simulering som en fil, som du kan beholde eller sende til en anden lærer',
  'header.remix': 'Remix',
  'header.editJson': 'Rediger JSON',

  // Beta notice. DRAFT Danish written by a model (2026-12-12), not yet
  // checked by a Danish speaker.
  'beta.tag': 'Beta',
  'beta.tagTitle': 'GIST er en betaversion: hvad du kan forvente',
  'beta.boxLine': 'GIST er en betaversion. Former og bevægelser er tilnærmede, og en simulering lavet af AI kan se rigtig ud og stadig være forkert. Tjek den, før du underviser med den.',
  'beta.boxLink': 'Hvad du kan forvente',
  'beta.createHint': 'GIST er en betaversion. Prompter, der beskriver én opstilling, virker bedst. Hvis resultatet er forkert, så generér det igen, eller brug Remix til at rette én ting.',
};
