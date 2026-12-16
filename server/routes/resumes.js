import { randomUUID } from 'node:crypto'
import { open, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { Router } from 'express'
import { ObjectId } from 'mongodb'
import multer from 'multer'
import { requireSession } from '../middleware/auth.js'
import { HttpError } from '../middleware/errors.js'
import { resumeUploadSchema, resumeView } from '../models/resume.js'

const pdfSignature = Buffer.from('%PDF-')
const storedPdfKey = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.pdf$/i
const parseUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 512 },
}).single('resume')

function readUpload(req, res, next) {
  if (!req.is('multipart/form-data')) {
    return next(new HttpError(400, 'Choose a PDF to upload.'))
  }
  parseUpload(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') {
      return next(new HttpError(413, 'The PDF must be 5 MB or smaller.'))
    }
    if (error) {
      return next(new HttpError(400, 'Submit one PDF and one version label.'))
    }
    next()
  })
}

export function resumeRoutes({ resumes, uploadDirectory }) {
  const router = Router()
  router.use(requireSession)

  router.get('/', async (_req, res) => {
    const items = await resumes
      .find({ userId: res.locals.userId })
      .sort({ createdAt: -1, _id: -1 })
      .project({ label: 1, size: 1, createdAt: 1 })
      .toArray()
    res.json({ resumes: items.map(resumeView) })
  })

  router.get('/:id/download', async (req, res, next) => {
    if (!ObjectId.isValid(req.params.id)) {
      throw new HttpError(400, 'Invalid resume ID.')
    }
    const resume = await resumes.findOne(
      { _id: new ObjectId(req.params.id), userId: res.locals.userId },
      { projection: { fileKey: 1 } },
    )
    if (!resume || !storedPdfKey.test(resume.fileKey)) {
      throw new HttpError(404, 'Resume not found.')
    }
    res.sendFile(
      resume.fileKey,
      {
        root: uploadDirectory,
        cacheControl: false,
        lastModified: false,
        acceptRanges: false,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline; filename="resume.pdf"',
          'X-Content-Type-Options': 'nosniff',
        },
      },
      (error) => {
        if (error?.statusCode === 404)
          return next(new HttpError(404, 'Resume not found.'))
        if (error) next(error)
      },
    )
  })

  router.post('/', readUpload, async (req, res) => {
    const { label } = resumeUploadSchema.parse(req.body)
    const file = req.file
    if (!file?.buffer.subarray(0, pdfSignature.length).equals(pdfSignature)) {
      throw new HttpError(400, 'Choose a valid PDF file.')
    }

    const record = {
      _id: new ObjectId(),
      userId: res.locals.userId,
      label,
      fileKey: `${randomUUID()}.pdf`,
      size: file.size,
      createdAt: new Date(),
    }
    const filePath = join(uploadDirectory, record.fileKey)
    const handle = await open(filePath, 'wx', 0o600)
    try {
      try {
        await handle.writeFile(file.buffer)
      } finally {
        await handle.close()
      }
      await resumes.insertOne(record)
    } catch (error) {
      try {
        await unlink(filePath)
      } catch (cleanupError) {
        console.error(
          'Could not clean up incomplete resume upload:',
          cleanupError.code,
        )
      }
      throw error
    }
    res.status(201).json({ resume: resumeView(record) })
  })

  return router
}
