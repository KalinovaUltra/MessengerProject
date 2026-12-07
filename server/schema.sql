CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password VARCHAR(100) NOT NULL DEFAULT '123',
  display_name VARCHAR(100) NOT NULL,
  avatar_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password VARCHAR(100) NOT NULL DEFAULT '123';

CREATE TABLE channels (
  id SERIAL PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'channel'
    CHECK (type IN ('channel', 'group', 'private')),
  owner_id INT REFERENCES users(id) ON DELETE SET NULL,
  description TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE chat_members (
  id SERIAL PRIMARY KEY,
  channel_id INT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chat_members_channel_user_unique UNIQUE (channel_id, user_id)
);

CREATE INDEX idx_chat_members_user ON chat_members(user_id, channel_id);

CREATE TABLE messages (
  id SERIAL PRIMARY KEY,
  channel_id INT REFERENCES channels(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  file_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_messages_channel ON messages(channel_id, created_at);
