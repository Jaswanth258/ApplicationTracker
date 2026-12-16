import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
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

let mongod
let database
let server
let url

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
    server = createApp({
      applications: database.applications,
      clerkOptions: {
        publishableKey,
        secretKey: 'sk_test_local_fixture',
        jwtKey: publicKey.export({ format: 'pem', type: 'spki' }),
        authorizedParties: [origin],
      },
    }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = `http://127.0.0.1:${server.address().port}/api/applications`
  },
  { timeout: 240_000 },
)

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  await database?.close()
  await mongod?.stop()
})

async function request({ method = 'GET', token, body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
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
