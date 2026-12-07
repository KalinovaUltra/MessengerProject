ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password VARCHAR(100) NOT NULL DEFAULT '123';

UPDATE users
SET password = '123'
WHERE username IN ('alice', 'bob', 'charlie');
