<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Envio público da nota parcial (sem login). A nota de cada disciplina é conferida contra a
 * nota máxima dela no service, que conhece as disciplinas da prova.
 */
class SubmitPartialExamResultRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $scores = $this->input('scores');
        if (is_array($scores)) {
            // Aceita "7,5" além de "7.5".
            $this->merge([
                'scores' => array_map(
                    fn ($v) => is_string($v) ? str_replace(',', '.', trim($v)) : $v,
                    $scores,
                ),
            ]);
        }
    }

    public function rules(): array
    {
        return [
            'student_name' => PartialExamNameRule::rules(),
            'guardian_name' => PartialExamNameRule::rules(),
            // Tipo de prova da inscrição; obrigatório quando a prova tem tipos (conferido no service).
            'type_id' => ['nullable', 'integer'],
            'scores' => ['required', 'array', 'max:30'],
            'scores.*' => ['nullable'],
            'consent' => ['accepted'],
            'edit_code' => ['nullable', 'string', 'size:6', 'alpha_num'],
            // Campo isca: escondido na tela, só robô preenche.
            'website' => ['nullable', 'max:0'],
        ];
    }

    public function messages(): array
    {
        return PartialExamNameRule::messages() + [
            'scores.required' => 'Informe as notas.',
            'consent.accepted' => 'É preciso confirmar que você é o responsável e autoriza o envio.',
            'edit_code.size' => 'O código de edição tem 6 caracteres.',
            'website.max' => 'Envio recusado.',
        ];
    }

    public function attributes(): array
    {
        return [
            'student_name' => 'nome do aluno',
            'guardian_name' => 'nome do responsável',
        ];
    }
}
