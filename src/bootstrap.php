<?php
// Loaded by public/api/index.php. Sets safe error handling and an autoloader.

ini_set('display_errors', '0');   // never show PHP errors to users...
ini_set('log_errors', '1');       // ...log them on the server instead
error_reporting(E_ALL);

// Warnings and notices become exceptions, so App::run() handles them like any other error
set_error_handler(function (int $severity, string $message, string $file, int $line): bool {
    throw new ErrorException($message, 0, $severity, $file, $line);
});

// One class per file: class Foo lives in src/<folder>/Foo.php
spl_autoload_register(function (string $class): void {
    foreach (['Core', 'Repositories', 'Services', 'Controllers', ''] as $folder) {
        $file = __DIR__ . '/' . ($folder === '' ? '' : "$folder/") . $class . '.php';
        if (is_file($file)) {
            require $file;
            return;
        }
    }
});
