-- STOP. Set SUPABASE_SERVICE_ROLE_KEY in Vercel (Production, server side only)
-- and redeploy BEFORE you run this file.
--
-- /api/chat counts each question with chat_rate_check(). Until now the public key
-- in the page could call it too, so one person could use up the whole day's chat
-- for every reader. After this file only the service role can call it.
--
-- If the variable is missing or wrong, the count is refused, and /api/chat lets
-- questions through without any daily limit. To check afterwards: ask Amr two
-- questions and read the x-ratelimit-daily header of /api/chat. It must rise.
-- If it stays at 0, the key is not working.
revoke execute on function public.chat_rate_check(text, integer, integer) from public, anon, authenticated;
grant execute on function public.chat_rate_check(text, integer, integer) to service_role;
