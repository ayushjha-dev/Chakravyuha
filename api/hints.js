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
      // List hints for a challenge
      const { challenge_id } = req.query;
      if (!challenge_id) {
        return res.status(400).json({ error: 'Missing challenge_id' });
      }

      // Fetch hints
      const { data: hints, error } = await supabase
        .from('hints')
        .select('*')
        .eq('challenge_id', challenge_id)
        .order('sort_order', { ascending: true });

      if (error) throw error;

      // Fetch user's unlocked hints
      const { data: unlocks } = await supabase
        .from('hint_unlocks')
        .select('hint_id')
        .eq('user_id', user.id);

      const unlockedIds = new Set(unlocks?.map(u => u.hint_id) || []);

      // Return hints with content only if unlocked
      const enrichedHints = hints.map(h => ({
        id: h.id,
        cost: h.cost,
        sort_order: h.sort_order,
        unlocked: unlockedIds.has(h.id),
        content: unlockedIds.has(h.id) ? h.content : null
      }));

      return res.status(200).json(enrichedHints);
    }

    if (req.method === 'POST') {
      // Unlock a hint
      const { hint_id } = req.body;
      if (!hint_id) {
        return res.status(400).json({ error: 'Missing hint_id' });
      }

      // Check if already unlocked
      const { data: existingUnlock } = await supabase
        .from('hint_unlocks')
        .select('*')
        .eq('user_id', user.id)
        .eq('hint_id', hint_id)
        .single();

      if (existingUnlock) {
        // Already unlocked, return content
        const { data: hint } = await supabase
          .from('hints')
          .select('content, cost')
          .eq('id', hint_id)
          .single();

        return res.status(200).json({
          content: hint.content,
          cost: 0
        });
      }

      // Fetch hint
      const { data: hint, error: hintError } = await supabase
        .from('hints')
        .select('*')
        .eq('id', hint_id)
        .single();

      if (hintError || !hint) {
        return res.status(404).json({ error: 'Hint not found' });
      }

      // Deduct points
      await supabase.rpc('deduct_hint_points', {
        p_user_id: user.id,
        p_cost: hint.cost
      });

      // Insert unlock record
      await supabase
        .from('hint_unlocks')
        .insert({
          user_id: user.id,
          hint_id: hint_id
        });

      return res.status(200).json({
        content: hint.content,
        cost: hint.cost
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Error handling hints:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
