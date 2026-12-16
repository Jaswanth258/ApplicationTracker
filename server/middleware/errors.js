import { ZodError } from 'zod'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function handleError(error, _req, res, next) {
  if (res.headersSent) return next(error)
  if (error instanceof HttpError)
    return res.status(error.status).json({ error: error.message })
  if (error instanceof ZodError) {
    const fields = error.issues
      .filter((issue) => issue.path.length)
      .map(({ path, message }) => ({ field: path.join('.'), message }))
    return res
      .status(400)
      .json({ error: 'Check the application details.', fields })
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request contains invalid JSON.' })
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The request is too large.' })
  }
  console.error('Application API error:', error.name)
  return res.status(500).json({ error: 'Something went wrong. Try again.' })
}
