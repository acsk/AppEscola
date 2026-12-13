<?php

namespace App\Services\PartialResults;

use App\Models\PartialExam;
use App\Models\PartialExamResult;
use App\Models\Tenant;
use App\Support\GridSearch;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Lado público do resultado parcial: o responsável envia a nota do filho e, com o código de
 * edição, consulta ou corrige só esse envio. Nada da página pública mostra dados de outros alunos.
 * Guardamos apenas o hash do código.
 */
class PartialExamResultService
{
    /** Letras e números sem os que se confundem (0/O, 1/I/L). */
    private const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    private const CODE_LENGTH = 6;

    /** Prova visível ao público (aberta ou encerrada) da escola do link. */
    public function findPublicExam(string $tenantSlug, string $examSlug): ?PartialExam
    {
        $tenant = Tenant::where('slug', $tenantSlug)->first();
        if (! $tenant) {
            return null;
        }

        $exam = PartialExam::query()
            ->where('tenant_id', $tenant->id)
            ->where('slug', $examSlug)
            ->with(['subjects', 'types'])
            ->first();

        if (! $exam || ! $exam->isPublic()) {
            return null;
        }

        return $exam->setRelation('tenant', $tenant);
    }

    /** Só o que a página precisa para montar o formulário. */
    public function publicExamPayload(PartialExam $exam): array
    {
        return [
            'title' => $exam->title,
            'school_name' => $exam->tenant->trade_name ?: $exam->tenant->name,
            'exam_date' => $exam->exam_date?->toDateString(),
            'notice' => $exam->notice,
            'accepts_submissions' => $exam->acceptsSubmissions(),
            'closes_at' => $exam->closesAtLocal(),
            'subjects' => $exam->subjects->map(fn ($s) => [
                'id' => $s->id,
                'name' => $s->name,
                'max_score' => (float) $s->max_score,
            ])->values(),
            // Vazio: a prova não pede tipo. Com itens: o responsável escolhe um.
            'types' => $exam->types->map(fn ($t) => [
                'id' => $t->id,
                'name' => $t->name,
                'description' => $t->description,
            ])->values(),
        ];
    }

    /** O envio do próprio responsável: nome e notas, sem posição nem dados de outros. */
    public function ownResultPayload(PartialExamResult $result): array
    {
        $result->loadMissing(['scores', 'type']);

        return [
            'student_name' => $result->student_name,
            'type' => $result->type ? ['id' => $result->type->id, 'name' => $result->type->name] : null,
            'total_score' => (float) $result->total_score,
            'scores' => $result->scores->mapWithKeys(fn ($s) => [(string) $s->partial_exam_subject_id => (float) $s->score]),
            'updated_at' => $result->updated_at?->toISOString(),
        ];
    }

    /**
     * Publica a nota ou, com o código de edição certo, corrige a nota já enviada.
     *
     * @param  array{student_name: string, guardian_name: string, scores: array<string|int, float|int|string>, edit_code?: string|null}  $data
     * @return array{result: PartialExamResult, created: bool, edit_code: string|null}
     */
    public function submit(PartialExam $exam, array $data, ?string $ip): array
    {
        $typeId = $this->validType($exam, $data['type_id'] ?? null);
        $scores = $this->validScores($exam, $data['scores']);
        $studentName = $this->cleanName($data['student_name']);
        $nameKey = GridSearch::fold($studentName);
        $editCode = strtoupper(trim((string) ($data['edit_code'] ?? '')));

        $fields = [
            'student_name' => $studentName,
            'guardian_name' => $this->cleanName($data['guardian_name']),
            'partial_exam_type_id' => $typeId,
            'total_score' => round(array_sum($scores), 2),
            'consented_at' => now(),
            'ip_address' => $ip,
        ];

        $existing = PartialExamResult::query()
            ->where('partial_exam_id', $exam->id)
            ->where('student_name_key', $nameKey)
            ->first();

        if ($existing) {
            if (! $this->codeMatches($existing, $editCode)) {
                throw $this->alreadySent();
            }

            DB::transaction(function () use ($existing, $fields, $scores) {
                $existing->update($fields);
                $this->syncScores($existing, $scores);
            });

            return ['result' => $existing->fresh('scores'), 'created' => false, 'edit_code' => null];
        }

        $newCode = $this->newCode();

        try {
            $result = DB::transaction(function () use ($exam, $fields, $nameKey, $newCode, $scores) {
                $result = PartialExamResult::create($fields + [
                    'tenant_id' => $exam->tenant_id,
                    'partial_exam_id' => $exam->id,
                    'student_name_key' => $nameKey,
                    'edit_code_hash' => $this->hashCode($newCode),
                ]);
                $this->syncScores($result, $scores);

                return $result;
            });
        } catch (UniqueConstraintViolationException) {
            // Dois envios simultâneos do mesmo nome: o segundo cai aqui.
            throw $this->alreadySent();
        }

        return ['result' => $result->load('scores'), 'created' => true, 'edit_code' => $newCode];
    }

    /** Envio do próprio responsável, só com nome e código certos. */
    public function findOwn(PartialExam $exam, string $studentName, string $editCode): ?PartialExamResult
    {
        $result = PartialExamResult::query()
            ->where('partial_exam_id', $exam->id)
            ->where('student_name_key', GridSearch::fold($this->cleanName($studentName)))
            ->first();

        return $result && $this->codeMatches($result, strtoupper(trim($editCode))) ? $result : null;
    }

    /**
     * Uma nota para cada disciplina da prova, entre 0 e a nota máxima dela.
     *
     * @param  array<string|int, mixed>  $input
     * @return array<int, float> partial_exam_subject_id => nota
     */
    private function validScores(PartialExam $exam, array $input): array
    {
        $errors = [];
        $scores = [];

        foreach ($exam->subjects as $subject) {
            $raw = $input[$subject->id] ?? $input[(string) $subject->id] ?? null;
            $key = "scores.{$subject->id}";
            $max = (float) $subject->max_score;

            if ($raw === null || $raw === '') {
                $errors[$key] = "Informe a nota de {$subject->name}.";
                continue;
            }
            if (! is_numeric($raw) || ! preg_match('/^\d+(\.\d{1,2})?$/', (string) $raw)) {
                $errors[$key] = "Nota de {$subject->name} inválida: use números com até duas casas decimais.";
                continue;
            }
            if ((float) $raw > $max) {
                $errors[$key] = "A nota de {$subject->name} vai até ".$this->formatScore($max).'.';
                continue;
            }

            $scores[$subject->id] = round((float) $raw, 2);
        }

        $unknown = array_diff(array_map('intval', array_keys($input)), $exam->subjects->pluck('id')->all());
        if ($unknown !== []) {
            $errors['scores'] = 'Há notas para disciplinas que não fazem parte desta prova.';
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        return $scores;
    }

    /** Tipo de prova da inscrição: obrigatório e da própria prova quando ela tem tipos; senão, nulo. */
    private function validType(PartialExam $exam, mixed $typeId): ?int
    {
        if ($exam->types->isEmpty()) {
            return null;
        }

        $id = (int) $typeId;
        if ($id === 0) {
            throw ValidationException::withMessages(['type_id' => 'Escolha o tipo de prova da inscrição do aluno.']);
        }
        if (! $exam->types->contains('id', $id)) {
            throw ValidationException::withMessages(['type_id' => 'Tipo de prova inválido para esta prova.']);
        }

        return $id;
    }

    /** @param  array<int, float>  $scores */
    private function syncScores(PartialExamResult $result, array $scores): void
    {
        foreach ($scores as $subjectId => $score) {
            $result->scores()->updateOrCreate(
                ['partial_exam_subject_id' => $subjectId],
                ['score' => $score],
            );
        }
    }

    private function alreadySent(): ValidationException
    {
        return ValidationException::withMessages([
            'student_name' => 'Já existe um envio para este aluno. Para corrigir, informe o código de edição recebido no primeiro envio.',
        ]);
    }

    private function codeMatches(PartialExamResult $result, string $code): bool
    {
        return $code !== '' && hash_equals($result->edit_code_hash, $this->hashCode($code));
    }

    /** Remove espaços repetidos e padroniza "JOÃO da silva" como "João Da Silva". */
    private function cleanName(string $name): string
    {
        $name = preg_replace('/\s+/u', ' ', trim($name)) ?? '';

        return mb_convert_case(mb_strtolower($name, 'UTF-8'), MB_CASE_TITLE, 'UTF-8');
    }

    private function formatScore(float $value): string
    {
        return rtrim(rtrim(number_format($value, 2, ',', ''), '0'), ',');
    }

    private function newCode(): string
    {
        $max = strlen(self::CODE_ALPHABET) - 1;
        $code = '';
        for ($i = 0; $i < self::CODE_LENGTH; $i++) {
            $code .= self::CODE_ALPHABET[random_int(0, $max)];
        }

        return $code;
    }

    private function hashCode(string $code): string
    {
        return hash_hmac('sha256', strtoupper($code), (string) config('app.key'));
    }
}
