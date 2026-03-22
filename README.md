# Chakravyuha — CTF Platform

A completely serverless, Jeopardy-style Capture The Flag platform.

**Auth + Database** → Supabase | **Hosting + Serverless API** → Vercel

Zero servers to manage. Deploys in under 10 minutes. Runs free for most CTF events.

## Features

- **Jeopardy-style challenges** grouped by category (Web, Crypto, Pwn, etc.)
- **Flag submission** with rate limiting
- **Hint system** where players pay points to unlock hints
- **Team support** with invite tokens
- **Live leaderboards** for individuals and teams
- **Admin panel** for challenge management
- **Announcements** system
- **Fully serverless** architecture

## Quick Start

### Prerequisites

- Node.js 18+
- Supabase account
- Vercel account (optional for deployment)

### 1. Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run:
   - `supabase/migrations/001_schema.sql`
   - `supabase/migrations/002_functions.sql`
3. Go to **Project Settings → API** and copy:
   - Project URL
   - anon/public key
   - service_role key

### 2. Local Development

```bash
# Install root dependencies
npm install

# Install frontend dependencies
cd frontend && npm install && cd ..

# Configure environment variables
cp frontend/.env.example frontend/.env.local
# Edit frontend/.env.local with your Supabase URL and anon key

# Create root .env for serverless functions
cat > .env << EOF
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
EOF

# Start Vercel dev server (API on port 3000)
vercel dev

# In another terminal, start frontend dev server
cd frontend && npm run dev
```

Visit `http://localhost:5173`

### 3. Create Admin User

After registering your first account, promote it to admin:

```sql
-- In Supabase SQL Editor
SELECT make_admin('your@email.com');
```

Log out and back in to see the Admin panel.

### 4. Deploy to Vercel

```bash
vercel

# Add environment variables
vercel env add SUPABASE_URL
vercel env add SUPABASE_SERVICE_KEY
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY

# Deploy to production
vercel --prod
```

## Project Structure

```
ctf-platform/
├── api/                    # Vercel Serverless Functions
│   ├── challenges.js       # GET challenges
│   ├── submit.js           # POST flag submission
│   ├── hints.js            # GET/POST hints
│   ├── scoreboard.js       # GET leaderboard
│   ├── profile.js          # GET/POST user profile & teams
│   └── admin.js            # Admin CRUD operations
├── supabase/
│   └── migrations/
│       ├── 001_schema.sql  # Database schema, RLS, triggers
│       └── 002_functions.sql # Helper functions
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # Complete React SPA
│   │   └── main.jsx        # Entry point
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── vercel.json             # Vercel configuration
└── package.json            # Root dependencies
```

## Architecture

- **Frontend**: React 18 SPA built with Vite, served from Vercel CDN
- **API**: Node.js serverless functions on Vercel
- **Database**: PostgreSQL on Supabase with Row Level Security
- **Auth**: Supabase Auth (email/password)

## Documentation

See `DOCUMENTATION.md` for complete technical documentation including:
- Database schema deep dive
- API reference
- Security hardening
- Deployment guide
- Admin guide
- Troubleshooting

## License

MIT
