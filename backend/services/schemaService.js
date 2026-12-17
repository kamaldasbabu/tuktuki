import { pool } from '../db.js';

/**
 * Verifies and auto-migrates PostgreSQL tables & columns on server startup.
 */
export async function ensureSchemas() {
  try {
    await pool.query(`
           CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        first_name VARCHAR(80) NOT NULL,
        last_name VARCHAR(80) NOT NULL,
        dob DATE NOT NULL,
        anniversary_date DATE DEFAULT NULL,
        email VARCHAR(160) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        phone VARCHAR(25) DEFAULT '',
        gender VARCHAR(30) DEFAULT 'Prefer not to say',
        city VARCHAR(100) DEFAULT '',
        occupation VARCHAR(120) DEFAULT '',
        bio TEXT NOT NULL DEFAULT '',
        role VARCHAR(20) NOT NULL DEFAULT 'user',
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        subscription_plan VARCHAR(30) NOT NULL DEFAULT 'free',
        subscription_status VARCHAR(20) NOT NULL DEFAULT 'active',
        subscription_expires_at TIMESTAMPTZ DEFAULT NULL,
        custom_services JSONB NOT NULL DEFAULT '{}'::jsonb,
        last_login_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      ALTER TABLE users ADD COLUMN IF NOT EXISTS anniversary_date DATE DEFAULT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_plan VARCHAR(30) NOT NULL DEFAULT 'free';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(20) NOT NULL DEFAULT 'active';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ DEFAULT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_services JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
      ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
        role IN ('user', 'admin', 'super_admin', 'god')
      );
      CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));

      -- Subscription Plans & Global Service Flags
      CREATE TABLE IF NOT EXISTS subscription_plans (
        id VARCHAR(30) PRIMARY KEY,
        name VARCHAR(80) NOT NULL,
        price_monthly NUMERIC(10, 2) NOT NULL DEFAULT 0,
        description TEXT NOT NULL DEFAULT '',
        services JSONB NOT NULL DEFAULT '{}'::jsonb,
        limits JSONB NOT NULL DEFAULT '{}'::jsonb,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      INSERT INTO subscription_plans (id, name, price_monthly, description, services, limits) VALUES
        (
          'free',
          'Free Starter',
          0,
          'Essential daily diary, tasks, spend tracker, and real-time chat.',
          '{"tasks":true,"diary":true,"spend":true,"events":true,"planner":true,"chat":true,"video_call":false}'::jsonb,
          '{"maxGoals":5,"maxVideoMinutes":0,"allowScreenShare":false}'::jsonb
        ),
        (
          'pro',
          'Pro Personal OS',
          299,
          'Unlocks 1-to-1 HD Video & Audio Calls, Screen Sharing, and unlimited planner goals.',
          '{"tasks":true,"diary":true,"spend":true,"events":true,"planner":true,"chat":true,"video_call":true}'::jsonb,
          '{"maxGoals":50,"maxVideoMinutes":60,"allowScreenShare":true}'::jsonb
        ),
        (
          'enterprise',
          'Enterprise / Unlimited',
          999,
          'Unlimited video calling, priority support, and full workspace customization.',
          '{"tasks":true,"diary":true,"spend":true,"events":true,"planner":true,"chat":true,"video_call":true}'::jsonb,
          '{"maxGoals":999,"maxVideoMinutes":0,"allowScreenShare":true}'::jsonb
        )
      ON CONFLICT (id) DO NOTHING;

      CREATE TABLE IF NOT EXISTS app_settings (
        key VARCHAR(60) PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      INSERT INTO app_settings (key, value) VALUES
        (
          'global_services',
          '{"tasks":true,"diary":true,"spend":true,"events":true,"planner":true,"chat":true,"video_call":true,"maintenance_mode":false}'::jsonb
        )
      ON CONFLICT (key) DO NOTHING;

      ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'Medium';
      ALTER TABLE tasks ADD COLUMN IF NOT EXISTS recurrence VARCHAR(30) NOT NULL DEFAULT 'None';
      ALTER TABLE tasks ADD COLUMN IF NOT EXISTS repeat_days TEXT[] DEFAULT '{}';
      ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE tasks ALTER COLUMN start_time SET DEFAULT '00:00';
      ALTER TABLE tasks ALTER COLUMN end_time SET DEFAULT '23:59';
      ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_recurrence_check;
      ALTER TABLE tasks ADD CONSTRAINT tasks_recurrence_check CHECK (
        recurrence IN ('None', 'Daily', 'Weekdays', 'Weekend', 'Weekly', 'Monthly', 'Custom Days')
      );
      ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_priority_check;
      ALTER TABLE tasks ADD CONSTRAINT tasks_priority_check CHECK (
        priority IN ('Low', 'Medium', 'High', 'Urgent')
      );

      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS should_not_done TEXT NOT NULL DEFAULT '';
      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS missed_todo TEXT NOT NULL DEFAULT '';
      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS time_logs JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS is_starred BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS edit_reason TEXT DEFAULT NULL;
      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

      -- Event Store upgrades (matching Task repeat schedule & rich event metadata)
      ALTER TABLE events ADD COLUMN IF NOT EXISTS end_time VARCHAR(10) NOT NULL DEFAULT '11:00';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS location VARCHAR(160) NOT NULL DEFAULT '';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'Normal';
      ALTER TABLE events ALTER COLUMN recurrence TYPE VARCHAR(30);
      ALTER TABLE events ADD COLUMN IF NOT EXISTS repeat_days TEXT[] DEFAULT '{}';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS reminder_minutes INTEGER NOT NULL DEFAULT 60;
      ALTER TABLE events ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'Upcoming';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT '';

      -- Year Planner upgrades (progressive steps, step comments & planner metadata)
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS category VARCHAR(60) NOT NULL DEFAULT 'Personal Growth';
      ALTER TABLE year_goals ALTER COLUMN quarter TYPE VARCHAR(20);
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS target_year INTEGER NOT NULL DEFAULT 2026;
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS target_date DATE DEFAULT NULL;
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS steps JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS comments JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

      -- Scope all modules by user_id
      ALTER TABLE tasks ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
      ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
      ALTER TABLE transactions ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
      ALTER TABLE transactions ADD COLUMN IF NOT EXISTS task_id INTEGER UNIQUE REFERENCES tasks(id) ON DELETE CASCADE;
      ALTER TABLE events ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
      ALTER TABLE year_goals ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;

      CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);
      CREATE INDEX IF NOT EXISTS idx_diary_user_id ON diary_entries(user_id);
      CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_events_user_id ON events(user_id);
      CREATE INDEX IF NOT EXISTS idx_goals_user_id ON year_goals(user_id);

      -- Per-user settings table
      CREATE TABLE IF NOT EXISTS user_settings (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        key VARCHAR(60) NOT NULL,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (user_id, key)
      );

      -- Real-time 1-to-1 Chat Messages table
      CREATE TABLE IF NOT EXISTS chat_messages (
        id SERIAL PRIMARY KEY,
        sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        read_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_chat_pair_created ON chat_messages(sender_id, receiver_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_chat_unread ON chat_messages(receiver_id, read_at);

      -- User Connections (Request / Approve / Block / Unblock for Chat & Video Call)
      CREATE TABLE IF NOT EXISTS user_connections (
        id SERIAL PRIMARY KEY,
        requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'blocked')),
        blocked_by_id INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        CONSTRAINT uq_user_connection_pair UNIQUE (requester_id, addressee_id)
      );
      CREATE INDEX IF NOT EXISTS idx_conn_requester_status ON user_connections(requester_id, status);
      CREATE INDEX IF NOT EXISTS idx_conn_addressee_status ON user_connections(addressee_id, status);
    `);
    console.log('Database schemas verified (RBAC roles, subscriptions, per-user modules & chat).');
  } catch (err) {
    console.error('Schema verification warning:', err.message);
  }
}