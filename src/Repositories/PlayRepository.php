<?php
/** SQL for the plays (listening history) table */
class PlayRepository
{
    public function __construct(private Database $db)
    {
    }

    public function create(int $trackId, ?int $presetId, float $rate): int
    {
        return $this->db->insert('INSERT INTO plays (track_id, preset_id, rate) VALUES (?, ?, ?)', [$trackId, $presetId, $rate]);
    }

    /** Every listen of this user, joined with the track: raw input for StatsService */
    public function historyForUser(int $userId): array
    {
        return $this->db->fetchAll(
            'SELECT p.rate, p.played_at, t.id AS track_id, t.title, t.artist, t.bpm
             FROM plays p
             JOIN tracks t ON t.id = p.track_id
             WHERE t.user_id = ?
             ORDER BY p.played_at',
            [$userId]
        );
    }
}
