import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { pool } from './db.js'
import { z } from 'zod'

const app = express()
const port = Number(process.env.PORT ?? 3001)
const currentUserId = 1

class ApiError extends Error {
  constructor(
    readonly statusCode: 400 | 404,
    message: string,
  ) {
    super(message)
  }
}

const idSchema = z.coerce
  .number()
  .int()
  .positive()
  .refine(Number.isSafeInteger, 'ID must be a positive safe integer')

const createMessageSchema = z
  .object({
    text: z.string().trim().min(1, 'Message text is required'),
    userId: z.number().int().positive().safe(),
  })
  .strict()

const updateProfileSchema = z
  .object({
    display_name: z.string().trim().min(1).max(100).optional(),
    bio: z.string().nullable().optional(),
    avatar_url: z.string().trim().min(1).nullable().optional(),
  })
  .strict()
  .refine((profile) => Object.keys(profile).length > 0, {
    message: 'At least one profile field is required',
  })

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new ApiError(400, result.error.issues[0]?.message ?? 'Invalid request')
  }
  return result.data
}

app.use(cors({ origin: ['http://localhost:5173', 'https://localhost'] }))
app.use(express.json())

app.get('/api/channels', async (_req, res) => {
  const result = await pool.query(
    `SELECT channels.*,
      (
        SELECT MAX(messages.created_at)
        FROM messages
        WHERE messages.channel_id = channels.id
      ) AS latest_message_at
    FROM channels
    ORDER BY channels.created_at ASC, channels.id ASC`,
  )
  res.json(result.rows)
})

app.get('/api/channels/:id', async (req, res) => {
  const channelId = parse(idSchema, req.params.id)
  const result = await pool.query(
    `SELECT channels.*,
      (
        SELECT json_build_object(
          'id', messages.id,
          'channel_id', messages.channel_id,
          'user_id', messages.user_id,
          'author_name', COALESCE(users.display_name, users.username),
          'username', users.username,
          'display_name', users.display_name,
          'text', messages.text,
          'created_at', messages.created_at
        )
        FROM messages
        LEFT JOIN users ON users.id = messages.user_id
        WHERE messages.channel_id = channels.id
        ORDER BY messages.created_at DESC, messages.id DESC
        LIMIT 1
      ) AS latest_message
    FROM channels
    WHERE channels.id = $1`,
    [channelId],
  )

  if (result.rows.length === 0) {
    throw new ApiError(404, 'Channel not found')
  }
  res.json(result.rows[0])
})

app.get('/api/channels/:id/messages', async (req, res) => {
  const channelId = parse(idSchema, req.params.id)
  const channel = await pool.query('SELECT id FROM channels WHERE id = $1', [channelId])
  if (channel.rows.length === 0) {
    throw new ApiError(404, 'Channel not found')
  }

  const result = await pool.query(
    `SELECT messages.id, messages.channel_id, messages.user_id, messages.text,
      messages.created_at,
      COALESCE(users.display_name, users.username) AS author_name
    FROM messages
    LEFT JOIN users ON users.id = messages.user_id
    WHERE messages.channel_id = $1
    ORDER BY messages.created_at DESC, messages.id DESC
    LIMIT 50`,
    [channelId],
  )
  res.json(result.rows)
})

app.post('/api/channels/:id/messages', async (req, res) => {
  const channelId = parse(idSchema, req.params.id)
  const { text, userId } = parse(createMessageSchema, req.body)

  const channel = await pool.query('SELECT id FROM channels WHERE id = $1', [channelId])
  if (channel.rows.length === 0) {
    throw new ApiError(404, 'Channel not found')
  }

  const user = await pool.query('SELECT id FROM users WHERE id = $1', [userId])
  if (user.rows.length === 0) {
    throw new ApiError(404, 'User not found')
  }

  const result = await pool.query(
    `WITH created_message AS (
      INSERT INTO messages (channel_id, user_id, text)
      VALUES ($1, $2, $3)
      RETURNING id, channel_id, user_id, text, created_at
    )
    SELECT created_message.*,
      COALESCE(users.display_name, users.username) AS author_name
    FROM created_message
    LEFT JOIN users ON users.id = created_message.user_id`,
    [channelId, userId, text],
  )
  res.status(201).json(result.rows[0])
})

app.get('/api/users/me', async (_req, res) => {
  const result = await pool.query(
    `SELECT id, username, display_name, avatar_url, bio, created_at
    FROM users
    WHERE id = $1`,
    [currentUserId],
  )
  if (result.rows.length === 0) {
    throw new ApiError(404, 'User not found')
  }
  res.json(result.rows[0])
})

app.patch('/api/users/me', async (req, res) => {
  const profile = parse(updateProfileSchema, req.body)
  const assignments: string[] = []
  const values: (string | number | null)[] = []

  if (profile.display_name !== undefined) {
    values.push(profile.display_name)
    assignments.push(`display_name = $${values.length}`)
  }
  if (profile.bio !== undefined) {
    values.push(profile.bio)
    assignments.push(`bio = $${values.length}`)
  }
  if (profile.avatar_url !== undefined) {
    values.push(profile.avatar_url)
    assignments.push(`avatar_url = $${values.length}`)
  }

  values.push(currentUserId)
  const result = await pool.query(
    `UPDATE users
    SET ${assignments.join(', ')}
    WHERE id = $${values.length}
    RETURNING id, username, display_name, avatar_url, bio, created_at`,
    values,
  )
  if (result.rows.length === 0) {
    throw new ApiError(404, 'User not found')
  }
  res.json(result.rows[0])
})

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ok' })
  } catch (error) {
    console.error('Health check database query failed:', error)
    res.status(500).json({ error: 'Database unavailable' })
  }
})

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' })
})

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({ error: error.message })
    return
  }
  if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
    res.status(400).json({ error: 'Invalid JSON body' })
    return
  }

  console.error('API request failed:', error)
  res.status(500).json({ error: 'Internal server error' })
}

app.use(errorHandler)

app.listen(port, () => {
  console.log(`Server listening on port ${port}`)
})
