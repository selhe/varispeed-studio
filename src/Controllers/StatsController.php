<?php
/** HTTP layer for listening statistics */
class StatsController
{
    public function __construct(private StatsService $stats)
    {
    }

    public function show(Request $request): array
    {
        return [200, $this->stats->forUser(Session::requireUserId())];
    }
}
