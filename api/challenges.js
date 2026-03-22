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

    // Get user profile to check role
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const isAdmin = profile?.role === 'admin';

    // Fetch challenges with category info
    const { data: challenges, error } = await supabase
      .from('challenges')
      .select(`
        *,
        category:categories(id, name, icon, color)
      `)
      .eq('is_visible', isAdmin ? undefined : true)
      .order('points', { ascending: true });

    if (error) throw error;

    // Check which challenges the user has solved
    const { data: solvedSubmissions } = await supabase
      .from('submissions')
      .select('challenge_id')
      .eq('user_id', user.id)
      .eq('is_correct', true);

    const solvedIds = new Set(solvedSubmissions?.map(s => s.challenge_id) || []);

    // Add solved flag to each challenge
    const enrichedChallenges = challenges.map(ch => ({
      ...ch,
      solved: solvedIds.has(ch.id)
    }));

    return res.status(200).json(enrichedChallenges);
  } catch (error) {
    console.error('Error fetching challenges:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
