<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\SavePartialExamRequest;
use App\Models\PartialExam;
use App\Models\PartialExamResult;
use App\Services\PartialResults\PartialExamService;
use App\Traits\ScopedByTenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Resultados parciais no painel: cadastro da prova (disciplinas e nota máxima de cada uma)
 * e lista confidencial das notas enviadas pelos responsáveis.
 */
class PartialExamController extends Controller
{
    use ScopedByTenant;

    private const STAFF_ROLES = ['admin', 'coordenador', 'secretaria', 'super_admin'];

    private const MAX_PER_PAGE = 100;

    public function __construct(private readonly PartialExamService $service) {}

    public function index(Request $request): JsonResponse
    {
        $tenantId = $this->authorizeStaff($request);
        $page = $this->service->list(
            $tenantId,
            $request->query('search'),
            $request->query('status'),
            $this->perPage($request),
        );

        return $this->success([
            'data' => collect($page->items())->map(fn (PartialExam $exam) => $this->service->examPayload($exam))->values(),
            'meta' => $this->meta($page),
        ], 'Resultados parciais carregados.');
    }

    public function store(SavePartialExamRequest $request): JsonResponse
    {
        $tenantId = $this->authorizeStaff($request);
        $exam = $this->service->save($tenantId, $request->validated());

        return $this->created($this->service->examPayload($exam), 'Prova cadastrada.');
    }

    public function show(Request $request, PartialExam $partialExam): JsonResponse
    {
        $this->authorizeExam($request, $partialExam);
        $partialExam->load(['subjects', 'types'])->loadCount('results');

        return $this->success($this->service->examPayload($partialExam), 'Prova carregada.');
    }

    public function update(SavePartialExamRequest $request, PartialExam $partialExam): JsonResponse
    {
        $tenantId = $this->authorizeExam($request, $partialExam);
        $exam = $this->service->save($tenantId, $request->validated(), $partialExam);

        return $this->success($this->service->examPayload($exam), 'Prova atualizada.');
    }

    public function destroy(Request $request, PartialExam $partialExam): JsonResponse
    {
        $this->authorizeExam($request, $partialExam);
        $partialExam->delete();

        return $this->deleted('Prova e notas enviadas excluídas.');
    }

    public function results(Request $request, PartialExam $partialExam): JsonResponse
    {
        $this->authorizeExam($request, $partialExam);
        $typeId = (int) $request->query('type_id') ?: null;
        $page = $this->service->results($partialExam, $request->query('search'), $typeId, $this->perPage($request));

        return $this->success([
            'data' => collect($page->items())->map(fn (PartialExamResult $r) => $this->service->resultPayload($r))->values(),
            'meta' => $this->meta($page),
        ], 'Notas carregadas.');
    }

    public function destroyResult(Request $request, PartialExam $partialExam, PartialExamResult $result): JsonResponse
    {
        $this->authorizeExam($request, $partialExam);
        if ($result->partial_exam_id !== $partialExam->id) {
            return $this->notFound('Envio não encontrado.');
        }

        $result->delete();

        return $this->deleted('Envio excluído.');
    }

    private function authorizeStaff(Request $request): int
    {
        if (! in_array($request->user()?->role, self::STAFF_ROLES, true)) {
            abort(403, 'Sem permissão para resultados parciais.');
        }

        return $this->requireTenantId($request);
    }

    /** Prova de outra escola responde 404, como se não existisse. */
    private function authorizeExam(Request $request, PartialExam $exam): int
    {
        $tenantId = $this->authorizeStaff($request);
        if ((int) $exam->tenant_id !== $tenantId) {
            abort(404, 'Prova não encontrada.');
        }

        return $tenantId;
    }

    private function perPage(Request $request): int
    {
        return min(max((int) $request->query('per_page', 20), 1), self::MAX_PER_PAGE);
    }

    private function meta($page): array
    {
        return [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
        ];
    }
}
