import { json, Router } from 'express'
import { applicationSchema, applicationView } from '../models/application.js'
import { requireSession } from '../middleware/auth.js'

export function applicationRoutes(applications) {
  const router = Router()
  router.use(requireSession)

  router.get('/', async (_req, res) => {
    const items = await applications
      .find({ userId: res.locals.userId })
      .sort({ createdAt: -1, _id: -1 })
      .toArray()
    res.json({ applications: items.map(applicationView) })
  })

  router.post('/', json({ limit: '16kb' }), async (req, res) => {
    const details = applicationSchema.parse(req.body)
    const record = {
      ...details,
      userId: res.locals.userId,
      createdAt: new Date(),
    }
    const { insertedId } = await applications.insertOne(record)
    res
      .status(201)
      .json({ application: applicationView({ ...record, _id: insertedId }) })
  })

  return router
}
