BEGIN;

ALTER TABLE channels
  ADD COLUMN IF NOT EXISTS type VARCHAR(20) NOT NULL DEFAULT 'channel',
  ADD COLUMN IF NOT EXISTS owner_id INT REFERENCES users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'channels_type_check'
      AND conrelid = 'channels'::regclass
  ) THEN
    ALTER TABLE channels
      ADD CONSTRAINT channels_type_check
      CHECK (type IN ('channel', 'group', 'private'));
  END IF;
END
$$;

UPDATE channels
SET owner_id = (SELECT MIN(id) FROM users)
WHERE owner_id IS NULL;

CREATE TABLE IF NOT EXISTS chat_members (
  id SERIAL PRIMARY KEY,
  channel_id INT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chat_members_channel_user_unique UNIQUE (channel_id, user_id)
);

INSERT INTO chat_members (channel_id, user_id)
SELECT channels.id, users.id
FROM channels
CROSS JOIN users
ON CONFLICT (channel_id, user_id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_chat_members_user ON chat_members(user_id, channel_id);

COMMIT;
