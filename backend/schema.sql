-- ============================================================================
-- LifeLog PostgreSQL Schema & Initial Seed Data
-- ============================================================================

CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Plan' CHECK (status IN ('Plan', 'Done')),
  task_date DATE NOT NULL,
  start_time VARCHAR(10) NOT NULL DEFAULT '09:00',
  end_time VARCHAR(10) NOT NULL DEFAULT '10:00',
  spend NUMERIC(12, 2) NOT NULL DEFAULT 0,
  health VARCHAR(20) NOT NULL DEFAULT 'Neutral' CHECK (health IN ('Healthy', 'Neutral', 'Unhealthy')),
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS diary_entries (
  id SERIAL PRIMARY KEY,
  entry_date DATE NOT NULL,
  title VARCHAR(200) NOT NULL,
  mood VARCHAR(30) NOT NULL DEFAULT 'Calm',
  tags TEXT[] DEFAULT '{}',
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  txn_date DATE NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  category VARCHAR(80) NOT NULL,
  payment_mode VARCHAR(40) NOT NULL DEFAULT 'UPI',
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  event_date DATE NOT NULL,
  event_time VARCHAR(10) NOT NULL DEFAULT '10:00',
  category VARCHAR(50) NOT NULL DEFAULT 'Personal',
  recurrence VARCHAR(20) NOT NULL DEFAULT 'None',
  reminder BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS year_goals (
  id SERIAL PRIMARY KEY,
  title VARCHAR(220) NOT NULL,
  quarter VARCHAR(10) NOT NULL DEFAULT 'Q4',
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  status VARCHAR(30) NOT NULL DEFAULT 'Not Started',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key VARCHAR(60) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed default settings
INSERT INTO app_settings (key, value) VALUES
  ('monthly_budget', '45000'::jsonb),
  ('gradient_theme', '{"presetId":"warm-amber","c1":"#f59e0b","c2":"#ea580c","c3":"#e11d48","useThird":false,"angle":135,"ambientBg":true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Seed sample tasks
INSERT INTO tasks (name, status, task_date, start_time, end_time, spend, health, note) VALUES
  ('Office', 'Done', '2026-12-12', '09:00', '18:00', 0, 'Neutral', 'Sprint review & Q4 deployment wrap-up'),
  ('Outside Dinner/Food', 'Done', '2026-12-12', '19:30', '21:00', 850, 'Unhealthy', 'Biryani & kebabs with friends'),
  ('Yoga / Exercise', 'Done', '2026-12-13', '07:00', '07:45', 0, 'Healthy', 'Morning Surya Namaskar & stretching'),
  ('Outing', 'Plan', '2026-12-13', '16:00', '18:30', 450, 'Healthy', 'Evening walk at Eco Park & tender coconut water'),
  ('Study', 'Plan', '2026-12-13', '20:00', '21:30', 0, 'Healthy', 'System Design & PostgreSQL indexing notes');

-- Seed sample diary entries
INSERT INTO diary_entries (entry_date, title, mood, tags, content) VALUES
  ('2026-12-13', 'Crisp Sunday Morning & Planning', 'Calm', ARRAY['sunday','planning','health'], 'Started the morning with 45 minutes of yoga and ginger tea. Reviewed December expenses and planned the final two weeks of 2026.'),
  ('2026-12-12', 'Sprint Wrap-up & Dinner with Friends', 'Great', ARRAY['office','friends','food'], 'Closed the Q4 deployment smoothly before 6 PM. Met college friends for biryani and kebabs in the evening.');

-- Seed sample transactions
INSERT INTO transactions (txn_date, type, amount, category, payment_mode, note) VALUES
  ('2026-12-01', 'income', 95000, 'Salary', 'NetBanking', 'December Monthly Salary'),
  ('2026-12-03', 'expense', 14500, 'Bills & Utilities', 'UPI', 'House rent & broadband'),
  ('2026-12-05', 'expense', 4200, 'Groceries', 'UPI', 'Monthly pantry & fresh vegetables'),
  ('2026-12-07', 'expense', 2100, 'Fuel & Travel', 'Card', 'Petrol refill & metro pass'),
  ('2026-12-12', 'expense', 850, 'Dining', 'UPI', 'Outside Dinner/Food — Biryani & kebabs');

-- Seed sample events
INSERT INTO events (title, event_date, event_time, category, recurrence, reminder) VALUES
  ('Health Insurance Renewal', '2026-12-16', '10:00', 'Finance', 'Yearly', TRUE),
  ('Mom''s Birthday Dinner', '2026-12-19', '19:30', 'Birthday', 'Yearly', TRUE),
  ('Annual Dental Checkup', '2026-12-22', '11:30', 'Health', 'None', TRUE);

-- Seed sample goals
INSERT INTO year_goals (title, quarter, progress, status) VALUES
  ('Build 6-Month Emergency Fund (₹3,00,000)', 'Q4', 85, 'In Progress'),
  ('Complete 150 Yoga / Workout Sessions', 'Q4', 92, 'In Progress'),
  ('Launch Personal LifeLog Web App', 'Q4', 70, 'In Progress');
