import { clerkMiddleware } from '@clerk/express'
import express from 'express'
import { handleError, HttpError } from './middleware/errors.js'
import { applicationRoutes } from './routes/applications.js'
import { resumeRoutes } from './routes/resumes.js'

export function createApp({
  applications,
  resumes,
  uploadDirectory,
  clerkOptions,
}) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(['/api/applications', '/api/resumes'], clerkMiddleware(clerkOptions))
  app.use('/api/applications', applicationRoutes({ applications, resumes }))
  app.use('/api/resumes', resumeRoutes({ resumes, uploadDirectory }))
  app.use((_req, _res, next) => next(new HttpError(404, 'Route not found.')))
  app.use(handleError)
  return app
}
