import { randomUUID } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import pg, { type Pool } from 'pg'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: resolve(scriptDirectory, '../.env') })
const pool: Pool = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
})

const args = process.argv.slice(2)

function parsePositiveInteger(value: string | undefined, fallback: number, name: string) {
  if (value === undefined) return fallback

  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive safe integer`)
  }
  return parsed
}

function getArguments() {
  if (args.length > 2) {
    throw new Error('Usage: npm run load-test -- [message-count] [user-id]')
  }

  return {
    messageCount: parsePositiveInteger(args[0], 1000, 'Message count'),
    userId: parsePositiveInteger(args[1], 1, 'User ID'),
  }
}

async function getOrCreateLoadTestChannel(userId: number): Promise<number> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SELECT pg_advisory_xact_lock(hashtext('tgchat-load-test-channel'))")

    const existing = await client.query<{ id: number }>(
      'SELECT id FROM channels WHERE title = $1 ORDER BY id LIMIT 1',
      ['Load Test Channel'],
    )
    const channelId = existing.rows[0]
      ? existing.rows[0].id
      : (
          await client.query<{ id: number }>(
            `INSERT INTO channels (title, type, owner_id)
            VALUES ($1, 'group', $2)
            RETURNING id`,
            ['Load Test Channel', userId],
          )
        ).rows[0].id

    await client.query("UPDATE channels SET type = 'group' WHERE id = $1", [channelId])
    await client.query(
      `INSERT INTO chat_members (channel_id, user_id)
      VALUES ($1, $2)
      ON CONFLICT (channel_id, user_id) DO NOTHING`,
      [channelId, userId],
    )
    await client.query('COMMIT')
    return channelId
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function main() {
  const { messageCount, userId } = await getArguments()
  try {
    const user = await pool.query('SELECT id FROM users WHERE id = $1', [userId])
    if (user.rowCount === 0) {
      throw new Error(`User with ID ${userId} does not exist`)
    }

    const channelId = await getOrCreateLoadTestChannel(userId)
    const batchSize = 50
    let succeeded = 0
    let failed = 0
    const errors: string[] = []
    const startedAt = performance.now()

    for (let offset = 0; offset < messageCount; offset += batchSize) {
      const batchLength = Math.min(batchSize, messageCount - offset)
      const results = await Promise.all(
        Array.from({ length: batchLength }, async (_, index) => {
          const sequence = offset + index + 1
          try {
            const response = await fetch(
              `http://localhost:3001/api/channels/${channelId}/messages`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-User-Id': String(userId),
                },
                body: JSON.stringify({
                  text: `Load test message #${sequence} (${randomUUID()})`,
                  userId,
                }),
              },
            )
            const responseBody = await response.text()
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}: ${responseBody}`)
            }
            return null
          } catch (error) {
            return error instanceof Error ? error.message : String(error)
          }
        }),
      )

      for (const error of results) {
        if (error === null) {
          succeeded += 1
        } else {
          failed += 1
          if (errors.length < 5) errors.push(error)
        }
      }
    }

    const elapsedSeconds = (performance.now() - startedAt) / 1000
    const attempted = succeeded + failed
    const requestsPerSecond = elapsedSeconds > 0 ? attempted / elapsedSeconds : 0

    console.log(`Load-test channel ID: ${channelId}`)
    console.log(`Messages sent: ${succeeded}/${messageCount}`)
    console.log(`Duration: ${elapsedSeconds.toFixed(2)} s`)
    console.log(`Throughput: ${requestsPerSecond.toFixed(2)} requests/s`)
    console.log(`Errors: ${failed}`)
    for (const error of errors) console.error(`- ${error}`)

    if (failed > 0) process.exitCode = 1
  } finally {
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
