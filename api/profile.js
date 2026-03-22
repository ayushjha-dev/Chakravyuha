import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default async function handler(req, res) {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: 'Missing token' });
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    if (req.method === 'GET') {
      // Fetch user profile with team info
      const { data: profile, error } = await supabase
        .from('profiles')
        .select(`
          *,
          team:teams(id, name, token, score, country)
        `)
        .eq('id', user.id)
        .single();

      if (error) throw error;
      return res.status(200).json(profile);
    }

    if (req.method === 'POST') {
      const { action, team_name, team_token, country } = req.body;

      if (action === 'create') {
        // Create a new team
        if (!team_name) {
          return res.status(400).json({ error: 'Missing team_name' });
        }

        const { data: team, error: teamError } = await supabase
          .from('teams')
          .insert({ name: team_name, country: country || null })
          .select()
          .single();

        if (teamError) {
          if (teamError.code === '23505') {
            return res.status(400).json({ error: 'Team name already taken' });
          }
          throw teamError;
        }

        // Update user's team_id
        await supabase
          .from('profiles')
          .update({ team_id: team.id })
          .eq('id', user.id);

        return res.status(200).json({ success: true, team });
      }

      if (action === 'join') {
        // Join existing team by token
        if (!team_token) {
          return res.status(400).json({ error: 'Missing team_token' });
        }

        const { data: team, error: teamError } = await supabase
          .from('teams')
          .select('*')
          .eq('token', team_token)
          .single();

        if (teamError || !team) {
          return res.status(404).json({ error: 'Invalid team token' });
        }

        // Update user's team_id
        await supabase
          .from('profiles')
          .update({ team_id: team.id })
          .eq('id', user.id);

        return res.status(200).json({ success: true, team });
      }

      return res.status(400).json({ error: 'Invalid action' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Error handling profile:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
