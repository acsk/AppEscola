<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Disciplina de uma prova parcial, com a nota máxima dela (ex.: Matemática, 20 pontos). */
class PartialExamSubject extends Model
{
    protected $fillable = [
        'partial_exam_id',
        'subject_id',
        'name',
        'max_score',
        'position',
    ];

    protected $casts = [
        'max_score' => 'decimal:2',
        'position' => 'integer',
    ];

    public function exam(): BelongsTo
    {
        return $this->belongsTo(PartialExam::class, 'partial_exam_id');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }
}
