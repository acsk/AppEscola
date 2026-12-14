<?php

namespace Tests\Feature;

use App\Models\PartialExam;
use App\Models\PartialExamResult;
use App\Models\Subject;
use App\Models\Tenant;
use App\Models\User;
use Database\Seeders\DomainSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PublicPartialResultTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private User $admin;

    private Subject $portugues;

    private Subject $matematica;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DomainSeeder::class);
        $this->tenant = Tenant::factory()->create();
        $this->admin = User::factory()->admin()->create(['tenant_id' => $this->tenant->id, 'status' => 'active']);
        $this->portugues = Subject::factory()->create(['tenant_id' => $this->tenant->id, 'name' => 'Língua Portuguesa']);
        $this->matematica = Subject::factory()->create(['tenant_id' => $this->tenant->id, 'name' => 'Matemática']);
    }

    /** Cadastra a prova pelo painel: Português vale 10 e Matemática 20. */
    private function createExam(array $overrides = []): PartialExam
    {
        Sanctum::actingAs($this->admin);

        $id = $this->postJson('/api/partial-exams', array_merge([
            'title' => 'CPM 2026',
            'exam_date' => '2026-12-13',
            'status' => 'open',
            'subjects' => [
                ['subject_id' => $this->portugues->id, 'max_score' => 10],
                ['subject_id' => $this->matematica->id, 'max_score' => '20,00'],
            ],
        ], $overrides))->assertCreated()->json('body.id');

        $this->app['auth']->forgetGuards();

        return PartialExam::with('subjects')->findOrFail($id);
    }

    private function url(PartialExam $exam, string $suffix = ''): string
    {
        return "/api/public/{$this->tenant->slug}/partial-results/{$exam->slug}{$suffix}";
    }

    /** @return array<string, mixed> */
    private function payload(PartialExam $exam, array $scores = [8.5, 18], array $overrides = []): array
    {
        [$pt, $mt] = $exam->subjects;

        return array_merge([
            'student_name' => 'joão  da SILVA',
            'guardian_name' => 'Maria da Silva',
            'scores' => [$pt->id => (string) $scores[0], $mt->id => $scores[1]],
            'consent' => true,
        ], $overrides);
    }

    public function test_admin_creates_exam_with_subjects_and_max_scores(): void
    {
        $exam = $this->createExam();

        $this->assertSame('cpm-2026', $exam->slug);
        $this->assertSame(['LÍNGUA PORTUGUESA', 'MATEMÁTICA'], $exam->subjects->pluck('name')->all());
        $this->assertSame([10.0, 20.0], $exam->subjects->map(fn ($s) => (float) $s->max_score)->all());

        Sanctum::actingAs($this->admin);
        $this->getJson("/api/partial-exams/{$exam->id}")
            ->assertOk()
            ->assertJsonPath('body.max_total', 30)
            ->assertJsonPath('body.public_path', "/{$this->tenant->slug}/resultado-parcial/cpm-2026");
    }

    public function test_public_page_shows_only_exam_and_subjects_never_other_students(): void
    {
        $exam = $this->createExam();
        $this->postJson($this->url($exam), $this->payload($exam))->assertCreated();

        $response = $this->getJson($this->url($exam))->assertOk();

        $response->assertJsonPath('body.title', 'CPM 2026')
            ->assertJsonPath('body.accepts_submissions', true)
            ->assertJsonPath('body.subjects.1.name', 'MATEMÁTICA')
            ->assertJsonPath('body.subjects.1.max_score', 20);
        $content = $response->getContent();
        $this->assertStringNotContainsString('João', $content);
        $this->assertStringNotContainsString('average', $content);
        $this->assertStringNotContainsString('position', $content);
    }

    public function test_parent_sends_scores_and_sees_only_own_result(): void
    {
        $exam = $this->createExam();

        $response = $this->postJson($this->url($exam), $this->payload($exam))
            ->assertCreated()
            ->assertJsonPath('body.result.student_name', 'João Da Silva')
            ->assertJsonPath('body.result.total_score', 26.5);
        $code = $response->json('body.edit_code');
        $this->assertMatchesRegularExpression('/^[A-Z2-9]{6}$/', $code);
        $this->assertStringNotContainsString('position', $response->getContent());

        $this->postJson($this->url($exam, '/mine'), ['student_name' => 'JOAO DA SILVA', 'edit_code' => strtolower($code)])
            ->assertOk()
            ->assertJsonPath('body.result.total_score', 26.5);

        // Código errado e nome inexistente respondem igual.
        $wrong = $this->postJson($this->url($exam, '/mine'), ['student_name' => 'Joao Da Silva', 'edit_code' => 'ABCDEF'])->assertNotFound();
        $missing = $this->postJson($this->url($exam, '/mine'), ['student_name' => 'Outro Aluno', 'edit_code' => $code])->assertNotFound();
        $this->assertSame($wrong->json('message'), $missing->json('message'));
    }

    public function test_scores_respect_each_subject_max(): void
    {
        $exam = $this->createExam();
        [$pt, $mt] = $exam->subjects;

        // Matemática vale 20: 18 passa, 21 não. Português vale 10: 11 não.
        $this->postJson($this->url($exam), $this->payload($exam, [11, 21]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(["scores.{$pt->id}", "scores.{$mt->id}"]);

        $this->postJson($this->url($exam), $this->payload($exam, [8, 18], ['scores' => [$pt->id => 8]]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(["scores.{$mt->id}"]);

        $this->postJson($this->url($exam), $this->payload($exam, [8, 18], ['student_name' => 'Joao', 'consent' => false]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['student_name', 'consent']);

        $this->postJson($this->url($exam), $this->payload($exam, [8, 18], ['website' => 'http://spam']))
            ->assertStatus(422)
            ->assertJsonValidationErrors('website');

        $this->assertSame(0, PartialExamResult::count());
    }

    public function test_duplicate_name_requires_edit_code_to_correct(): void
    {
        $exam = $this->createExam();
        $code = $this->postJson($this->url($exam), $this->payload($exam))->json('body.edit_code');

        $this->postJson($this->url($exam), $this->payload($exam, [5, 5], ['student_name' => 'JOAO DA SILVA']))
            ->assertStatus(422)
            ->assertJsonValidationErrors('student_name');

        $this->postJson($this->url($exam), $this->payload($exam, [5, 5], ['edit_code' => $code]))
            ->assertOk()
            ->assertJsonPath('body.result.total_score', 10)
            ->assertJsonPath('body.edit_code', null);

        $this->assertSame(1, PartialExamResult::count());
    }

    public function test_admin_sees_ranking_and_can_remove_a_result(): void
    {
        $exam = $this->createExam();
        $this->postJson($this->url($exam), $this->payload($exam, [8.5, 18]))->assertCreated();
        $this->postJson($this->url($exam), $this->payload($exam, [10, 20], ['student_name' => 'Ana Lúcia Souza']))->assertCreated();
        $this->postJson($this->url($exam), $this->payload($exam, [6.5, 20], ['student_name' => 'Pedro Alves']))->assertCreated();

        Sanctum::actingAs($this->admin);
        $this->getJson("/api/partial-exams/{$exam->id}/results")
            ->assertOk()
            ->assertJsonPath('body.meta.total', 3)
            ->assertJsonPath('body.data.0.student_name', 'Ana Lúcia Souza')
            ->assertJsonPath('body.data.0.position', 1)
            ->assertJsonPath('body.data.1.position', 2)
            ->assertJsonPath('body.data.2.position', 2) // empate em 26,5
            ->assertJsonPath('body.data.0.guardian_name', 'Maria Da Silva');

        $this->getJson("/api/partial-exams/{$exam->id}/results?search=LUCIA")
            ->assertJsonCount(1, 'body.data')
            ->assertJsonPath('body.data.0.position', 1);

        $id = PartialExamResult::where('student_name', 'Pedro Alves')->value('id');
        $this->deleteJson("/api/partial-exams/{$exam->id}/results/{$id}")->assertOk();
        $this->assertSame(2, PartialExamResult::count());
    }

    public function test_subjects_are_locked_after_first_result(): void
    {
        $exam = $this->createExam();
        $this->postJson($this->url($exam), $this->payload($exam))->assertCreated();

        Sanctum::actingAs($this->admin);
        $this->putJson("/api/partial-exams/{$exam->id}", [
            'title' => 'CPM 2026 (parcial)',
            'status' => 'open',
            'subjects' => [['subject_id' => $this->matematica->id, 'max_score' => 30]],
        ])->assertStatus(422)->assertJsonValidationErrors('subjects');

        // Mudar só o título continua permitido.
        $this->putJson("/api/partial-exams/{$exam->id}", [
            'title' => 'CPM 2026 (parcial)',
            'slug' => 'cpm-2026',
            'status' => 'open',
            'subjects' => [
                ['subject_id' => $this->portugues->id, 'max_score' => 10],
                ['subject_id' => $this->matematica->id, 'max_score' => 20],
            ],
        ])->assertOk()->assertJsonPath('body.title', 'CPM 2026 (parcial)');
    }

    public function test_draft_is_hidden_and_closed_blocks_submissions(): void
    {
        $draft = $this->createExam(['status' => 'draft']);
        $this->getJson($this->url($draft))->assertNotFound();

        $closed = $this->createExam(['title' => 'IFAL 2026', 'status' => 'closed']);
        $this->getJson($this->url($closed))->assertOk()->assertJsonPath('body.accepts_submissions', false);
        $this->postJson($this->url($closed), $this->payload($closed))->assertForbidden();

        $expired = $this->createExam(['title' => 'EEAR 2026', 'closes_at' => '2020-01-01 00:00:00']);
        $this->postJson($this->url($expired), $this->payload($expired))->assertForbidden();
    }

    public function test_other_school_cannot_see_or_use_exam(): void
    {
        $exam = $this->createExam();
        $other = Tenant::factory()->create();
        $otherAdmin = User::factory()->admin()->create(['tenant_id' => $other->id, 'status' => 'active']);

        $this->getJson("/api/public/{$other->slug}/partial-results/{$exam->slug}")->assertNotFound();

        Sanctum::actingAs($otherAdmin);
        $this->getJson("/api/partial-exams/{$exam->id}/results")->assertNotFound();
        $this->getJson('/api/partial-exams')->assertOk()->assertJsonPath('body.meta.total', 0);

        // Disciplina de outra escola não entra na prova.
        $this->postJson('/api/partial-exams', [
            'title' => 'Prova B',
            'status' => 'open',
            'subjects' => [['subject_id' => $this->portugues->id, 'max_score' => 10]],
        ])->assertStatus(422)->assertJsonValidationErrors('subjects');
    }

    public function test_student_role_cannot_manage_exams(): void
    {
        $student = User::factory()->create(['tenant_id' => $this->tenant->id, 'role' => 'aluno', 'status' => 'active']);
        Sanctum::actingAs($student);

        $this->getJson('/api/partial-exams')->assertForbidden();
    }

    /** Prova com tipos: Público e Particular. */
    private function createTypedExam(): PartialExam
    {
        $exam = $this->createExam(['types' => [
            ['name' => 'Público', 'description' => 'Escola pública.'],
            ['name' => 'Particular'],
        ]]);

        return $exam->load('types');
    }

    public function test_exam_types_are_listed_and_one_is_required_on_submit(): void
    {
        $exam = $this->createTypedExam();
        [$publico, $particular] = $exam->types;

        $this->getJson($this->url($exam))
            ->assertOk()
            ->assertJsonCount(2, 'body.types')
            ->assertJsonPath('body.types.0.name', 'Público')
            ->assertJsonPath('body.types.0.description', 'Escola pública.');

        $this->postJson($this->url($exam), $this->payload($exam))
            ->assertStatus(422)->assertJsonValidationErrors('type_id');

        $other = $this->createExam(['title' => 'Outra prova', 'types' => [['name' => 'Militar']]])->load('types');
        $this->postJson($this->url($exam), $this->payload($exam, [8.5, 18], ['type_id' => $other->types[0]->id]))
            ->assertStatus(422)->assertJsonValidationErrors('type_id');

        $this->postJson($this->url($exam), $this->payload($exam, [8.5, 18], ['type_id' => $particular->id]))
            ->assertCreated()
            ->assertJsonPath('body.result.type.name', 'Particular');
        $this->assertSame($particular->id, PartialExamResult::value('partial_exam_type_id'));
        $this->assertNotNull($publico->id);
    }

    public function test_ranking_is_by_score_and_per_type_when_filtered_and_type_in_use_cannot_be_removed(): void
    {
        $exam = $this->createTypedExam();
        [$publico, $particular] = $exam->types;
        $this->postJson($this->url($exam), $this->payload($exam, [5, 10], ['type_id' => $publico->id]))->assertCreated();
        $this->postJson($this->url($exam), $this->payload($exam, [10, 20], ['student_name' => 'Ana Souza', 'type_id' => $particular->id]))->assertCreated();

        Sanctum::actingAs($this->admin);
        // Sem filtro: maior nota primeiro e posição geral.
        $this->getJson("/api/partial-exams/{$exam->id}/results")->assertOk()
            ->assertJsonPath('body.data.0.student_name', 'Ana Souza')
            ->assertJsonPath('body.data.0.position', 1)
            ->assertJsonPath('body.data.1.position', 2);

        // Filtrando o tipo: posição dentro do tipo.
        $this->getJson("/api/partial-exams/{$exam->id}/results?type_id={$publico->id}")
            ->assertJsonCount(1, 'body.data')
            ->assertJsonPath('body.data.0.position', 1)
            ->assertJsonPath('body.data.0.type_name', 'Público');

        $base = [
            'title' => 'CPM 2026', 'status' => 'open',
            'subjects' => [
                ['subject_id' => $this->portugues->id, 'max_score' => 10],
                ['subject_id' => $this->matematica->id, 'max_score' => 20],
            ],
        ];
        $this->putJson("/api/partial-exams/{$exam->id}", $base + ['types' => [['id' => $publico->id, 'name' => 'Pública']]])
            ->assertStatus(422)->assertJsonValidationErrors('types');

        // Renomear e acrescentar mantém os envios.
        $this->putJson("/api/partial-exams/{$exam->id}", $base + ['types' => [
            ['id' => $publico->id, 'name' => 'Escola pública'],
            ['id' => $particular->id, 'name' => 'Particular'],
            ['name' => 'Filho de militar'],
        ]])->assertOk()
            ->assertJsonCount(3, 'body.types')
            ->assertJsonPath('body.types.0.name', 'Escola pública')
            ->assertJsonPath('body.types.0.results_count', 1);

        // Sem a chave "types", os tipos continuam.
        $this->putJson("/api/partial-exams/{$exam->id}", $base)->assertOk()->assertJsonCount(3, 'body.types');
    }
}
