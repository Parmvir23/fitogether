import React from 'react'
import ReactDOM from 'react-dom/client'
import AuthGate from './AuthGate'
import './styles.css'
import './game.css'
import './experience.css'
import './interface-controls.css'
import './typography.css'
import './calendar-layout.css'
import './admin-layout.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><AuthGate /></React.StrictMode>,
)
