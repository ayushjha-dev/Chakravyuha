import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function verifyAdmin(token) {
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return { error: 'Invalid token', status: 401 };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return { error: 'Forbidden', status: 403 };
  }

  return { user };
}

export default async function handler(req, res) {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: 'Missing token' });
    }

    const auth = await verifyAdmin(token);
    if (auth.error) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const { resource } = req.query;

    // ============================================
    // CHALLENGES
    // ============================================
    if (resource === 'challenges') {
      if (req.method === 'GET') {
        const { data, error } = await supabase
          .from('challenges')
          .select('*, category:categories(name)')
          .order('created_at', { ascending: false });

        if (error) throw error;
        return res.status(200).json(data);
      }

      if (req.method === 'POST') {
        const { data, error } = await supabase
          .from('challenges')
          .insert(req.body)
          .select()
          .single();

        if (error) throw error;
        return res.status(201).json(data);
      }

      if (req.method === 'PATCH') {
        const { id } = req.query;
        if (!id) {
          return res.status(400).json({ error: 'Missing id' });
        }

        const { data, error } = await supabase
          .from('challenges')
          .update(req.body)
          .eq('id', id)
          .select()
          .single();

        if (error) throw error;
        return res.status(200).json({ success: true });
      }

      if (req.method === 'DELETE') {
        const { id } = req.query;
        if (!id) {
          return res.status(400).json({ error: 'Missing id' });
        }

        const { error } = await supabase
          .from('challenges')
          .delete()
          .eq('id', id);

        if (error) throw error;
        return res.status(200).json({ success: true });
      }
    }

    // ============================================
    // HINTS
    // ============================================
    if (resource === 'hints') {
      if (req.method === 'POST') {
        const { data, error } = await supabase
          .from('hints')
          .insert(req.body)
          .select()
          .single();

        if (error) throw error;
        return res.status(201).json({ id: data.id });
      }
    }

    // ============================================
    // USERS
    // ============================================
    if (resource === 'users') {
      if (req.method === 'GET') {
        const { data, error } = await supabase
          .from('profiles')
          .select('*, team:teams(name)')
          .order('created_at', { ascending: false });

        if (error) throw error;
        return res.status(200).json(data);
      }
    }

    // ============================================
    // SETTINGS
    // ============================================
    if (resource === 'settings') {
      if (req.method === 'GET') {
        const { data, error } = await supabase
          .from('ctf_settings')
          .select('*');

        if (error) throw error;

        // Convert to flat object
        const settings = {};
        data.forEach(row => {
          settings[row.key] = row.value;
        });

        return res.status(200).json(settings);
      }

      if (req.method === 'PATCH') {
        // Upsert settings
        const updates = Object.entries(req.body).map(([key, value]) => ({
          key,
          value: String(value)
        }));

        const { error } = await supabase
          .from('ctf_settings')
          .upsert(updates, { onConflict: 'key' });

        if (error) throw error;
        return res.status(200).json({ success: true });
      }
    }

    // ============================================
    // ANNOUNCEMENTS
    // ============================================
    if (resource === 'announcements') {
      if (req.method === 'GET') {
        const { data, error } = await supabase
          .from('announcements')
          .select('*, author:profiles(username)')
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(20);

        if (error) throw error;
        return res.status(200).json(data);
      }

      if (req.method === 'POST') {
        const { data, error } = await supabase
          .from('announcements')
          .insert({
            ...req.body,
            author_id: auth.user.id
          })
          .select()
          .single();

        if (error) throw error;
        return res.status(201).json({ id: data.id });
      }
    }

    // ============================================
    // STATS
    // ============================================
    if (resource === 'stats') {
      if (req.method === 'GET') {
        const [
          { count: totalUsers },
          { count: totalTeams },
          { count: totalChallenges },
          { count: totalSubmissions }
        ] = await Promise.all([
          supabase.from('profiles').select('*', { count: 'exact', head: true }),
          supabase.from('teams').select('*', { count: 'exact', head: true }),
          supabase.from('challenges').select('*', { count: 'exact', head: true }),
          supabase.from('submissions').select('*', { count: 'exact', head: true })
        ]);

        return res.status(200).json({
          totalUsers,
          totalTeams,
          totalChallenges,
          totalSubmissions
        });
      }
    }

    return res.status(400).json({ error: 'Invalid resource' });
  } catch (error) {
    console.error('Admin API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
