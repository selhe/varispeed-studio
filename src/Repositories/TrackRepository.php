<?php
/**
 * SQL for the tracks table. Every query includes user_id, so a user can only
 * ever see or change their own tracks.
 */
class TrackRepository
{
    private const COLUMNS = 't.id, t.title, t.artist, t.file_hash, t.duration_sec, t.bpm, t.created_at';

    // Whitelist: the sort column comes from the user, so it is mapped, never inserted directly
    private const SORTS = [
        'title' => 't.title ASC',
        'artist' => 't.artist ASC, t.title ASC',
        'bpm' => 't.bpm ASC, t.title ASC',
        'newest' => 't.created_at DESC, t.id DESC',
    ];

    public function __construct(private Database $db)
    {
    }

    /**
     * One page of the library, filtered by text and/or tag.
     * @return array [rows, total number of matching rows]
     */
    public function search(int $userId, string $text, string $tag, string $sort, int $limit, int $offset): array
    {
        [$where, $params] = $this->filters($userId, $text, $tag);
        $order = self::SORTS[$sort] ?? self::SORTS['title'];

        $total = (int) $this->db->fetchValue("SELECT COUNT(*) FROM tracks t WHERE $where", $params);
        $rows = $this->db->fetchAll(
            'SELECT ' . self::COLUMNS . " FROM tracks t WHERE $where ORDER BY $order LIMIT ? OFFSET ?",
            array_merge($params, [$limit, $offset])
        );
        return [$rows, $total];
    }

    /** WHERE clause + parameters shared by the page query and the count query */
    private function filters(int $userId, string $text, string $tag): array
    {
        $where = 't.user_id = ?';
        $params = [$userId];
        if ($text !== '') {
            // escape LIKE wildcards with "!" so a search for "100%" means the literal text
            $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], strtolower($text));
            $pattern = '%' . $escaped . '%';
            $where .= " AND (LOWER(t.title) LIKE ? ESCAPE '!' OR LOWER(t.artist) LIKE ? ESCAPE '!')";
            array_push($params, $pattern, $pattern);
        }
        if ($tag !== '') {
            $where .= ' AND EXISTS (SELECT 1 FROM track_tags tt JOIN tags g ON g.id = tt.tag_id
                                    WHERE tt.track_id = t.id AND g.name = ?)';
            $params[] = strtolower($tag);
        }
        return [$where, $params];
    }

    public function find(int $userId, int $id): ?array
    {
        return $this->db->fetchOne('SELECT ' . self::COLUMNS . ' FROM tracks t WHERE t.user_id = ? AND t.id = ?', [$userId, $id]);
    }

    public function findByHash(int $userId, string $hash): ?array
    {
        return $this->db->fetchOne('SELECT ' . self::COLUMNS . ' FROM tracks t WHERE t.user_id = ? AND t.file_hash = ?', [$userId, $hash]);
    }

    /** Tracks that have a BPM; input for the mix algorithms */
    public function allWithBpm(int $userId): array
    {
        return $this->db->fetchAll(
            'SELECT ' . self::COLUMNS . ' FROM tracks t WHERE t.user_id = ? AND t.bpm IS NOT NULL ORDER BY t.title',
            [$userId]
        );
    }

    public function create(int $userId, array $t): int
    {
        return $this->db->insert(
            'INSERT INTO tracks (user_id, title, artist, file_hash, duration_sec, bpm) VALUES (?, ?, ?, ?, ?, ?)',
            [$userId, $t['title'], $t['artist'], $t['file_hash'], $t['duration_sec'], $t['bpm']]
        );
    }

    public function update(int $userId, int $id, array $t): void
    {
        $this->db->execute(
            'UPDATE tracks SET title = ?, artist = ?, bpm = ? WHERE user_id = ? AND id = ?',
            [$t['title'], $t['artist'], $t['bpm'], $userId, $id]
        );
    }

    public function delete(int $userId, int $id): void
    {
        $this->db->execute('DELETE FROM tracks WHERE user_id = ? AND id = ?', [$userId, $id]);
    }
}
