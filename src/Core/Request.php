<?php
/** Read-only view of the current HTTP request */
class Request
{
    private ?array $body = null;

    public function method(): string
    {
        return $_SERVER['REQUEST_METHOD'];
    }

    /** Path after api/index.php, e.g. "/tracks/3" */
    public function path(): string
    {
        $path = $_SERVER['PATH_INFO'] ?? '/';
        return '/' . trim($path, '/');
    }

    public function query(string $name, string $default = ''): string
    {
        $value = $_GET[$name] ?? $default;
        return is_string($value) ? trim($value) : $default;
    }

    public function header(string $name): string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        return $_SERVER[$key] ?? '';
    }

    /** JSON body as an array; 400 if it isn't a JSON object */
    public function body(): array
    {
        if ($this->body === null) {
            $data = json_decode(file_get_contents('php://input') ?: '{}', true);
            if (!is_array($data)) {
                throw new HttpException('The request body must be a JSON object.');
            }
            $this->body = $data;
        }
        return $this->body;
    }
}
