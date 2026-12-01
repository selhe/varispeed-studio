<?php
/** SQL for the presets table (always scoped to the owner) */
class PresetRepository
{
    public function __construct(private Database $db)
    {
    }

    public function forUser(int $userId): array
    {
        return $this->db->fetchAll('SELECT id, name, rate FROM presets WHERE user_id = ? ORDER BY rate, name', [$userId]);
    }

    public function find(int $userId, int $id): ?array
    {
        return $this->db->fetchOne('SELECT id, name, rate FROM presets WHERE user_id = ? AND id = ?', [$userId, $id]);
    }

    public function nameTaken(int $userId, string $name): bool
    {
        return (int) $this->db->fetchValue('SELECT COUNT(*) FROM presets WHERE user_id = ? AND LOWER(name) = LOWER(?)', [$userId, $name]) > 0;
    }

    public function create(int $userId, string $name, float $rate): int
    {
        return $this->db->insert('INSERT INTO presets (user_id, name, rate) VALUES (?, ?, ?)', [$userId, $name, $rate]);
    }

    public function delete(int $userId, int $id): void
    {
        $this->db->execute('DELETE FROM presets WHERE user_id = ? AND id = ?', [$userId, $id]);
    }
}
