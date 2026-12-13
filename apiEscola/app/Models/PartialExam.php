<?php

namespace App\Models;

use App\Traits\TracksUserActivity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Prova com resultado parcial informado pelos responsáveis (ex.: CPM 2026). */
class PartialExam extends Model
{
    use TracksUserActivity;

    public const STATUSES = ['draft', 'open', 'closed'];

    protected $fillable = [
        'tenant_id',
        'title',
        'slug',
        'exam_date',
        'notice',
        'status',
        'closes_at',
    ];

    protected $casts = [
        'exam_date' => 'date',
        'closes_at' => 'datetime',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function subjects(): HasMany
    {
        return $this->hasMany(PartialExamSubject::class)->orderBy('position')->orderBy('id');
    }

    public function types(): HasMany
    {
        return $this->hasMany(PartialExamType::class)->orderBy('position')->orderBy('id');
    }

    public function results(): HasMany
    {
        return $this->hasMany(PartialExamResult::class);
    }

    /** Recebe notas: aberta e dentro do prazo (hora local da escola). */
    public function acceptsSubmissions(): bool
    {
        if ($this->status !== 'open') {
            return false;
        }
        if (! $this->closes_at) {
            return true;
        }

        $localNow = now()->setTimezone((string) config('partial_results.timezone', 'America/Sao_Paulo'));

        return $localNow->format('Y-m-d H:i:s') <= $this->closes_at->format('Y-m-d H:i:s');
    }

    /** Prazo como digitado no painel, sem fuso (ex.: 2027-02-13T23:59:00). */
    public function closesAtLocal(): ?string
    {
        return $this->closes_at?->format('Y-m-d\\TH:i:s');
    }

    /** Página pública visível: rascunho não aparece. */
    public function isPublic(): bool
    {
        return in_array($this->status, ['open', 'closed'], true);
    }
}
