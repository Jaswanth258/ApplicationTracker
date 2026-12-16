import { json, Router } from 'express'
import { ObjectId } from 'mongodb'
import {
  applicationPatchSchema,
  applicationSchema,
  applicationView,
} from '../models/application.js'
import { requireSession } from '../middleware/auth.js'
import { HttpError } from '../middleware/errors.js'

export function applicationRoutes(applications) {
  const router = Router()
  const readDetails = json({ limit: '16kb' })
  router.use(requireSession)

  router.get('/', async (_req, res) => {
    const items = await applications
      .find({ userId: res.locals.userId })
      .sort({ createdAt: -1, _id: -1 })
      .toArray()
    res.json({ applications: items.map(applicationView) })
  })

  router.post('/', readDetails, async (req, res) => {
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

  router.patch('/:id', readDetails, async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) {
      throw new HttpError(400, 'Invalid application ID.')
    }
    const changes = applicationPatchSchema.parse(req.body)
    const updated = await applications.findOneAndUpdate(
      { _id: new ObjectId(req.params.id), userId: res.locals.userId },
      { $set: changes },
      { returnDocument: 'after' },
    )
    if (!updated) throw new HttpError(404, 'Application not found.')
    res.json({ application: applicationView(updated) })
  })

  return router
}
