import { z } from 'zod'

export const applicationSchema = z.strictObject({
  company: z.string().trim().min(1, 'Enter a company name.').max(120),
  role: z.string().trim().min(1, 'Enter a role.').max(120),
  type: z.enum(['Job', 'Internship']),
  appliedOn: z.iso.date(),
  stage: z.enum(['Applied', 'Assessment', 'Interview']),
  status: z.enum(['In progress', 'Offer received', 'Rejected', 'Withdrawn']),
})

export const applicationPatchSchema = applicationSchema
  .partial()
  .extend({
    resumeId: z
      .string()
      .regex(/^[a-f0-9]{24}$/i, 'Invalid resume ID.')
      .nullable()
      .optional(),
  })
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'Change at least one application field.',
  })

export function applicationView(record) {
  const {
    _id,
    company,
    role,
    type,
    appliedOn,
    stage,
    status,
    resumeId,
    createdAt,
  } = record
  return {
    id: _id.toHexString(),
    company,
    role,
    type,
    appliedOn,
    stage,
    status,
    resumeId: resumeId?.toHexString() ?? null,
    createdAt,
  }
}
