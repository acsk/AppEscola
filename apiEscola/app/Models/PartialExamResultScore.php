<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Nota de uma disciplina dentro de um envio de resultado parcial. */
class PartialExamResultScore extends Model
{
    protected $fillable = [
        'partial_exam_result_id',
        'partial_exam_subject_id',
        'score',
    ];

    protected $casts = [
        'score' => 'decimal:2',
    ];

    public function result(): BelongsTo
    {
        return $this->belongsTo(PartialExamResult::class, 'partial_exam_result_id');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(PartialExamSubject::class, 'partial_exam_subject_id');
    }
}
