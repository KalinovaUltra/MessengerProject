INSERT INTO users (username, password, display_name, bio) VALUES
  ('alice', '123', 'Alice Morgan', 'Enjoys thoughtful conversations.'),
  ('bob', '123', 'Bob Chen', 'Here to share ideas and learn.'),
  ('charlie', '123', 'Charlie Rivera', 'A fan of music, games, and technology.');

INSERT INTO channels (title, description, type) VALUES
  ('General', 'A place for everyday conversation.', 'group'),
  ('Technology', 'News and discussion about technology.', 'group'),
  ('Gaming', 'Talk about games and gaming culture.', 'group'),
  ('Music', 'Share music and discuss artists.', 'group'),
  ('Random', 'Anything that does not fit elsewhere.', 'group');

UPDATE channels
SET owner_id = (SELECT id FROM users WHERE username = 'alice')
WHERE owner_id IS NULL;

INSERT INTO chat_members (channel_id, user_id)
SELECT channels.id, users.id
FROM channels
CROSS JOIN users
ON CONFLICT (channel_id, user_id) DO NOTHING;

INSERT INTO messages (channel_id, user_id, text)
SELECT channels.id, users.id, seed.message_text
FROM (VALUES
  ('General', 'alice', 'Welcome, everyone!'),
  ('General', 'bob', 'Good to see this community growing.'),
  ('General', 'charlie', 'What is everyone working on today?'),
  ('General', 'alice', 'I am catching up on a few projects.'),
  ('General', 'bob', 'The weather is perfect for a walk.'),
  ('General', 'charlie', 'I found a great new cafe nearby.'),
  ('General', 'alice', 'Any recommendations for a weekend read?'),
  ('General', 'bob', 'I have been enjoying short stories lately.'),
  ('General', 'charlie', 'Thanks for the recommendation!'),
  ('General', 'alice', 'Have a great afternoon, everyone.'),
  ('Technology', 'bob', 'What tools are in your daily workflow?'),
  ('Technology', 'alice', 'I like keeping my setup simple.'),
  ('Technology', 'charlie', 'I have been exploring a new editor.'),
  ('Technology', 'bob', 'Small automation scripts save a lot of time.'),
  ('Technology', 'alice', 'Agreed, especially for repetitive tasks.'),
  ('Technology', 'charlie', 'Documentation makes a big difference too.'),
  ('Technology', 'bob', 'I am reading about database indexing.'),
  ('Technology', 'alice', 'That is a useful topic for any project.'),
  ('Technology', 'charlie', 'What do you use for local development?'),
  ('Technology', 'bob', 'Containers help keep my environments consistent.'),
  ('Gaming', 'charlie', 'I started a new co-op game this week.'),
  ('Gaming', 'alice', 'Co-op games are great with friends.'),
  ('Gaming', 'bob', 'I usually play strategy games.'),
  ('Gaming', 'charlie', 'The soundtrack is surprisingly good.'),
  ('Gaming', 'alice', 'A good soundtrack can set the whole mood.'),
  ('Gaming', 'bob', 'What platform are you playing on?'),
  ('Gaming', 'charlie', 'Mostly on PC at the moment.'),
  ('Gaming', 'alice', 'I have been revisiting some older favorites.'),
  ('Gaming', 'bob', 'Classics are always worth another play.'),
  ('Gaming', 'charlie', 'Let us share more recommendations soon.'),
  ('Music', 'alice', 'I found a lovely acoustic album yesterday.'),
  ('Music', 'charlie', 'Which artist made it?'),
  ('Music', 'alice', 'It is an independent artist from Canada.'),
  ('Music', 'bob', 'I have been listening to jazz this week.'),
  ('Music', 'charlie', 'Jazz is perfect background music for work.'),
  ('Music', 'alice', 'Do you prefer live or studio recordings?'),
  ('Music', 'bob', 'Live recordings have a special energy.'),
  ('Music', 'charlie', 'I will add that album to my playlist.'),
  ('Music', 'alice', 'I can share a few more recommendations.'),
  ('Music', 'bob', 'Always happy to discover something new.'),
  ('Random', 'charlie', 'What is a small thing that made you smile today?'),
  ('Random', 'alice', 'A neighbor waved while walking their dog.'),
  ('Random', 'bob', 'I finally fixed a squeaky door at home.'),
  ('Random', 'charlie', 'That is a satisfying little win.'),
  ('Random', 'alice', 'I tried a new recipe for lunch.'),
  ('Random', 'bob', 'How did it turn out?'),
  ('Random', 'alice', 'Better than expected, I will make it again.'),
  ('Random', 'charlie', 'I saw a beautiful sunset on my way home.'),
  ('Random', 'bob', 'Those moments are worth slowing down for.'),
  ('Random', 'charlie', 'Hope everyone has a relaxing evening.')
) AS seed(channel_title, username, message_text)
JOIN channels ON channels.title = seed.channel_title
JOIN users ON users.username = seed.username;
