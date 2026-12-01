<?php
/** Maps "METHOD /path/{id}" to a controller; checks login and CSRF */
class Router
{
    private array $routes = [];

    public function add(string $method, string $pattern, callable $handler, bool $public = false): void
    {
        // "/tracks/{id}" becomes "#^/tracks/(\d+)$#"
        $regex = '#^' . preg_replace('#\{[a-z_]+\}#', '(\d+)', $pattern) . '$#';
        $this->routes[] = [$method, $regex, $handler, $public];
    }

    /** @return array status, payload */
    public function dispatch(Request $request): array
    {
        $pathMatched = false;
        foreach ($this->routes as [$method, $regex, $handler, $public]) {
            if (!preg_match($regex, $request->path(), $matches)) {
                continue;
            }
            $pathMatched = true;
            if ($method !== $request->method()) {
                continue;
            }
            if ($method !== 'GET') {
                Session::checkCsrf($request->header('X-CSRF-Token'));
            }
            if (!$public) {
                Session::requireUserId();
            }
            $ids = array_map('intval', array_slice($matches, 1));
            return $handler($request, ...$ids);
        }
        if ($pathMatched) {
            throw new HttpException("Method {$request->method()} is not allowed here.", 405);
        }
        throw new HttpException('Endpoint not found.', 404);
    }
}
