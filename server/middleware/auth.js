import { getAuth } from '@clerk/express'
import { HttpError } from './errors.js'

export function requireSession(req, res, next) {
  const { isAuthenticated, userId } = getAuth(req)
  if (!isAuthenticated || !userId) {
    throw new HttpError(401, 'Sign in to continue.')
  }
  res.locals.userId = userId
  next()
}
