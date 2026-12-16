import { clerkMiddleware } from '@clerk/express'
import express from 'express'
import { handleError, HttpError } from './middleware/errors.js'
import { applicationRoutes } from './routes/applications.js'

export function createApp({ applications, clerkOptions }) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(
    '/api/applications',
    clerkMiddleware(clerkOptions),
    applicationRoutes(applications),
  )
  app.use((_req, _res, next) => next(new HttpError(404, 'Route not found.')))
  app.use(handleError)
  return app
}
