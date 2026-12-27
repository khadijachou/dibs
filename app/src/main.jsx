import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './styles.css'
import './theme-dark.css'
import './chunky.css' // Dibs 2.0 chunky components; shares the primary button and bubble skin with onboarding
import './theme-light.css' // scoped to :root[data-theme="light"], set before the first paint in index.html
import './so.css' // Sold out for now + Notify me (greyed tiles, the watch Notify row, the Back in stock banner)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
