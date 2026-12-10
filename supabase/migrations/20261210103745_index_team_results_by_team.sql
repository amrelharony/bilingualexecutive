SET LOCAL lock_timeout = '3s';

CREATE INDEX IF NOT EXISTS team_results_team_id_idx
    ON public.team_results (team_id);
