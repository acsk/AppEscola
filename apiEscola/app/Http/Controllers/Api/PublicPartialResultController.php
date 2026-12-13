<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LookupPartialExamResultRequest;
use App\Http\Requests\SubmitPartialExamResultRequest;
use App\Services\PartialResults\PartialExamResultService;
use Illuminate\Http\JsonResponse;

/**
 * Resultado parcial enviado pelos responsáveis (ex.: CPM 2026). Rota pública, sem login.
 * Confidencial: não lista alunos, não mostra médias nem posição. O responsável só vê
 * o próprio envio, com o nome do aluno e o código de edição.
 *
 * GET  /api/public/{tenant_slug}/partial-results/{exam_slug}       dados da prova e disciplinas
 * POST /api/public/{tenant_slug}/partial-results/{exam_slug}       enviar ou corrigir a nota
 * POST /api/public/{tenant_slug}/partial-results/{exam_slug}/mine  consultar o próprio envio
 */
class PublicPartialResultController extends Controller
{
    public function __construct(private readonly PartialExamResultService $service) {}

    public function show(string $tenantSlug, string $examSlug): JsonResponse
    {
        $exam = $this->service->findPublicExam($tenantSlug, $examSlug);
        if (! $exam) {
            return $this->notFound('Prova não encontrada. Confira o link.');
        }

        return $this->success($this->service->publicExamPayload($exam), 'Prova carregada.');
    }

    public function store(SubmitPartialExamResultRequest $request, string $tenantSlug, string $examSlug): JsonResponse
    {
        $exam = $this->service->findPublicExam($tenantSlug, $examSlug);
        if (! $exam) {
            return $this->notFound('Prova não encontrada. Confira o link.');
        }

        if (! $exam->acceptsSubmissions()) {
            return $this->error('O envio de notas desta prova está encerrado.', null, 403);
        }

        $outcome = $this->service->submit($exam, $request->validated(), $request->ip());

        $body = [
            'result' => $this->service->ownResultPayload($outcome['result']),
            'edit_code' => $outcome['edit_code'],
        ];

        return $outcome['created']
            ? $this->created($body, 'Nota enviada. Guarde o código de edição para consultar ou corrigir depois.')
            : $this->success($body, 'Nota corrigida.');
    }

    public function mine(LookupPartialExamResultRequest $request, string $tenantSlug, string $examSlug): JsonResponse
    {
        $exam = $this->service->findPublicExam($tenantSlug, $examSlug);
        if (! $exam) {
            return $this->notFound('Prova não encontrada. Confira o link.');
        }

        $result = $this->service->findOwn($exam, $request->validated('student_name'), $request->validated('edit_code'));
        if (! $result) {
            // Mesma resposta para nome inexistente e código errado: não revela quem enviou.
            return $this->notFound('Não encontramos um envio com este nome e código.');
        }

        return $this->success(['result' => $this->service->ownResultPayload($result)], 'Envio encontrado.');
    }
}
