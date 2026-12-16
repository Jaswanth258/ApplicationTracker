import { MongoClient } from 'mongodb'

export async function connectDatabase(uri, databaseName) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
  try {
    await client.connect()
    const database = client.db(databaseName)
    const applications = database.collection('applications')
    const resumes = database.collection('resumes')
    await Promise.all([
      applications.createIndex({ userId: 1, createdAt: -1, _id: -1 }),
      resumes.createIndex({ userId: 1, createdAt: -1, _id: -1 }),
    ])
    return { applications, resumes, close: () => client.close() }
  } catch (error) {
    await client.close()
    throw error
  }
}
