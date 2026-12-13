<?php

namespace App\Services\PartialResults;

use App\Models\PartialExam;
use App\Models\PartialExamResult;
use App\Models\Subject;
use App\Support\GridSearch;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Cadastro de provas com resultado parcial (painel) e lista das notas recebidas.
 * A lista é confidencial: só sai pelas rotas autenticadas da equipe da escola.
 */
class PartialExamService
{
    public function list(int $tenantId, ?string $search, ?string $status, int $perPage): LengthAwarePaginator
    {
        $query = PartialExam::query()
            ->where('tenant_id', $tenantId)
            ->with(['subjects', 'types'])
            ->withCount('results');

        if ($status) {
            $query->where('status', $status);
        }

        GridSearch::apply($query, $search, ['title', 'slug']);

        return $query->orderByDesc('exam_date')->orderByDesc('id')->paginate($perPage);
    }

    /**
     * Cria ou atualiza a prova e as disciplinas dela.
     *
     * @param  array{title: string, slug?: string|null, exam_date?: string|null, notice?: string|null, status: string, closes_at?: string|null, subjects: list<array{subject_id: int, max_score: float|int|string}>}  $data
     */
    public function save(int $tenantId, array $data, ?PartialExam $exam = null): PartialExam
    {
        $subjects = collect($data['subjects'])
            ->map(fn (array $row) => [
                'subject_id' => (int) $row['subject_id'],
                'max_score' => round((float) $row['max_score'], 2),
            ])
            ->values();

        $names = Subject::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $subjects->pluck('subject_id'))
            ->pluck('name', 'id');

        if ($names->count() !== $subjects->count()) {
            throw ValidationException::withMessages(['subjects' => 'Escolha disciplinas cadastradas nesta escola.']);
        }

        if ($exam && $exam->results()->exists() && $this->subjectsChanged($exam, $subjects->all())) {
            throw ValidationException::withMessages([
                'subjects' => 'Já há notas enviadas para esta prova: as disciplinas e as notas máximas não podem mais mudar.',
            ]);
        }

        $types = collect($data['types'] ?? [])
            ->map(fn (array $row) => [
                'id' => isset($row['id']) ? (int) $row['id'] : null,
                'name' => trim((string) $row['name']),
                'description' => $row['description'] ?? null,
            ])
            ->values();
        // Sem a chave "types" (cliente antigo), os tipos da prova ficam como estão.
        $syncTypes = array_key_exists('types', $data);
        if ($syncTypes) {
            $this->assertTypesCanChange($exam, $types->all());
        }

        return DB::transaction(function () use ($tenantId, $data, $exam, $subjects, $names, $types, $syncTypes) {
            $exam ??= new PartialExam(['tenant_id' => $tenantId]);
            $exam->fill([
                'title' => trim($data['title']),
                // Sem slug informado, a edição mantém o link já divulgado; a criação gera pelo título.
                'slug' => ($data['slug'] ?? null)
                    ?: ($exam->exists ? $exam->slug : $this->uniqueSlug($tenantId, $data['title'], null)),
                'exam_date' => $data['exam_date'] ?? null,
                'notice' => $data['notice'] ?? null,
                'status' => $data['status'],
                'closes_at' => $data['closes_at'] ?? null,
            ]);
            $exam->save();

            if ($this->subjectsChanged($exam, $subjects->all())) {
                $exam->subjects()->delete();
                foreach ($subjects as $position => $row) {
                    $exam->subjects()->create([
                        'subject_id' => $row['subject_id'],
                        'name' => $names[$row['subject_id']],
                        'max_score' => $row['max_score'],
                        'position' => $position,
                    ]);
                }
            } else {
                // Mesmas disciplinas: só atualiza a ordem.
                foreach ($subjects as $position => $row) {
                    $exam->subjects()->where('subject_id', $row['subject_id'])->update(['position' => $position]);
                }
            }

            if ($syncTypes) {
                $this->syncTypes($exam, $types->all());
            }

            return $exam->fresh(['subjects', 'types'])->loadCount('results');
        });
    }

    /**
     * Notas recebidas, com posição pela soma. A posição vale para a prova inteira
     * (não só para a página ou a busca), e somas iguais dividem a posição.
     */
    public function results(PartialExam $exam, ?string $search, ?int $typeId, int $perPage): LengthAwarePaginator
    {
        $table = (new PartialExamResult)->getTable();

        // Posição contada só entre alunos do mesmo tipo de prova (ou entre os sem tipo).
        $query = PartialExamResult::query()
            ->where('partial_exam_id', $exam->id)
            ->with(['scores', 'type'])
            ->select("{$table}.*")
            ->selectRaw(
                "(select count(*) from {$table} as better
                    where better.partial_exam_id = {$table}.partial_exam_id
                      and (better.partial_exam_type_id = {$table}.partial_exam_type_id
                           or (better.partial_exam_type_id is null and {$table}.partial_exam_type_id is null))
                      and better.total_score > {$table}.total_score) + 1 as position"
            );

        if ($typeId) {
            $query->where('partial_exam_type_id', $typeId);
        }

        GridSearch::apply($query, $search, ['student_name', 'guardian_name']);

        return $query->orderBy('partial_exam_type_id')->orderByDesc('total_score')->orderBy('student_name')->paginate($perPage);
    }

    /** @return array<string, mixed> */
    public function examPayload(PartialExam $exam): array
    {
        $path = '/'.$exam->tenant->slug.'/resultado-parcial/'.$exam->slug;
        $base = (string) config('partial_results.public_app_url');

        return [
            'id' => $exam->id,
            'title' => $exam->title,
            'slug' => $exam->slug,
            'exam_date' => $exam->exam_date?->toDateString(),
            'notice' => $exam->notice,
            'status' => $exam->status,
            'closes_at' => $exam->closesAtLocal(),
            'accepts_submissions' => $exam->acceptsSubmissions(),
            'results_count' => (int) ($exam->results_count ?? $exam->results()->count()),
            'max_total' => (float) $exam->subjects->sum('max_score'),
            'public_path' => $path,
            'public_url' => $base !== '' ? $base.$path : null,
            'subjects' => $exam->subjects->map(fn ($s) => [
                'id' => $s->id,
                'subject_id' => $s->subject_id,
                'name' => $s->name,
                'max_score' => (float) $s->max_score,
            ])->values(),
            'types' => $this->typesPayload($exam),
            'created_at' => $exam->created_at?->toISOString(),
            'updated_at' => $exam->updated_at?->toISOString(),
        ];
    }

    /** @return array<string, mixed> */
    public function resultPayload(PartialExamResult $result): array
    {
        return [
            'id' => $result->id,
            'position' => isset($result->position) ? (int) $result->position : null,
            'student_name' => $result->student_name,
            'guardian_name' => $result->guardian_name,
            'type_id' => $result->partial_exam_type_id,
            'type_name' => $result->type?->name,
            'total_score' => (float) $result->total_score,
            // Mapa disciplina da prova => nota.
            'scores' => $result->scores->mapWithKeys(fn ($s) => [(string) $s->partial_exam_subject_id => (float) $s->score]),
            'created_at' => $result->created_at?->toISOString(),
            'updated_at' => $result->updated_at?->toISOString(),
        ];
    }

    /** @return list<array{id: int, name: string, description: string|null, results_count: int}> */
    private function typesPayload(PartialExam $exam): array
    {
        $counts = PartialExamResult::query()
            ->where('partial_exam_id', $exam->id)
            ->whereNotNull('partial_exam_type_id')
            ->selectRaw('partial_exam_type_id, count(*) as total')
            ->groupBy('partial_exam_type_id')
            ->pluck('total', 'partial_exam_type_id');

        return $exam->types->map(fn ($t) => [
            'id' => $t->id,
            'name' => $t->name,
            'description' => $t->description,
            'results_count' => (int) ($counts[$t->id] ?? 0),
        ])->values()->all();
    }

    /**
     * Tipo com envios não pode sair da prova: a nota ficaria sem o tipo escolhido pelo responsável.
     *
     * @param  list<array{id: int|null, name: string, description: string|null}>  $types
     */
    private function assertTypesCanChange(?PartialExam $exam, array $types): void
    {
        if (! $exam?->exists) {
            return;
        }

        $current = $exam->types()->get()->keyBy('id');
        $unknown = collect($types)->pluck('id')->filter()->reject(fn ($id) => $current->has($id));
        if ($unknown->isNotEmpty()) {
            throw ValidationException::withMessages(['types' => 'Há tipos que não pertencem a esta prova. Recarregue a página.']);
        }

        $keep = collect($types)->pluck('id')->filter()->all();
        $removedInUse = $current->except($keep)
            ->filter(fn ($type) => $type->results()->exists())
            ->pluck('name');
        if ($removedInUse->isNotEmpty()) {
            throw ValidationException::withMessages([
                'types' => 'Há notas enviadas com o tipo '.$removedInUse->implode(', ').': ele não pode ser removido.',
            ]);
        }
    }

    /** @param  list<array{id: int|null, name: string, description: string|null}>  $types */
    private function syncTypes(PartialExam $exam, array $types): void
    {
        $keep = collect($types)->pluck('id')->filter()->all();
        $exam->types()->whereNotIn('id', $keep)->delete();

        foreach ($types as $position => $row) {
            $fields = ['name' => $row['name'], 'description' => $row['description'], 'position' => $position];
            if ($row['id']) {
                $exam->types()->whereKey($row['id'])->update($fields);
            } else {
                $exam->types()->create($fields);
            }
        }
    }

    /** @param  list<array{subject_id: int, max_score: float}>  $subjects */
    private function subjectsChanged(PartialExam $exam, array $subjects): bool
    {
        if (! $exam->exists) {
            return true;
        }

        $current = $exam->subjects()->get()
            ->mapWithKeys(fn ($s) => [$s->subject_id => round((float) $s->max_score, 2)])
            ->sortKeys()->all();
        $incoming = collect($subjects)
            ->mapWithKeys(fn ($s) => [$s['subject_id'] => $s['max_score']])
            ->sortKeys()->all();

        return $current != $incoming;
    }

    private function uniqueSlug(int $tenantId, string $title, ?int $ignoreId): string
    {
        $base = Str::limit(Str::slug($title), 70, '') ?: 'prova';
        $slug = $base;
        $i = 2;

        while (PartialExam::query()
            ->where('tenant_id', $tenantId)
            ->where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }

        return $slug;
    }
}
