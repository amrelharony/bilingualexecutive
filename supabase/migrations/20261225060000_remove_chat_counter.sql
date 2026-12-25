-- The book chat no longer calls an AI service, so nothing counts questions any more.
-- Run this once the site without /api/chat is live. It removes the daily counter and
-- its rows, and closes a function that anyone could call with the public key.
drop function if exists public.chat_rate_check(text, integer, integer);
drop function if exists public.cleanup_old_chat_usage();
drop table if exists public.chat_usage;

notify pgrst, 'reload schema';
