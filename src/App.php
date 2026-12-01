<?php
/**
 * Wires everything together (repositories -> services -> controllers), declares
 * the routes, and turns every outcome into a JSON response.
 */
class App
{
    public function run(): void
    {
        try {
            Session::start();
            [$status, $payload] = $this->router()->dispatch(new Request());
            Response::json($status, $payload);
        } catch (HttpException $e) {
            Response::json($e->getStatus(), ['error' => $e->getMessage()]);
        } catch (PDOException $e) {
            error_log('Database error: ' . $e->getMessage());   // details only in the server log
            // SQLSTATE class 23 = a constraint caught something the services missed
            $conflict = str_starts_with((string) $e->getCode(), '23');
            Response::json($conflict ? 409 : 500, ['error' => $conflict
                ? 'That change conflicts with existing data.'
                : 'A database error occurred. Please try again.']);
        } catch (Throwable $e) {
            error_log('Unexpected error: ' . $e);
            Response::json(500, ['error' => 'Something went wrong on the server.']);
        }
    }

    private function router(): Router
    {
        $db = Database::get();
        $users = new UserRepository($db);
        $tracks = new TrackRepository($db);
        $tags = new TagRepository($db);
        $presets = new PresetRepository($db);
        $plays = new PlayRepository($db);

        $auth = new AuthController(new AuthService($users));
        $library = new TrackController(new TrackService($db, $tracks, $tags, $plays, $presets));
        $presetController = new PresetController(new PresetService($presets));
        $mix = new MixController(new MixService($tracks));
        $stats = new StatsController(new StatsService($plays, $tracks));

        $r = new Router();
        $r->add('GET', '/auth/me', [$auth, 'me'], true);
        $r->add('POST', '/auth/register', [$auth, 'register'], true);
        $r->add('POST', '/auth/login', [$auth, 'login'], true);
        $r->add('POST', '/auth/logout', [$auth, 'logout'], true);

        $r->add('GET', '/tracks', [$library, 'index']);
        $r->add('GET', '/tracks/lookup', [$library, 'lookup']);
        $r->add('POST', '/tracks', [$library, 'store']);
        $r->add('GET', '/tracks/{id}', [$library, 'show']);
        $r->add('PUT', '/tracks/{id}', [$library, 'update']);
        $r->add('DELETE', '/tracks/{id}', [$library, 'destroy']);
        $r->add('GET', '/tags', [$library, 'tags']);
        $r->add('POST', '/plays', [$library, 'play']);

        $r->add('GET', '/presets', [$presetController, 'index']);
        $r->add('POST', '/presets', [$presetController, 'store']);
        $r->add('DELETE', '/presets/{id}', [$presetController, 'destroy']);

        $r->add('GET', '/mix/matches/{id}', [$mix, 'matches']);
        $r->add('POST', '/mix/order', [$mix, 'order']);
        $r->add('GET', '/stats', [$stats, 'show']);
        return $r;
    }
}
