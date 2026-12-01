<?php
// Error handling + class autoloader

ini_set('display_errors', '0');   // log errors, never show them
ini_set('log_errors', '1');      
error_reporting(E_ALL);

// Warnings become exceptions
set_error_handler(function (int $severity, string $message, string $file, int $line): bool {
    throw new ErrorException($message, 0, $severity, $file, $line);
});

// Class Foo is in src/<folder>/Foo.php
spl_autoload_register(function (string $class): void {
    foreach (['Core', 'Repositories', 'Services', 'Controllers', ''] as $folder) {
        $file = __DIR__ . '/' . ($folder === '' ? '' : "$folder/") . $class . '.php';
        if (is_file($file)) {
            require $file;
            return;
        }
    }
});
