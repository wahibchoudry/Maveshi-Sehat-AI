require('dotenv').config();
const { Pool } = require('pg');

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    }
  : {
      user: process.env.DB_USER,
      host: process.env.DB_HOST,
      database: process.env.DB_NAME,
      password: process.env.DB_PASSWORD,
      port: process.env.DB_PORT,
    };

const pool = new Pool(poolConfig);

let migrationsExecuted = false;

pool.connect((err, client, release) => {
  if (err) {
    console.error('Error connecting to PostgreSQL:', err.message);
  } else {
    console.log('✅ Successfully connected to PostgreSQL Database!');

    if (migrationsExecuted) {
      release();
      return;
    }
    migrationsExecuted = true;

    client.query(`
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS image_url VARCHAR(255);
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS first_aid TEXT[];
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS disease_urdu VARCHAR(100);

      ALTER TABLE announcements ALTER COLUMN target_audience TYPE VARCHAR(255);

      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS name_urdu VARCHAR(255);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS license_expiry VARCHAR(100);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS cnic VARCHAR(50);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS whatsapp VARCHAR(20);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS email VARCHAR(255);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS password VARCHAR(255);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS province VARCHAR(100);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS city VARCHAR(100);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS business_hours VARCHAR(100);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS license_document_url VARCHAR(500);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS cnic_document_url VARCHAR(500);

      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS name_urdu VARCHAR(255);
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS manufacturer VARCHAR(255);
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS min_stock INT DEFAULT 10;
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS max_stock INT DEFAULT 100;
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS dosage_form VARCHAR(100);
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS strength VARCHAR(100);
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS batch_number VARCHAR(100);
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS expiry_date VARCHAR(100);
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS active_ingredients TEXT;
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS prescription_required BOOLEAN DEFAULT FALSE;
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS image_url VARCHAR(255);
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS last_restocked TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

      ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_name_urdu VARCHAR(255);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_address TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS phone VARCHAR(50);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS transaction_id VARCHAR(100);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT 'unpaid';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS sender_phone VARCHAR(50);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_proof_url TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_rate DECIMAL(5, 2) DEFAULT 10.00;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS admin_commission DECIMAL(10, 2) DEFAULT 0.00;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS pharmacy_earnings DECIMAL(10, 2) DEFAULT 0.00;

      -- Pharmacy Direct Payment & Commission Columns
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS payment_wallet_type VARCHAR(50) DEFAULT 'JazzCash';
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS payment_account_title VARCHAR(150);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS payment_account_number VARCHAR(50);
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS commission_rate DECIMAL(5, 2) DEFAULT 10.00;
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS commission_due DECIMAL(10, 2) DEFAULT 0.00;
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS commission_paid DECIMAL(10, 2) DEFAULT 0.00;
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT FALSE;
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS lock_reason TEXT;

      -- Pharmacy Commission Settlement Ledger
      CREATE TABLE IF NOT EXISTS pharmacy_commission_settlements (
        id SERIAL PRIMARY KEY,
        pharmacy_id INT REFERENCES pharmacies(id) ON DELETE CASCADE,
        pharmacy_name VARCHAR(255),
        amount DECIMAL(10, 2) NOT NULL,
        payment_method VARCHAR(50) DEFAULT 'JazzCash',
        account_number VARCHAR(50) DEFAULT '03054758667',
        sender_phone VARCHAR(50) NOT NULL,
        transaction_id VARCHAR(100) NOT NULL,
        proof_image_url TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        admin_notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TIMESTAMP
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS scans_used INT DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(50) DEFAULT 'free';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_plan VARCHAR(50) DEFAULT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMP DEFAULT NULL;

      CREATE TABLE IF NOT EXISTS subscription_requests (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        user_name VARCHAR(100),
        user_phone VARCHAR(20),
        plan_type VARCHAR(50) NOT NULL,
        amount DECIMAL(10, 2) NOT NULL DEFAULT 300.00,
        payment_method VARCHAR(50) DEFAULT 'JazzCash',
        account_number VARCHAR(50) DEFAULT '03054758667',
        sender_phone VARCHAR(50) NOT NULL,
        transaction_id VARCHAR(100),
        proof_image_url TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        admin_notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id SERIAL PRIMARY KEY,
        order_id VARCHAR(20) REFERENCES orders(id) ON DELETE CASCADE,
        medicine_id INT REFERENCES medicines(id) ON DELETE CASCADE,
        quantity INT NOT NULL,
        price DECIMAL(10, 2) NOT NULL
      );

      ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_vaccination BOOLEAN DEFAULT FALSE;
      ALTER TABLE messages ADD COLUMN IF NOT EXISTS vaccination_data JSONB;
      ALTER TABLE messages ADD COLUMN IF NOT EXISTS consultation_id INT REFERENCES consultations(id) ON DELETE SET NULL;
      
      ALTER TABLE users ADD COLUMN IF NOT EXISTS availability_schedule TEXT DEFAULT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS consultation_mode TEXT DEFAULT 'Chat + Video';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS cnic VARCHAR(50);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS cnic_document_url VARCHAR(500);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS vet_status VARCHAR(20);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS vet_message TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS farmer_since TIMESTAMP;
      ALTER TABLE users ALTER COLUMN license_document_url TYPE VARCHAR(500);

      CREATE TABLE IF NOT EXISTS user_notifications (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        title_en VARCHAR(255) NOT NULL,
        title_ur VARCHAR(255),
        message_en TEXT NOT NULL,
        message_ur TEXT,
        data JSONB DEFAULT '{}'::jsonb,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS user_push_tokens (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        fcm_token TEXT NOT NULL UNIQUE,
        platform VARCHAR(20) DEFAULT 'android',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS user_notification_preferences (
        user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        enabled BOOLEAN DEFAULT TRUE,
        consultations BOOLEAN DEFAULT TRUE,
        messages BOOLEAN DEFAULT TRUE,
        prescriptions BOOLEAN DEFAULT TRUE,
        announcements BOOLEAN DEFAULT TRUE,
        sound BOOLEAN DEFAULT TRUE,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS farmer_vaccinations (
        id SERIAL PRIMARY KEY,
        farmer_id INT REFERENCES users(id) ON DELETE CASCADE,
        vaccine_name VARCHAR(255) NOT NULL,
        animal_type VARCHAR(100) DEFAULT 'Cattle',
        administered_date DATE NOT NULL,
        next_due_date DATE,
        status VARCHAR(50) DEFAULT 'Upcoming',
        notes TEXT,
        administered_by VARCHAR(255) DEFAULT 'Self-Administered',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS forum_posts (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(100) DEFAULT 'General',
        image_url VARCHAR(500),
        likes_count INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS forum_comments (
        id SERIAL PRIMARY KEY,
        post_id INT REFERENCES forum_posts(id) ON DELETE CASCADE,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        comment TEXT NOT NULL,
        parent_comment_id INT REFERENCES forum_comments(id) ON DELETE CASCADE,
        image_url VARCHAR(500),
        likes_count INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS image_url VARCHAR(500);
      ALTER TABLE forum_comments ADD COLUMN IF NOT EXISTS image_url VARCHAR(500);

      CREATE TABLE IF NOT EXISTS uploaded_files (
        filename VARCHAR(255) PRIMARY KEY,
        mime_type VARCHAR(100),
        data BYTEA,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE otps ADD COLUMN IF NOT EXISTS attempts INT DEFAULT 0;

      -- Vet ratings
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS rating INT;
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS review TEXT;
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS rating_date TIMESTAMP;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avg_rating DECIMAL(3, 2);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS total_reviews INT DEFAULT 0;

      -- Store settings and prescriptions attached to orders
      ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS settings JSONB;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS prescription_url TEXT;

      -- A deleted medicine is only hidden, so that orders keep their items
      ALTER TABLE medicines ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;

      ALTER TABLE detections ADD COLUMN IF NOT EXISTS description_urdu TEXT;
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS first_aid_urdu TEXT[];
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS breed VARCHAR(100);
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS details JSONB;
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS needs_vet_review BOOLEAN DEFAULT FALSE;
      ALTER TABLE detections ADD COLUMN IF NOT EXISTS animal_tag VARCHAR(100);

      -- Scans belong to a user id. Older scans only stored the owner's name, so they are linked once, when the
      -- column is first added, and only where exactly one account (older than the scan) has that name.
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'detections' AND column_name = 'owner_id'
        ) THEN
          ALTER TABLE detections ADD COLUMN owner_id INT REFERENCES users(id) ON DELETE SET NULL;
          UPDATE detections d SET owner_id = u.id
          FROM users u
          WHERE LOWER(TRIM(u.full_name)) = LOWER(TRIM(d.owner_name))
            AND u.created_at <= d.created_at
            AND NOT EXISTS (
              SELECT 1 FROM users other
              WHERE other.id <> u.id AND LOWER(TRIM(other.full_name)) = LOWER(TRIM(d.owner_name))
            );
        END IF;
      END $$;
      CREATE INDEX IF NOT EXISTS idx_detections_owner_id ON detections (owner_id);

      -- Link conversations with consultations
      ALTER TABLE conversations ADD COLUMN IF NOT EXISTS consultation_id INT REFERENCES consultations(id) ON DELETE CASCADE;
      CREATE INDEX IF NOT EXISTS idx_conversations_consultation_id ON conversations (consultation_id);
      CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages (conversation_id, created_at);

      -- When each person last read the chat, for the unread count. Existing chats start as read.
      ALTER TABLE conversations ADD COLUMN IF NOT EXISTS farmer_read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE conversations ADD COLUMN IF NOT EXISTS vet_read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

      -- How a case ended, the follow-up, and removal from one person's list only
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS outcome VARCHAR(50);
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS discharge_notes TEXT;
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS follow_up_date TIMESTAMP;
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS follow_up_reminded BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS follow_up_of INT REFERENCES consultations(id) ON DELETE SET NULL;
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS hidden_by_farmer BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE consultations ADD COLUMN IF NOT EXISTS hidden_by_vet BOOLEAN NOT NULL DEFAULT FALSE;

      -- Online payments through Safepay. The payer's account number is never stored.
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose VARCHAR(30) NOT NULL,
        method VARCHAR(20) NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        tracker VARCHAR(100) NOT NULL UNIQUE,
        environment VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        expires_at TIMESTAMP,
        paid_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE payments ADD COLUMN IF NOT EXISTS plan VARCHAR(50) NOT NULL DEFAULT 'monthly_300';
      CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments (user_id, created_at);

      -- One list of vaccinations: the farmer's own and those a vet sent in a chat (message_id).
      -- A dose that is only planned has no administered_date.
      ALTER TABLE farmer_vaccinations ALTER COLUMN administered_date DROP NOT NULL;
      ALTER TABLE farmer_vaccinations ADD COLUMN IF NOT EXISTS vet_id INT REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE farmer_vaccinations ADD COLUMN IF NOT EXISTS message_id INT REFERENCES messages(id) ON DELETE SET NULL;
      ALTER TABLE farmer_vaccinations ADD COLUMN IF NOT EXISTS animal_tag VARCHAR(100);
      ALTER TABLE farmer_vaccinations ADD COLUMN IF NOT EXISTS hidden_by_farmer BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE farmer_vaccinations ADD COLUMN IF NOT EXISTS reminder_stage SMALLINT NOT NULL DEFAULT 0;
      -- Days from this dose to the next one, set by the vet
      ALTER TABLE farmer_vaccinations ADD COLUMN IF NOT EXISTS repeat_days INT;

      -- Language of the app on that phone, for the text of its push notifications
      ALTER TABLE user_push_tokens ADD COLUMN IF NOT EXISTS language VARCHAR(20);
      -- Whether that app shows ringing calls itself; older ones need an ordinary notification
      ALTER TABLE user_push_tokens ADD COLUMN IF NOT EXISTS rings_calls BOOLEAN NOT NULL DEFAULT false;

      UPDATE farmer_vaccinations SET status = 'Completed' WHERE next_due_date IS NULL AND status IS DISTINCT FROM 'Completed';
      CREATE INDEX IF NOT EXISTS idx_farmer_vaccinations_farmer_id ON farmer_vaccinations (farmer_id);
      CREATE INDEX IF NOT EXISTS idx_farmer_vaccinations_message_id ON farmer_vaccinations (message_id);
    `, (migrationErr) => {
      release();
      if (migrationErr) {
        console.error('❌ Error executing migrations:', migrationErr.message);
      } else {
        console.log('✅ PostgreSQL tables verified and updated!');
      }
    });
  }
});

module.exports = pool;
