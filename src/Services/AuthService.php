<?php
/** Registration and login rules (no SQL here: that lives in UserRepository) */
class AuthService
{
    public function __construct(private UserRepository $users)
    {
    }

    public function register(array $input): array
    {
        $v = new Validator($input);
        $username = $v->username('username');
        $email = $v->email('email');
        $password = $v->password('password');

        if ($this->users->usernameOrEmailTaken($username, $email)) {
            throw new HttpException('That username or email is already registered.', 409);
        }
        // password_hash() salts and hashes (bcrypt); the plain password is never stored
        $id = $this->users->create($username, $email, password_hash($password, PASSWORD_DEFAULT));
        Session::login($id);
        return $this->users->findById($id);
    }

    public function login(array $input): array
    {
        $v = new Validator($input);
        $username = $v->text('username', 'Username', 30);
        $password = $v->text('password', 'Password', 200);

        $user = $this->users->findByUsername($username);
        // same message for "no such user" and "wrong password", so usernames can't be probed
        if ($user === null || !password_verify($password, $user['password_hash'])) {
            throw new HttpException('Wrong username or password.', 401);
        }
        Session::login((int) $user['id']);
        return $this->users->findById((int) $user['id']);
    }

    public function currentUser(): ?array
    {
        $id = Session::userId();
        return $id === null ? null : $this->users->findById($id);
    }
}
