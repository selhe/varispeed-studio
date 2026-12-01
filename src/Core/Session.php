<?php
/**
 * PHP session wrapper: who is logged in, plus a CSRF token that every
 * POST/PUT/DELETE must send back in the X-CSRF-Token header.
 */
class Session
{
    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        // Render terminates HTTPS at its proxy, so check the forwarded protocol too
        $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
        session_set_cookie_params([
            'httponly' => true,    // JavaScript can't read the session cookie (limits XSS damage)
            'secure' => $https,
            'samesite' => 'Lax',
            'path' => '/',
        ]);
        session_start();
    }

    public static function userId(): ?int
    {
        return isset($_SESSION['user_id']) ? (int) $_SESSION['user_id'] : null;
    }

    /** 401 unless someone is logged in */
    public static function requireUserId(): int
    {
        $id = self::userId();
        if ($id === null) {
            throw new HttpException('Please log in first.', 401);
        }
        return $id;
    }

    public static function login(int $userId): void
    {
        session_regenerate_id(true);   // new session id on login prevents session fixation
        $_SESSION['user_id'] = $userId;
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }

    public static function logout(): void
    {
        $_SESSION = [];
        session_regenerate_id(true);
    }

    public static function csrfToken(): string
    {
        return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    }

    public static function checkCsrf(string $token): void
    {
        if ($token === '' || !hash_equals(self::csrfToken(), $token)) {
            throw new HttpException('Your session expired. Please reload the page.', 403);
        }
    }
}
