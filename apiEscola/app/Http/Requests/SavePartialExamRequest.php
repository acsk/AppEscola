<?php

namespace App\Http\Requests;

use App\Models\PartialExam;
use App\Traits\ScopedByTenant;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Cadastro/edição de prova com resultado parcial (painel). */
class SavePartialExamRequest extends FormRequest
{
    use ScopedByTenant;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $subjects = $this->input('subjects');
        if (is_array($subjects)) {
            $this->merge([
                'subjects' => array_map(function ($row) {
                    if (is_array($row) && is_string($row['max_score'] ?? null)) {
                        $row['max_score'] = str_replace(',', '.', trim($row['max_score']));
                    }

                    return $row;
                }, $subjects),
            ]);
        }

        $types = $this->input('types');
        if (is_array($types)) {
            $this->merge([
                'types' => array_values(array_map(function ($row) {
                    if (is_array($row)) {
                        $row['name'] = is_string($row['name'] ?? null) ? trim($row['name']) : ($row['name'] ?? null);
                        $row['description'] = is_string($row['description'] ?? null) ? (trim($row['description']) ?: null) : null;
                    }

                    return $row;
                }, $types)),
            ]);
        }

        if (is_string($this->input('slug'))) {
            $this->merge(['slug' => trim($this->input('slug')) ?: null]);
        }
    }

    public function rules(): array
    {
        $tenantId = $this->getTenantId($this);
        $exam = $this->route('partial_exam');
        $ignoreId = $exam instanceof PartialExam ? $exam->id : null;

        return [
            'title' => ['required', 'string', 'max:150'],
            'slug' => [
                'nullable', 'string', 'max:80', 'regex:/^[a-z0-9]+(-[a-z0-9]+)*$/',
                Rule::unique('partial_exams', 'slug')->where('tenant_id', $tenantId)->ignore($ignoreId),
            ],
            'exam_date' => ['nullable', 'date_format:Y-m-d'],
            'notice' => ['nullable', 'string', 'max:2000'],
            'status' => ['required', Rule::in(PartialExam::STATUSES)],
            'closes_at' => ['nullable', 'date'],
            'subjects' => ['required', 'array', 'min:1', 'max:20'],
            'subjects.*.subject_id' => ['required', 'integer', 'distinct'],
            'subjects.*.max_score' => ['required', 'numeric', 'decimal:0,2', 'min:0.01', 'max:1000'],
            // Tipos de prova (opcional): o responsável escolhe um, o da inscrição do aluno.
            'types' => ['nullable', 'array', 'max:10'],
            'types.*.id' => ['nullable', 'integer'],
            'types.*.name' => ['required', 'string', 'max:60', 'distinct:ignore_case'],
            'types.*.description' => ['nullable', 'string', 'max:160'],
        ];
    }

    public function messages(): array
    {
        return [
            'slug.regex' => 'Use só letras minúsculas, números e hífen (ex.: cpm-2026).',
            'slug.unique' => 'Já existe uma prova com este link.',
            'subjects.required' => 'Adicione ao menos uma disciplina.',
            'subjects.min' => 'Adicione ao menos uma disciplina.',
            'subjects.*.subject_id.required' => 'Escolha a disciplina.',
            'subjects.*.subject_id.distinct' => 'Esta disciplina já foi adicionada.',
            'subjects.*.max_score.required' => 'Informe a nota máxima.',
            'subjects.*.max_score.min' => 'A nota máxima deve ser maior que zero.',
            'subjects.*.max_score.max' => 'A nota máxima vai até 1000.',
            'subjects.*.max_score.decimal' => 'Use no máximo duas casas decimais.',
            'types.max' => 'Cadastre no máximo 10 tipos de prova.',
            'types.*.name.required' => 'Informe o nome do tipo.',
            'types.*.name.max' => 'O nome do tipo vai até 60 caracteres.',
            'types.*.name.distinct' => 'Este tipo já foi adicionado.',
            'types.*.description.max' => 'A descrição vai até 160 caracteres.',
        ];
    }

    public function attributes(): array
    {
        return [
            'title' => 'título',
            'exam_date' => 'data da prova',
            'closes_at' => 'prazo de envio',
        ];
    }
}
