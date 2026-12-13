<?php

namespace App\Http\Requests;

/** Nome de aluno/responsável nas páginas públicas de resultado parcial. */
final class PartialExamNameRule
{
    /** Só letras (com acento), espaço, apóstrofo, ponto e hífen; ao menos nome e sobrenome. */
    public static function rules(): array
    {
        return ['required', 'string', 'min:5', 'max:120', "regex:/^[\\pL'.\\-]+(\\s+[\\pL'.\\-]+)+\\s*$/u"];
    }

    public static function messages(): array
    {
        return [
            'student_name.regex' => 'Informe nome e sobrenome do aluno, só com letras.',
            'guardian_name.regex' => 'Informe nome e sobrenome do responsável, só com letras.',
        ];
    }
}
