<?php
/** An error meant for the user: a readable message plus the HTTP status to send. */
class HttpException extends Exception
{
    private int $status;

    public function __construct(string $message, int $status = 400)
    {
        parent::__construct($message);
        $this->status = $status;
    }

    public function getStatus(): int
    {
        return $this->status;
    }
}
