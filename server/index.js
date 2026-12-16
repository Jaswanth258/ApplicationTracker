import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createApp } from './app.js'
import { connectDatabase } from './db.js'

const {
  CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY,
  MONGODB_URI,
  MONGODB_DATABASE = 'applicationtracker',
  APP_ORIGIN = 'http://localhost:5173',
} = process.env

async function start() {
  if (!CLERK_PUBLISHABLE_KEY || !CLERK_SECRET_KEY || !MONGODB_URI) {
    throw new Error('Set the Clerk keys and MongoDB URI in server/.env.')
  }
  const dataDirectory = process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, 'ApplicationTracker')
    : join(homedir(), '.applicationtracker')
  const uploadDirectory = join(dataDirectory, 'private-uploads')
  await mkdir(uploadDirectory, { recursive: true, mode: 0o700 })

  const database = await connectDatabase(MONGODB_URI, MONGODB_DATABASE)
  const app = createApp({
    applications: database.applications,
    resumes: database.resumes,
    uploadDirectory,
    clerkOptions: {
      publishableKey: CLERK_PUBLISHABLE_KEY,
      secretKey: CLERK_SECRET_KEY,
      authorizedParties: [APP_ORIGIN],
    },
  })
  const server = app.listen(3001, '127.0.0.1', () => {
    console.info('ApplicationTracker API listening on http://127.0.0.1:3001')
  })
  server.on('error', async (error) => {
    console.error('Could not listen:', error.code)
    await database.close()
    process.exitCode = 1
  })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => database.close()))
  }
}

start().catch((error) => {
  console.error('Could not start ApplicationTracker:', error.message)
  process.exitCode = 1
})
