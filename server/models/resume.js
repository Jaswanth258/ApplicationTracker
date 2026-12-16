import { z } from 'zod'

export const resumeUploadSchema = z.strictObject({
  label: z.string().trim().min(1, 'Enter a resume version label.').max(120),
})

export function resumeView({ _id, label, size, createdAt }) {
  return { id: _id.toHexString(), label, size, createdAt }
}
