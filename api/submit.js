import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// Simple in-memory rate limiter (use Upstash Redis in production)
const rateLimits = new Map();

function checkRateLimit(key, maxAttempts = 5, windowMs = 30000) {
  const now = Date.now();
  const record = rateLimits.get(key) || { attempts: [], resetAt: now + windowMs };
  
  // Clean old attempts
  record.attempts = record.attempts.filter(t => t > now - windowMs);
  
  if (record.attempts.length >= maxAttempts) {
    return false;
  }
  
  record.attempts.push(now);
  rateLimits.set(key, record);
  return true;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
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

    const { challenge_id, flag } = req.body;
    if (!challenge_id || !flag) {
      return res.status(400).json({ error: 'Missing challenge_id or flag' });
    }

    // Rate limiting
    const rateLimitKey = `submit:${user.id}:${challenge_id}`;
    if (!checkRateLimit(rateLimitKey)) {
      return res.status(429).json({ error: 'Too many attempts. Wait 30 seconds.' });
    }

    // Fetch challenge
    const { data: challenge, error: chError } = await supabase
      .from('challenges')
      .select('*')
      .eq('id', challenge_id)
      .eq('is_visible', true)
      .single();

    if (chError || !challenge) {
      return res.status(404).json({ error: 'Challenge not found' });
    }

    // Check if already solved
    const { data: existingSolve } = await supabase
      .from('submissions')
      .select('id')
      .eq('user_id', user.id)
      .eq('challenge_id', challenge_id)
      .eq('is_correct', true)
      .single();

    if (existingSolve) {
      return res.status(400).json({ error: 'Already solved' });
    }

    // Check max attempts if set
    if (challenge.max_attempts) {
      const { count } = await supabase
        .from('submissions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('challenge_id', challenge_id);

      if (count >= challenge.max_attempts) {
        return res.status(400).json({ error: 'Maximum attempts reached' });
      }
    }

    // Get user's team_id
    const { data: profile } = await supabase
      .from('profiles')
      .select('team_id')
      .eq('id', user.id)
      .single();

    // Check flag
    const isCorrect = flag.trim() === challenge.flag.trim();
    const pointsEarned = isCorrect ? challenge.points : 0;

    // Insert submission (trigger will update scores)
    const { error: subError } = await supabase
      .from('submissions')
      .insert({
        user_id: user.id,
        challenge_id: challenge_id,
        team_id: profile?.team_id || null,
        flag_attempt: flag,
        is_correct: isCorrect,
        points_earned: pointsEarned
      });

    if (subError) throw subError;

    return res.status(200).json({
      correct: isCorrect,
      points: pointsEarned
    });
  } catch (error) {
    console.error('Error submitting flag:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
