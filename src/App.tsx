import { lazy, Suspense, useLayoutEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import Navigation from './components/Navigation'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import TwoBoxesSimulation from './simulations/TwoBoxesSimulation'
import BoxOnFloorSimulation from './simulations/BoxOnFloorSimulation'
import TossBallSimulation from './simulations/TossBallSimulation'
import ProjectileVelocityComponentsSimulation from './simulations/ProjectileVelocityComponentsSimulation'
import BowlingBallAndFeatherSimulation from './simulations/BowlingBallAndFeatherSimulation'
import MonkeyAndAppleSimulation from './simulations/MonkeyAndAppleSimulation'
import RampSlideSimulation from './simulations/RampSlideSimulation'
import AppliedForce2DSimulation from './simulations/AppliedForce2DSimulation'
import RampEnergySimulation from './simulations/RampEnergySimulation'
import CupCatchSimulation from './simulations/CupCatchSimulation'
import WagonStopSimulation from './simulations/WagonStopSimulation'
import AristotleBenchesSimulation from './simulations/AristotleBenchesSimulation'
import MarbleOffTableSimulation from './simulations/MarbleOffTableSimulation'
import OffCanvasDemoSimulation from './simulations/OffCanvasDemoSimulation'
import FacingRampsSimulation from './simulations/FacingRampsSimulation'
import DemoSimulation from './simulations/DemoSimulation'
import { DEMO_SIMULATIONS, type DemoSimulationId } from './simulations/demoSimulations'
import DynamicSimulation from './pages/DynamicSimulation'
import { CreateSimulationProvider } from './contexts/CreateSimulationContext'
import { LanguageProvider } from './contexts/LanguageContext'

// Docs pages are lazy-loaded — mermaid is a chunky dep we don't want in the main bundle.
const DocsIndex = lazy(() => import('./pages/docs/DocsIndex'))
const Welcome = lazy(() => import('./pages/docs/Welcome'))
const Tour = lazy(() => import('./pages/docs/Tour'))
const Facing = lazy(() => import('./pages/docs/Facing'))
const WhereThingsStart = lazy(() => import('./pages/docs/WhereThingsStart'))
const JsonRead = lazy(() => import('./pages/docs/JsonRead'))
const JsonChange = lazy(() => import('./pages/docs/JsonChange'))
const JsonHelp = lazy(() => import('./pages/docs/JsonHelp'))
const Pictures = lazy(() => import('./pages/docs/Pictures'))

function DocsFallback() {
  return (
    <div className="max-w-7xl mx-auto px-6 py-16 text-center text-gray-500">
      Loading docs…
    </div>
  )
}

/**
 * A link opens a page at its top. Without this the new page keeps the old
 * page's scroll position, so "Where next?" at the foot of the Welcome page
 * opened every page part way down (VM, 2026-12-30). Back and Forward keep the
 * browser's own position, and a link with a # is left to its page.
 */
function ScrollToTop() {
  const { pathname, hash } = useLocation()
  const how = useNavigationType()
  useLayoutEffect(() => {
    if (how !== 'POP' && !hash) window.scrollTo(0, 0)
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

function AppContent() {
  return (
    <>
      <ScrollToTop />
      <Navigation />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/simulation/two-boxes" element={<TwoBoxesSimulation />} />
        <Route path="/simulation/box-on-floor" element={<BoxOnFloorSimulation />} />
        <Route path="/simulation/toss-ball" element={<TossBallSimulation />} />
        <Route path="/simulation/projectile-velocity-components" element={<ProjectileVelocityComponentsSimulation />} />
        <Route path="/simulation/bowling-ball-and-feather" element={<BowlingBallAndFeatherSimulation />} />
        <Route path="/simulation/monkey-and-apple" element={<MonkeyAndAppleSimulation />} />
        <Route path="/simulation/ramp-slide" element={<RampSlideSimulation />} />
        <Route path="/simulation/applied-force-2d" element={<AppliedForce2DSimulation />} />
        <Route path="/simulation/ramp-energy" element={<RampEnergySimulation />} />
        <Route path="/simulation/cup-catch" element={<CupCatchSimulation />} />
        <Route path="/simulation/wagon-stop" element={<WagonStopSimulation />} />
        <Route path="/simulation/aristotle-benches" element={<AristotleBenchesSimulation />} />
        <Route path="/simulation/marble-off-table" element={<MarbleOffTableSimulation />} />
        <Route path="/simulation/off-canvas-demo" element={<OffCanvasDemoSimulation />} />
        <Route path="/simulation/facing-ramps" element={<FacingRampsSimulation />} />
        {(Object.keys(DEMO_SIMULATIONS) as DemoSimulationId[]).map((id) => (
          <Route key={id} path={`/simulation/demo-${id}`} element={<DemoSimulation id={id} />} />
        ))}
        <Route path="/simulation/dynamic" element={<DynamicSimulation />} />
        <Route path="/simulation/:id" element={<DynamicSimulation />} />
        <Route
          path="/docs"
          element={<Suspense fallback={<DocsFallback />}><DocsIndex /></Suspense>}
        />
        <Route
          path="/docs/welcome"
          element={<Suspense fallback={<DocsFallback />}><Welcome /></Suspense>}
        />
        <Route
          path="/docs/tour"
          element={<Suspense fallback={<DocsFallback />}><Tour /></Suspense>}
        />
        <Route
          path="/docs/facing"
          element={<Suspense fallback={<DocsFallback />}><Facing /></Suspense>}
        />
        <Route
          path="/docs/where-things-start"
          element={<Suspense fallback={<DocsFallback />}><WhereThingsStart /></Suspense>}
        />
        <Route
          path="/docs/json-read"
          element={<Suspense fallback={<DocsFallback />}><JsonRead /></Suspense>}
        />
        <Route
          path="/docs/json-change"
          element={<Suspense fallback={<DocsFallback />}><JsonChange /></Suspense>}
        />
        <Route
          path="/docs/json-help"
          element={<Suspense fallback={<DocsFallback />}><JsonHelp /></Suspense>}
        />
        <Route
          path="/docs/pictures"
          element={<Suspense fallback={<DocsFallback />}><Pictures /></Suspense>}
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}

function App() {
  return (
    <Router>
      <LanguageProvider>
        <CreateSimulationProvider>
          <div className="min-h-screen bg-gray-100">
            <AppContent />
          </div>
        </CreateSimulationProvider>
      </LanguageProvider>
    </Router>
  )
}

export default App

