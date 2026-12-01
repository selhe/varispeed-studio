<?php
/** Rules for saved speed presets */
class PresetService
{
    public function __construct(private PresetRepository $presets)
    {
    }

    public function list(int $userId): array
    {
        return array_map(fn($p) => ['id' => (int) $p['id'], 'name' => $p['name'], 'rate' => (float) $p['rate']],
                         $this->presets->forUser($userId));
    }

    public function create(int $userId, array $input): array
    {
        $v = new Validator($input);
        $name = $v->text('name', 'Preset name', 40);
        $rate = $v->number('rate', 'Speed', 0.5, 2.0);
        if ($this->presets->nameTaken($userId, $name)) {
            throw new HttpException("You already have a preset called \"$name\".", 409);
        }
        $preset = $this->presets->find($userId, $this->presets->create($userId, $name, round($rate, 3)));
        $preset['rate'] = (float) $preset['rate'];
        return $preset;
    }

    public function delete(int $userId, int $id): void
    {
        if ($this->presets->find($userId, $id) === null) {
            throw new HttpException('Preset not found.', 404);
        }
        $this->presets->delete($userId, $id);   // past plays keep their rate (preset_id SET NULL)
    }
}
