import { ClerkProvider } from '@clerk/react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './style.css'

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

createRoot(document.getElementById('root')).render(
  publishableKey && publishableKey !== 'pk_test_replace_me' ? (
    <ClerkProvider publishableKey={publishableKey}>
      <App />
    </ClerkProvider>
  ) : (
    <main className="signin">
      <h1>Application Tracker</h1>
      <p role="alert">
        Set VITE_CLERK_PUBLISHABLE_KEY in client/.env to enable sign-in.
      </p>
    </main>
  ),
)
