import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { ObjectId } from 'mongodb'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { createApp } from './app.js'
import { connectDatabase } from './db.js'

const origin = 'http://localhost:5173'
const clerkHost = 'fixture.clerk.accounts.dev'
const publishableKey = `pk_test_${Buffer.from(clerkHost + '$').toString('base64')}`
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
})
const sample = {
  company: 'Frigga Cloud',
  role: 'Software Developer Intern',
  type: 'Internship',
  appliedOn: '2026-12-15',
  stage: 'Assessment',
  status: 'In progress',
}
const samplePdf = Buffer.from('%PDF-1.4\n%%EOF\n')

let mongod
let database
let server
let url
let uploadDirectory

function tokenFor(userId, { expiresIn = 60, authorizedParty = origin } = {}) {
  const now = Math.floor(Date.now() / 1000)
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  // Match the session-token category expected by the Clerk SDK.
  const header = encode({
    alg: 'RS256',
    typ: 'JWT',
    kid: 'test-key',
    cat: 'cl_B7d4PD111AAA',
  })
  const claims = encode({
    iss: `https://${clerkHost}`,
    sub: userId,
    sid: `sess_${userId}`,
    azp: authorizedParty,
    iat: now - 120,
    nbf: now - 120,
    exp: now + expiresIn,
  })
  const unsigned = `${header}.${claims}`
  return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')}`
}

before(
  async () => {
    mongod = await MongoMemoryServer.create({ binary: { version: '7.0.24' } })
    database = await connectDatabase(mongod.getUri(), 'applicationtracker_test')
    uploadDirectory = await mkdtemp(
      join(tmpdir(), 'applicationtracker-uploads-'),
    )
    server = createApp({
      applications: database.applications,
      resumes: {
        find: database.resumes.find.bind(database.resumes),
        findOne: database.resumes.findOne.bind(database.resumes),
        async insertOne(record) {
          if (record.label === 'Simulated database failure') {
            throw new Error('Test database failure')
          }
          return database.resumes.insertOne(record)
        },
      },
      uploadDirectory,
      clerkOptions: {
        publishableKey,
        secretKey: 'sk_test_local_fixture',
        jwtKey: publicKey.export({ format: 'pem', type: 'spki' }),
        authorizedParties: [origin],
      },
    }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = `http://127.0.0.1:${server.address().port}`
  },
  { timeout: 240_000 },
)

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  await database?.close()
  await mongod?.stop()
  if (uploadDirectory) {
    const names = await readdir(uploadDirectory)
    await Promise.all(names.map((name) => unlink(join(uploadDirectory, name))))
    await rmdir(uploadDirectory)
  }
})

async function request({
  method = 'GET',
  resource = 'applications',
  token,
  body,
  id,
} = {}) {
  const path = id === undefined ? resource : `${resource}/${id}`
  const multipart = body instanceof FormData
  const response = await fetch(`${url}/api/${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body !== undefined &&
        !multipart && { 'Content-Type': 'application/json' }),
    },
    body: multipart || typeof body === 'string' ? body : JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
}

function uploadResume(
  token,
  { label = 'SWE Intern Resume v3', contents = samplePdf } = {},
) {
  const body = new FormData()
  body.set('label', label)
  body.set(
    'resume',
    new Blob([contents], { type: 'application/pdf' }),
    'personal-filename.pdf',
  )
  return request({ method: 'POST', resource: 'resumes', token, body })
}

test('limits each account to its own saved applications', async () => {
  const alice = tokenFor('user_alice')
  const bob = tokenFor('user_bob')
  const created = await request({ method: 'POST', token: alice, body: sample })
  assert.equal(created.status, 201)
  assert.equal(created.body.application.company, sample.company)
  assert.ok(created.body.application.id)

  const bobBefore = await request({ token: bob })
  assert.equal(bobBefore.status, 200)
  assert.deepEqual(bobBefore.body.applications, [])
  const bobCreated = await request({
    method: 'POST',
    token: bob,
    body: { ...sample, company: 'Example Company' },
  })
  assert.equal(bobCreated.status, 201)

  const firstList = await request({ token: alice })
  const secondList = await request({ token: bob })
  assert.equal(firstList.status, 200)
  assert.equal(secondList.status, 200)
  assert.deepEqual(firstList.body.applications, [created.body.application])
  assert.deepEqual(secondList.body.applications, [bobCreated.body.application])
  assert.equal(
    await database.applications.countDocuments({ userId: 'user_alice' }),
    1,
  )
  assert.equal(
    await database.applications.countDocuments({ userId: 'user_bob' }),
    1,
  )
})

test('rejects missing, invalid, expired, or unauthorized-origin tokens', async () => {
  assert.equal((await request()).status, 401)
  assert.equal((await request({ method: 'POST', body: sample })).status, 401)
  assert.equal((await request({ method: 'POST', body: '{' })).status, 401)
  assert.equal((await request({ token: 'invalid' })).status, 401)
  assert.equal(
    (await request({ token: tokenFor('user_alice', { expiresIn: -60 }) }))
      .status,
    401,
  )
  const otherOrigin = tokenFor('user_alice', {
    authorizedParty: 'https://example.com',
  })
  assert.equal((await request({ token: otherOrigin })).status, 401)
})

test('rejects invalid fields, invalid JSON, and ownership supplied by the client', async () => {
  const token = tokenFor('user_validation')
  const recordCount = await database.applications.countDocuments()
  const invalidBodies = [
    { ...sample, company: ' ' },
    { ...sample, stage: 'Hired' },
    { ...sample, appliedOn: '2026-02-30' },
    { ...sample, userId: 'user_alice' },
    '{',
  ]
  for (const body of invalidBodies) {
    assert.equal((await request({ method: 'POST', token, body })).status, 400)
  }
  assert.equal(
    await database.applications.countDocuments({ userId: 'user_validation' }),
    0,
  )
  assert.equal(await database.applications.countDocuments(), recordCount)
})

test('each account can edit its own application and cannot edit the other account’s application', async () => {
  const alice = tokenFor('user_edit_alice')
  const bob = tokenFor('user_edit_bob')
  const first = await request({ method: 'POST', token: alice, body: sample })
  const second = await request({
    method: 'POST',
    token: bob,
    body: { ...sample, company: 'Example Company' },
  })
  assert.equal(first.status, 201)
  assert.equal(second.status, 201)
  const a = first.body.application
  const b = second.body.application

  const edit = (token, id, body) =>
    request({ method: 'PATCH', token, id, body })
  const aliceEdit = await edit(alice, a.id, { stage: 'Interview' })
  assert.deepEqual(aliceEdit, {
    status: 200,
    body: { application: { ...a, stage: 'Interview' } },
  })
  const bobEdit = await edit(bob, b.id, { status: 'Withdrawn' })
  assert.deepEqual(bobEdit, {
    status: 200,
    body: { application: { ...b, status: 'Withdrawn' } },
  })

  const forbidden = await edit(bob, a.id, { status: 'Rejected' })
  const absent = await edit(bob, new ObjectId().toHexString(), {
    status: 'Rejected',
  })
  assert.equal(forbidden.status, 404)
  assert.deepEqual(forbidden, absent)
  assert.equal((await edit(undefined, a.id, { stage: 'Applied' })).status, 401)

  for (const body of [{}, { stage: 'Hired' }, { userId: 'user_edit_bob' }]) {
    assert.equal((await edit(alice, a.id, body)).status, 400)
  }
  assert.equal((await edit(alice, 'invalid', { stage: 'Applied' })).status, 400)

  const refreshed = await request({ token: alice })
  assert.deepEqual(refreshed.body.applications, [aliceEdit.body.application])
})

test('saves resume bytes under a generated key and lists metadata only for the owner', async () => {
  const alice = tokenFor('user_resume_alice')
  const bob = tokenFor('user_resume_bob')
  const result = await uploadResume(alice)
  assert.equal(result.status, 201)
  const saved = result.body.resume
  assert.deepEqual(Object.keys(saved).sort(), [
    'createdAt',
    'id',
    'label',
    'size',
  ])
  assert.equal(saved.label, 'SWE Intern Resume v3')
  assert.equal(saved.size, samplePdf.length)
  const stored = await database.resumes.findOne({ _id: new ObjectId(saved.id) })
  assert.equal(stored.userId, 'user_resume_alice')
  assert.match(stored.fileKey, /^[a-f0-9-]{36}\.pdf$/u)
  assert.deepEqual(
    await readFile(join(uploadDirectory, stored.fileKey)),
    samplePdf,
  )
  const direct = await fetch(`${url}/private-uploads/${stored.fileKey}`)
  assert.equal(direct.status, 404)
  await direct.body.cancel()

  assert.deepEqual(await request({ resource: 'resumes', token: alice }), {
    status: 200,
    body: { resumes: [saved] },
  })
  assert.deepEqual(await request({ resource: 'resumes', token: bob }), {
    status: 200,
    body: { resumes: [] },
  })
})

test('rejects signed-out, mislabeled, oversized, and invalid-label uploads before saving', async () => {
  const token = tokenFor('user_resume_invalid')
  const filesBefore = await readdir(uploadDirectory)
  const recordsBefore = await database.resumes.countDocuments()

  assert.equal((await uploadResume(undefined)).status, 401)
  const mislabeled = await uploadResume(token, {
    contents: Buffer.from('This is plain text.'),
  })
  assert.equal(mislabeled.status, 400)
  const oversized = Buffer.alloc(5 * 1024 * 1024 + 1)
  samplePdf.copy(oversized)
  assert.equal((await uploadResume(token, { contents: oversized })).status, 413)
  assert.equal((await uploadResume(token, { label: ' ' })).status, 400)
  assert.equal((await request({ resource: 'resumes' })).status, 401)

  assert.deepEqual(await readdir(uploadDirectory), filesBefore)
  assert.equal(await database.resumes.countDocuments(), recordsBefore)
})

test('accepts a PDF at the exact upload size limit', async () => {
  const contents = Buffer.alloc(5 * 1024 * 1024)
  samplePdf.copy(contents)
  const result = await uploadResume(tokenFor('user_resume_size_boundary'), {
    contents,
  })
  assert.equal(result.status, 201)
  assert.equal(result.body.resume.size, contents.length)
})

test('removes a written file if its resume record cannot be saved', async () => {
  const filesBefore = await readdir(uploadDirectory)
  const token = tokenFor('user_resume_failed')
  const result = await uploadResume(token, {
    label: 'Simulated database failure',
  })
  assert.equal(result.status, 500)
  assert.deepEqual(await readdir(uploadDirectory), filesBefore)
  assert.equal(
    await database.resumes.countDocuments({ userId: 'user_resume_failed' }),
    0,
  )
})

test('links only an owned resume to an owned application and preserves the exact version', async () => {
  const alice = tokenFor('user_link_alice')
  const bob = tokenFor('user_link_bob')
  const create = (token) => request({ method: 'POST', token, body: sample })
  const edit = (token, id, body) =>
    request({ method: 'PATCH', token, id, body })
  const [aliceCreated, bobCreated, original, other] = await Promise.all([
    create(alice),
    create(bob),
    uploadResume(alice, { label: 'Resume v3' }),
    uploadResume(bob, { label: 'Bob resume' }),
  ])
  for (const result of [aliceCreated, bobCreated, original, other])
    assert.equal(result.status, 201)
  const first = aliceCreated.body.application
  const second = bobCreated.body.application
  const aliceResumeId = original.body.resume.id
  const bobResumeId = other.body.resume.id
  assert.equal(first.resumeId, null)

  const aliceLink = await edit(alice, first.id, { resumeId: aliceResumeId })
  assert.deepEqual(aliceLink, {
    status: 200,
    body: { application: { ...first, resumeId: aliceResumeId } },
  })
  const bobLink = await edit(bob, second.id, { resumeId: bobResumeId })
  assert.equal(bobLink.status, 200)
  assert.equal(bobLink.body.application.resumeId, bobResumeId)

  const denied = await edit(bob, second.id, {
    resumeId: aliceResumeId,
    status: 'Rejected',
  })
  assert.deepEqual(denied, {
    status: 404,
    body: { error: 'Resume not found.' },
  })
  assert.deepEqual(
    await edit(bob, second.id, { resumeId: new ObjectId().toHexString() }),
    denied,
  )
  assert.equal(
    (await edit(bob, first.id, { resumeId: bobResumeId })).status,
    404,
  )
  assert.equal(
    (await edit(alice, first.id, { resumeId: 'invalid' })).status,
    400,
  )
  const latestBob = await request({ token: bob })
  assert.deepEqual(latestBob.body.applications, [bobLink.body.application])

  const newVersion = await uploadResume(alice, { label: 'Resume v4' })
  assert.equal(newVersion.status, 201)
  assert.notEqual(newVersion.body.resume.id, aliceResumeId)
  const latestAlice = await request({ token: alice })
  assert.deepEqual(latestAlice.body.applications, [aliceLink.body.application])

  const unlinked = await edit(alice, first.id, { resumeId: null })
  assert.deepEqual(unlinked, { status: 200, body: { application: first } })
  const retained = await request({ token: alice, resource: 'resumes' })
  assert.ok(retained.body.resumes.some(({ id }) => id === aliceResumeId))
})

test('serves the exact PDF only to its owner', async () => {
  const alice = tokenFor('user_download_alice')
  const bob = tokenFor('user_download_bob')
  const bobPdf = Buffer.from('%PDF-1.7\nAccount B\n%%EOF\n')
  const [a, b] = await Promise.all([
    uploadResume(alice, { label: 'Alice download sample' }),
    uploadResume(bob, { label: 'Bob download sample', contents: bobPdf }),
  ])
  assert.equal(a.status, 201)
  assert.equal(b.status, 201)
  const aliceId = a.body.resume.id
  const bobId = b.body.resume.id

  function download(token, id) {
    return fetch(`${url}/api/resumes/${id}/download`, {
      headers: {
        Accept: 'application/pdf, application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
    })
  }

  for (const [token, id, bytes] of [
    [alice, aliceId, samplePdf],
    [bob, bobId, bobPdf],
  ]) {
    const response = await download(token, id)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), 'application/pdf')
    assert.equal(
      response.headers.get('Content-Disposition'),
      'inline; filename="resume.pdf"',
    )
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff')
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes)
  }

  for (const id of [aliceId, new ObjectId().toHexString()]) {
    const response = await download(bob, id)
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('Content-Disposition'), null)
    assert.deepEqual(await response.json(), { error: 'Resume not found.' })
  }
  const signedOut = await download(undefined, aliceId)
  assert.equal(signedOut.status, 401)
  await signedOut.body.cancel()
  const invalid = await download(alice, 'invalid')
  assert.equal(invalid.status, 400)
  await invalid.body.cancel()

  const stored = await database.resumes.findOne({ _id: new ObjectId(aliceId) })
  await unlink(join(uploadDirectory, stored.fileKey))
  const missingFile = await download(alice, aliceId)
  assert.equal(missingFile.status, 404)
  assert.equal(missingFile.headers.get('Content-Disposition'), null)
  assert.deepEqual(await missingFile.json(), { error: 'Resume not found.' })
})
