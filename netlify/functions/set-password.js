// Admin-only endpoint: sets a new password for any person (existing or newly
// created) without needing their old one. If no password is supplied, a random
// one is generated. Protected like the other admin functions:
//   1. the caller must send a valid Supabase session token, and
//   2. that user must have is_admin = true.
// The service-role key stays on the server and never reaches the browser.

const { createClient } = require('@supabase/supabase-js');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function randomPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  const token = (event.headers.authorization || event.headers.Authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return json(401, { error: 'Missing auth token' });

  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

  const { data: { user: caller }, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !caller) return json(401, { error: 'Invalid session' });

  const { data: callerProfile } = await admin.from('profiles').select('is_admin').eq('id', caller.id).single();
  if (!callerProfile || !callerProfile.is_admin) return json(403, { error: 'Only admins can set passwords.' });

  try {
    const { userId, password } = JSON.parse(event.body || '{}');
    if (!userId) return json(400, { error: 'userId is required.' });
    if (password && String(password).length < 8) return json(400, { error: 'The password must be at least 8 characters.' });

    const newPassword = password ? String(password) : randomPassword();
    const { error } = await admin.auth.admin.updateUserById(userId, { password: newPassword });
    if (error) throw error;

    return json(200, { success: true, password: newPassword });
  } catch (err) {
    console.error(err);
    return json(500, { error: err.message });
  }
};
