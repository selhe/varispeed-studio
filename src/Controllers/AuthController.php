<?php
/** HTTP layer for registration, login, logout and "who am I" */
class AuthController
{
    public function __construct(private AuthService $auth)
    {
    }

    /** GET /auth/me: current user (or null) and the CSRF token the page must send back */
    public function me(Request $request): array
    {
        return [200, ['user' => $this->auth->currentUser(), 'csrf' => Session::csrfToken()]];
    }

    public function register(Request $request): array
    {
        $user = $this->auth->register($request->body());
        return [201, ['user' => $user, 'csrf' => Session::csrfToken(), 'message' => "Welcome, {$user['username']}!"]];
    }

    public function login(Request $request): array
    {
        $user = $this->auth->login($request->body());
        return [200, ['user' => $user, 'csrf' => Session::csrfToken(), 'message' => "Logged in as {$user['username']}."]];
    }

    public function logout(Request $request): array
    {
        Session::logout();
        return [200, ['user' => null, 'csrf' => Session::csrfToken(), 'message' => 'Logged out.']];
    }
}
