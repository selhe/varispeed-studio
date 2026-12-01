<?php
/** Login session + CSRF token (sent back in X-CSRF-Token on every change) */
class Session
{
    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        // Render's proxy handles HTTPS
        $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
        session_set_cookie_params([
            'httponly' => true,    // JS can't read the cookie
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
        session_regenerate_id(true);   // new id on login (session fixation)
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
