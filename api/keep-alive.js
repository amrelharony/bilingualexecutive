// Vercel Cron keep-alive.
// Pings the Supabase free-tier database so it doesn't pause after 7 days of
// inactivity. Scheduled daily via the "crons" entry in vercel.json — runs from
// the production deployment regardless of repo activity (unlike the GitHub
// Actions cron, which GitHub disables after 60 days of repo inactivity).
//
// The anon key below is the same public key the app already ships with
// (see js/app.js); RLS protects the data, so it is safe to expose here.

const SUPABASE_URL = 'https://qbgfduhsgrdfonxpqywu.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFiZ2ZkdWhzZ3JkZm9ueHBxeXd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNjQ0MzcsImV4cCI6MjA4Mjk0MDQzN30.0FGzq_Vg2oYwl8JZXBrAqNmqTBWUnzJTEAdgPap7up4';

module.exports = async (req, res) => {
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/guestbook_entries?select=id&limit=1`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );
    const ok = r.status >= 200 && r.status < 300;
    res.status(ok ? 200 : 500).json({
      ok,
      supabaseStatus: r.status,
      ranAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
};
