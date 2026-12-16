import { MongoClient } from 'mongodb'

export async function connectDatabase(uri, databaseName) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
  try {
    await client.connect()
    const applications = client.db(databaseName).collection('applications')
    await applications.createIndex({ userId: 1, createdAt: -1, _id: -1 })
    return { applications, close: () => client.close() }
  } catch (error) {
    await client.close()
    throw error
  }
}
