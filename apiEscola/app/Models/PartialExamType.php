<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Tipo de prova em que o aluno se inscreveu (ex.: Público, Particular, Filho de militar). */
class PartialExamType extends Model
{
    protected $fillable = [
        'partial_exam_id',
        'name',
        'description',
        'position',
    ];

    protected $casts = [
        'position' => 'integer',
    ];

    public function exam(): BelongsTo
    {
        return $this->belongsTo(PartialExam::class, 'partial_exam_id');
    }

    public function results(): HasMany
    {
        return $this->hasMany(PartialExamResult::class);
    }
}
