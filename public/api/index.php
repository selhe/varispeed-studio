<?php
// Single entry point of the JSON API, e.g. api/index.php/tracks/3
require __DIR__ . '/../../src/bootstrap.php';

(new App())->run();
