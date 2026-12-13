<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Nota parcial enviada por um responsável (sem login). Só a equipe da escola vê a lista. */
class PartialExamResult extends Model
{
    protected $fillable = [
        'tenant_id',
        'partial_exam_id',
        'partial_exam_type_id',
        'student_name',
        'student_name_key',
        'total_score',
        'guardian_name',
        'edit_code_hash',
        'consented_at',
        'ip_address',
    ];

    protected $hidden = [
        'edit_code_hash',
        'ip_address',
        'student_name_key',
    ];

    protected $casts = [
        'total_score' => 'decimal:2',
        'consented_at' => 'datetime',
    ];

    public function exam(): BelongsTo
    {
        return $this->belongsTo(PartialExam::class, 'partial_exam_id');
    }

    public function type(): BelongsTo
    {
        return $this->belongsTo(PartialExamType::class, 'partial_exam_type_id');
    }

    public function scores(): HasMany
    {
        return $this->hasMany(PartialExamResultScore::class);
    }
}
