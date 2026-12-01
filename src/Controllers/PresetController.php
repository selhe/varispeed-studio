<?php
/** HTTP layer for speed presets */
class PresetController
{
    public function __construct(private PresetService $presets)
    {
    }

    public function index(Request $request): array
    {
        return [200, ['presets' => $this->presets->list(Session::requireUserId())]];
    }

    public function store(Request $request): array
    {
        $preset = $this->presets->create(Session::requireUserId(), $request->body());
        return [201, ['preset' => $preset, 'message' => "Preset \"{$preset['name']}\" saved."]];
    }

    public function destroy(Request $request, int $id): array
    {
        $this->presets->delete(Session::requireUserId(), $id);
        return [200, ['message' => 'Preset deleted.']];
    }
}
