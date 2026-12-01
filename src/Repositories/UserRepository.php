<?php
/** SQL for the users table */
class UserRepository
{
    public function __construct(private Database $db)
    {
    }

    public function findById(int $id): ?array
    {
        return $this->db->fetchOne('SELECT id, username, email, created_at FROM users WHERE id = ?', [$id]);
    }

    /** Includes password_hash: only AuthService uses this, and never returns it to the client */
    public function findByUsername(string $username): ?array
    {
        return $this->db->fetchOne('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [$username]);
    }

    public function usernameOrEmailTaken(string $username, string $email): bool
    {
        return (int) $this->db->fetchValue(
            'SELECT COUNT(*) FROM users WHERE LOWER(username) = LOWER(?) OR email = ?',
            [$username, $email]
        ) > 0;
    }

    public function create(string $username, string $email, string $passwordHash): int
    {
        return $this->db->insert(
            'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
            [$username, $email, $passwordHash]
        );
    }
}
