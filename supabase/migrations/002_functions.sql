-- RPC function to deduct hint points
CREATE OR REPLACE FUNCTION deduct_hint_points(p_user_id UUID, p_cost INTEGER)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE profiles
  SET score = GREATEST(score - p_cost, 0)
  WHERE id = p_user_id;
END;
$$;

-- Helper function to make a user admin
CREATE OR REPLACE FUNCTION make_admin(p_email TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_user_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM auth.users WHERE email = p_email;
  IF v_user_id IS NULL THEN RETURN 'User not found'; END IF;
  UPDATE profiles SET role = 'admin' WHERE id = v_user_id;
  RETURN 'Done — user is now admin: ' || p_email;
END;
$$;
