<?php
/** SQL for tags and the track_tags many-to-many table */
class TagRepository
{
    public function __construct(private Database $db)
    {
    }

    /** Tags used in this user's library, with how many tracks have each */
    public function forUser(int $userId): array
    {
        return $this->db->fetchAll(
            'SELECT g.name, COUNT(*) AS tracks
             FROM tags g
             JOIN track_tags tt ON tt.tag_id = g.id
             JOIN tracks t ON t.id = tt.track_id
             WHERE t.user_id = ?
             GROUP BY g.name
             ORDER BY g.name',
            [$userId]
        );
    }

    /** @return array track id => list of tag names, for many tracks in one query */
    public function namesForTracks(array $trackIds): array
    {
        $map = array_fill_keys($trackIds, []);
        if (count($trackIds) === 0) {
            return $map;
        }
        $placeholders = implode(', ', array_fill(0, count($trackIds), '?'));
        $rows = $this->db->fetchAll(
            "SELECT tt.track_id, g.name FROM track_tags tt JOIN tags g ON g.id = tt.tag_id
             WHERE tt.track_id IN ($placeholders) ORDER BY g.name",
            $trackIds
        );
        foreach ($rows as $row) {
            $map[$row['track_id']][] = $row['name'];
        }
        return $map;
    }

    public function idFor(string $name): int
    {
        $id = $this->db->fetchValue('SELECT id FROM tags WHERE name = ?', [$name]);
        return $id !== false ? (int) $id : $this->db->insert('INSERT INTO tags (name) VALUES (?)', [$name]);
    }

    /** Replaces all tags of a track */
    public function setForTrack(int $trackId, array $tagIds): void
    {
        $this->db->execute('DELETE FROM track_tags WHERE track_id = ?', [$trackId]);
        foreach ($tagIds as $tagId) {
            $this->db->execute('INSERT INTO track_tags (track_id, tag_id) VALUES (?, ?)', [$trackId, $tagId]);
        }
    }
}
