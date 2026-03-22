import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: 'Missing token' });
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    const { type = 'users' } = req.query;

    if (type === 'users') {
      const { data, error } = await supabase
        .from('v_user_leaderboard')
        .select('*')
        .limit(100);

      if (error) throw error;
      return res.status(200).json(data);
    }

    if (type === 'teams') {
      const { data, error } = await supabase
        .from('v_team_leaderboard')
        .select('*')
        .limit(100);

      if (error) throw error;
      return res.status(200).json(data);
    }

    return res.status(400).json({ error: 'Invalid type parameter' });
  } catch (error) {
    console.error('Error fetching scoreboard:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
