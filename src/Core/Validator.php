<?php
/**
 * Server-side validation of one request body. Each method returns the cleaned
 * value or throws HttpException(400) with a message the page can show.
 */
class Validator
{
    private array $data;

    public function __construct(array $data)
    {
        $this->data = $data;
    }

    public function text(string $field, string $label, int $max = 255, bool $required = true): string
    {
        $raw = $this->data[$field] ?? '';
        if (!is_string($raw) && !is_numeric($raw)) {
            throw new HttpException("$label must be text.");
        }
        $value = trim((string) $raw);
        if ($required && $value === '') {
            throw new HttpException("$label is required.");
        }
        if (mb_strlen($value) > $max) {
            throw new HttpException("$label must be at most $max characters.");
        }
        return $value;
    }

    public function username(string $field): string
    {
        $value = $this->text($field, 'Username', 30);
        if (!preg_match('/^[A-Za-z0-9_]{3,30}$/', $value)) {
            throw new HttpException('Username must be 3–30 letters, digits or underscores.');
        }
        return $value;
    }

    public function email(string $field): string
    {
        $value = $this->text($field, 'Email');
        if (filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
            throw new HttpException('Email must be a valid email address.');
        }
        return strtolower($value);
    }

    public function password(string $field, int $min = 8): string
    {
        $value = $this->data[$field] ?? '';
        if (!is_string($value) || strlen($value) < $min || strlen($value) > 200) {
            throw new HttpException("Password must be at least $min characters.");
        }
        return $value;
    }

    public function number(string $field, string $label, float $min, float $max, bool $required = true): ?float
    {
        $raw = $this->data[$field] ?? null;
        if ($raw === null || $raw === '') {
            if ($required) {
                throw new HttpException("$label is required.");
            }
            return null;
        }
        if (!is_numeric($raw) || (float) $raw < $min || (float) $raw > $max) {
            throw new HttpException("$label must be a number between $min and $max.");
        }
        return (float) $raw;
    }

    public function integer(string $field, string $label, int $min = 1, bool $required = true): ?int
    {
        $raw = $this->data[$field] ?? null;
        if ($raw === null || $raw === '') {
            if ($required) {
                throw new HttpException("$label is required.");
            }
            return null;
        }
        $value = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min]]);
        if ($value === false) {
            throw new HttpException("$label must be a whole number of at least $min.");
        }
        return $value;
    }

    /** SHA-256 of the audio file, 64 hex characters */
    public function sha256(string $field): string
    {
        $value = strtolower($this->text($field, 'File hash', 64));
        if (!preg_match('/^[0-9a-f]{64}$/', $value)) {
            throw new HttpException('File hash must be a SHA-256 hex string.');
        }
        return $value;
    }

    /** List of tag names, e.g. ["shoegaze", "dream pop"]; lower-cased, de-duplicated */
    public function tags(string $field, int $maxTags = 8): array
    {
        $raw = $this->data[$field] ?? [];
        if (!is_array($raw)) {
            throw new HttpException('Tags must be a list.');
        }
        $tags = array_values(array_unique(array_filter(array_map(
            fn($tag) => is_string($tag) ? strtolower(trim($tag)) : '',
            $raw
        ))));
        if (count($tags) > $maxTags) {
            throw new HttpException("A track can have at most $maxTags tags.");
        }
        foreach ($tags as $tag) {
            if (mb_strlen($tag) > 40) {
                throw new HttpException('Each tag must be at most 40 characters.');
            }
        }
        return $tags;
    }

    /** A list of positive ids, e.g. the tracks of a set */
    public function idList(string $field, string $label, int $min, int $max): array
    {
        $raw = $this->data[$field] ?? null;
        if (!is_array($raw)) {
            throw new HttpException("$label must be a list.");
        }
        $ids = [];
        foreach ($raw as $value) {
            $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            if ($id === false) {
                throw new HttpException("$label must contain only ids.");
            }
            $ids[$id] = $id;   // keyed by id = no duplicates
        }
        if (count($ids) < $min || count($ids) > $max) {
            throw new HttpException("Choose between $min and $max tracks.");
        }
        return array_values($ids);
    }
}
