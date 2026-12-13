<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Consulta pública do próprio envio: nome do aluno + código de edição. */
class LookupPartialExamResultRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'student_name' => PartialExamNameRule::rules(),
            'edit_code' => ['required', 'string', 'size:6', 'alpha_num'],
        ];
    }

    public function messages(): array
    {
        return PartialExamNameRule::messages() + [
            'edit_code.required' => 'Informe o código de edição.',
            'edit_code.size' => 'O código de edição tem 6 caracteres.',
        ];
    }
}
