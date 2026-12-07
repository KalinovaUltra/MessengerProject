import cors, { type CorsOptions } from 'cors'
import express, { type ErrorRequestHandler, type Request } from 'express'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { basename, dirname, extname, resolve } from 'node:path'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import multer from 'multer'
import { Server } from 'socket.io'
import { pool } from './db.js'
import { z } from 'zod'

const app = express()
const port = Number(process.env.PORT ?? 3001)
const uploadsDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../uploads')
mkdirSync(uploadsDirectory, { recursive: true })

const httpServer = createServer(app)
const allowedOrigins = new Set([
  'http://localhost:5173',
  'https://localhost',
  ...(process.env.CLIENT_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
])

function isLocalDevelopmentOrigin(origin: string): boolean {
  try {
    const { protocol, hostname } = new URL(origin)
    if (protocol !== 'http:' && protocol !== 'https:') return false

    const normalizedHostname = hostname.replace(/^\[|\]$/g, '').toLowerCase()
    if (
      normalizedHostname === 'localhost' ||
      normalizedHostname.endsWith('.localhost') ||
      normalizedHostname === '::1'
    ) {
      return true
    }

    const octets = normalizedHostname.split('.').map(Number)
    if (
      octets.length !== 4 ||
      octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
    ) {
      return false
    }

    return (
      octets[0] === 10 ||
      octets[0] === 127 ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 169 && octets[1] === 254)
    )
  } catch {
    return false
  }
}

function isAllowedOrigin(origin: string | undefined): boolean {
  return !origin || allowedOrigins.has(origin) || isLocalDevelopmentOrigin(origin)
}

const corsOrigin: CorsOptions['origin'] = (origin, callback) => {
  callback(null, isAllowedOrigin(origin))
}

const io = new Server(httpServer, {
  cors: { origin: corsOrigin },
})

class ApiError extends Error {
  constructor(
    readonly statusCode: 400 | 401 | 403 | 404 | 413,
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
    text: z.string().trim().optional(),
    userId: z.coerce.number().int().positive().safe(),
  })
  .strict()

const allowedFileMimeTypes: Record<string, readonly string[]> = {
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.gif': ['image/gif'],
  '.webp': ['image/webp'],
  '.pdf': ['application/pdf'],
  '.txt': ['text/plain'],
  '.csv': ['text/csv', 'text/plain', 'application/vnd.ms-excel'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.ppt': ['application/vnd.ms-powerpoint'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.zip': ['application/zip', 'application/x-zip-compressed'],
}

function getDecodedOriginalName(originalName: string): string {
  const decodedName = Buffer.from(originalName, 'latin1').toString('utf8')
  if (/[\u0400-\u04ff]/u.test(originalName) || decodedName.includes('\uFFFD')) {
    return originalName
  }
  return decodedName
}

function getPublicUploadBaseUrl(req: Request): string {
  const configuredBaseUrl = process.env.PUBLIC_BASE_URL?.trim()
  if (configuredBaseUrl) return configuredBaseUrl.replace(/\/+$/, '')

  const requestHost = req.get('host')
  if (!requestHost) throw new Error('Request host is missing')

  const clientOrigin = req.get('origin')
  const serverHostname = req.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (
    clientOrigin &&
    isLocalDevelopmentOrigin(clientOrigin) &&
    ['localhost', '127.0.0.1', '::1'].includes(serverHostname)
  ) {
    const clientHostname = new URL(clientOrigin).hostname
    return `${req.protocol}://${clientHostname}:${port}`
  }

  return `${req.protocol}://${requestHost}`
}

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDirectory,
    filename: (_req, file, callback) => {
      const originalName = basename(getDecodedOriginalName(file.originalname))
        .replace(/[\u0000-\u001f]/g, '')
        .slice(0, 120)
      callback(null, `${randomUUID()}-${originalName || 'file'}`)
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const extension = extname(getDecodedOriginalName(file.originalname)).toLowerCase()
    const allowedMimeTypes = allowedFileMimeTypes[extension]
    if (
      !allowedMimeTypes ||
      (!allowedMimeTypes.includes(file.mimetype) && file.mimetype !== 'application/octet-stream')
    ) {
      callback(new ApiError(400, 'Unsupported file type'))
      return
    }
    callback(null, true)
  },
})

const createChannelSchema = z
  .object({
    title: z.string().trim().min(1).max(150).optional(),
    type: z.enum(['channel', 'group', 'private']),
    member_ids: z.array(z.number().int().positive().safe()),
  })
  .strict()
  .superRefine((channel, context) => {
    if (channel.type !== 'private' && !channel.title) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['title'],
        message: 'Title is required for channels and groups',
      })
    }
    if (new Set(channel.member_ids).size !== channel.member_ids.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['member_ids'],
        message: 'Member IDs must be unique',
      })
    }
  })

const loginSchema = z
  .object({
    username: z.string().trim().min(1),
    password: z.string().min(1),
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

function getCurrentUserId(req: express.Request): number {
  const result = idSchema.safeParse(req.header('x-user-id'))
  if (!result.success) {
    throw new ApiError(401, 'Login required')
  }
  return result.data
}

io.use((socket, next) => {
  const parsedUserId = idSchema.safeParse(socket.handshake.auth?.userId)
  if (!parsedUserId.success) {
    next(new Error('Login required'))
    return
  }

  pool
    .query('SELECT id FROM users WHERE id = $1', [parsedUserId.data])
    .then((result) => {
      if (result.rows.length === 0) {
        next(new Error('User not found'))
        return
      }
      socket.data.userId = parsedUserId.data
      next()
    })
    .catch(next)
})

io.on('connection', (socket) => {
  socket.join(`user:${socket.data.userId}`)
})

app.use(cors({ origin: corsOrigin }))
app.use(express.json())
app.use(
  '/uploads',
  express.static(uploadsDirectory, {
    setHeaders: (res, filePath) => {
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
      if (!/\.(?:png|jpe?g|gif|webp)$/i.test(filePath)) {
        const downloadName = basename(filePath).replace(/^[0-9a-f-]{36}-/i, '')
        res.setHeader(
          'Content-Disposition',
          `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
        )
      }
    },
  }),
)

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = parse(loginSchema, req.body)
  const result = await pool.query(
    `SELECT id, username, display_name, avatar_url, bio, created_at
    FROM users
    WHERE username = $1 AND password = $2`,
    [username.toLowerCase(), password],
  )

  if (result.rows.length === 0) {
    throw new ApiError(401, 'Неверное имя пользователя или пароль')
  }
  res.json(result.rows[0])
})

app.get('/api/channels', async (req, res) => {
  const currentUserId = getCurrentUserId(req)
  const result = await pool.query(
    `SELECT channels.id,
      CASE
        WHEN channels.type = 'private' THEN COALESCE(private_user.display_name, channels.title)
        ELSE channels.title
      END AS title,
      channels.type,
      channels.owner_id,
      channels.description,
      CASE
        WHEN channels.type = 'private' THEN private_user.avatar_url
        ELSE channels.avatar_url
      END AS avatar_url,
      channels.created_at,
      last_message.latest_message_at
    FROM channels
    INNER JOIN chat_members ON chat_members.channel_id = channels.id
      AND chat_members.user_id = $1
    LEFT JOIN LATERAL (
      SELECT users.display_name, users.avatar_url
      FROM chat_members AS other_members
      INNER JOIN users ON users.id = other_members.user_id
      WHERE other_members.channel_id = channels.id
        AND other_members.user_id <> $1
      ORDER BY other_members.id
      LIMIT 1
    ) AS private_user ON channels.type = 'private'
    LEFT JOIN LATERAL (
      SELECT MAX(messages.created_at) AS latest_message_at
      FROM messages
      WHERE messages.channel_id = channels.id
    ) AS last_message ON TRUE
    ORDER BY COALESCE(last_message.latest_message_at, channels.created_at) DESC,
      channels.created_at DESC,
      channels.id DESC`,
    [currentUserId],
  )
  res.json(result.rows)
})

app.post('/api/channels', async (req, res) => {
  const currentUserId = getCurrentUserId(req)
  const { title, type, member_ids: requestedMemberIds } = parse(createChannelSchema, req.body)
  const memberIds = [...new Set([currentUserId, ...requestedMemberIds])]
  const client = await pool.connect()

  try {
    await client.query('BEGIN')
    const members = await client.query<{ id: number; display_name: string }>(
      `SELECT id, display_name
      FROM users
      WHERE id = ANY($1::int[])
      ORDER BY id`,
      [memberIds],
    )
    if (members.rows.length !== memberIds.length) {
      throw new ApiError(404, 'One or more users were not found')
    }

    const channelTitle =
      title ??
      members.rows
        .map((member) => member.display_name)
        .join(', ')
        .slice(0, 150)
    const createdChannel = await client.query(
      `INSERT INTO channels (title, type, owner_id)
      VALUES ($1, $2, $3)
      RETURNING *`,
      [channelTitle, type, currentUserId],
    )
    const channel = createdChannel.rows[0]
    await client.query(
      `INSERT INTO chat_members (channel_id, user_id)
      SELECT $1, member_id
      FROM unnest($2::int[]) AS members(member_id)
      ON CONFLICT (channel_id, user_id) DO NOTHING`,
      [channel.id, memberIds],
    )
    await client.query('COMMIT')
    res.status(201).json(channel)
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
})

app.get('/api/channels/:id', async (req, res) => {
  const channelId = parse(idSchema, req.params.id)
  const currentUserId = getCurrentUserId(req)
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
          'file_url', messages.file_url,
          'created_at', messages.created_at
        )
        FROM messages
        LEFT JOIN users ON users.id = messages.user_id
        WHERE messages.channel_id = channels.id
        ORDER BY messages.created_at DESC, messages.id DESC
        LIMIT 1
      ) AS latest_message
    FROM channels
    INNER JOIN chat_members ON chat_members.channel_id = channels.id
      AND chat_members.user_id = $2
    WHERE channels.id = $1`,
    [channelId, currentUserId],
  )

  if (result.rows.length === 0) {
    throw new ApiError(404, 'Channel not found')
  }
  res.json(result.rows[0])
})

app.get('/api/channels/:id/messages', async (req, res) => {
  const channelId = parse(idSchema, req.params.id)
  const currentUserId = getCurrentUserId(req)
  const channel = await pool.query(
    `SELECT channels.id
    FROM channels
    INNER JOIN chat_members ON chat_members.channel_id = channels.id
      AND chat_members.user_id = $2
    WHERE channels.id = $1`,
    [channelId, currentUserId],
  )
  if (channel.rows.length === 0) {
    throw new ApiError(404, 'Channel not found')
  }

  const result = await pool.query(
    `SELECT messages.id, messages.channel_id, messages.user_id, messages.text,
      messages.file_url,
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

app.post('/api/channels/:id/messages', upload.single('file'), async (req, res) => {
  try {
    const channelId = parse(idSchema, req.params.id)
    const { text: messageText, userId } = parse(createMessageSchema, req.body)
    const text = messageText ?? ''
    const currentUserId = getCurrentUserId(req)
    if (userId !== currentUserId) {
      throw new ApiError(401, 'User does not match the active session')
    }
    if (!text && !req.file) {
      throw new ApiError(400, 'Message text or a file is required')
    }

    const channel = await pool.query(
      `SELECT channels.id, channels.type, channels.owner_id
      FROM channels
      INNER JOIN chat_members ON chat_members.channel_id = channels.id
        AND chat_members.user_id = $2
      WHERE channels.id = $1`,
      [channelId, currentUserId],
    )
    if (channel.rows.length === 0) {
      throw new ApiError(404, 'Channel not found')
    }
    if (channel.rows[0].type === 'channel' && channel.rows[0].owner_id !== currentUserId) {
      throw new ApiError(403, 'Only the channel owner can send messages')
    }

    const user = await pool.query('SELECT id FROM users WHERE id = $1', [userId])
    if (user.rows.length === 0) {
      throw new ApiError(404, 'User not found')
    }

    const fileUrl = req.file
      ? `${getPublicUploadBaseUrl(req)}/uploads/${encodeURIComponent(req.file.filename)}`
      : null
    const members = await pool.query('SELECT user_id FROM chat_members WHERE channel_id = $1', [
      channelId,
    ])
    const result = await pool.query(
      `WITH created_message AS (
        INSERT INTO messages (channel_id, user_id, text, file_url)
        VALUES ($1, $2, $3, $4)
        RETURNING id, channel_id, user_id, text, file_url, created_at
      )
      SELECT created_message.*,
        COALESCE(users.display_name, users.username) AS author_name
      FROM created_message
      LEFT JOIN users ON users.id = created_message.user_id`,
      [channelId, userId, text, fileUrl],
    )
    const savedMessage = result.rows[0]
    for (const member of members.rows) {
      io.to(`user:${member.user_id}`).emit('newMessage', savedMessage)
    }
    res.status(201).json(savedMessage)
  } catch (error) {
    if (req.file) {
      try {
        await unlink(req.file.path)
      } catch (cleanupError) {
        console.error('Failed to remove an unreferenced upload:', cleanupError)
      }
    }
    throw error
  }
})

app.get('/api/users/me', async (req, res) => {
  const currentUserId = getCurrentUserId(req)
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

app.get('/api/users', async (req, res) => {
  const currentUserId = getCurrentUserId(req)
  const result = await pool.query(
    `SELECT id, username, display_name, avatar_url
    FROM users
    WHERE id <> $1
    ORDER BY display_name, id`,
    [currentUserId],
  )
  res.json(result.rows)
})

app.patch('/api/users/me', async (req, res) => {
  const currentUserId = getCurrentUserId(req)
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
  if (error instanceof multer.MulterError) {
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    const message =
      error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the 10 MB limit' : 'Invalid file upload'
    res.status(statusCode).json({ error: message })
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

httpServer.listen(port, () => {
  console.log(`Server listening on port ${port}`)
})
