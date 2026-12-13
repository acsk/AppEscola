<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Resultado parcial de provas externas (ex.: CPM 2026), enviado pelos responsáveis numa página
 * pública antes do resultado oficial. A escola cadastra a prova no painel, escolhe as disciplinas
 * e a nota máxima de cada uma. As notas são confidenciais: só a equipe da escola vê a lista.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('partial_exams', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('title', 150);
            // Trecho do link público: /{tenant_slug}/resultado-parcial/{slug}
            $table->string('slug', 80);
            $table->date('exam_date')->nullable();
            $table->text('notice')->nullable();
            // draft: não aparece; open: recebe notas; closed: encerrada.
            $table->string('status', 20)->default('draft');
            $table->dateTime('closes_at')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'slug'], 'partial_exams_tenant_slug_unique');
            $table->index(['tenant_id', 'status'], 'partial_exams_tenant_status_index');
        });

        Schema::create('partial_exam_subjects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('partial_exam_id')->constrained('partial_exams')->cascadeOnDelete();
            $table->foreignId('subject_id')->constrained('subjects')->restrictOnDelete();
            // Nome copiado da disciplina: o link público não muda se a disciplina for renomeada.
            $table->string('name', 150);
            $table->decimal('max_score', 6, 2);
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();

            $table->unique(['partial_exam_id', 'subject_id'], 'partial_exam_subjects_unique');
        });

        Schema::create('partial_exam_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('partial_exam_id')->constrained('partial_exams')->cascadeOnDelete();
            $table->string('student_name', 120);
            // Nome sem acento e em minúsculas: impede o mesmo aluno duas vezes na mesma prova.
            $table->string('student_name_key', 120);
            $table->decimal('total_score', 8, 2);
            $table->string('guardian_name', 120);
            $table->string('edit_code_hash', 64);
            $table->timestamp('consented_at');
            $table->string('ip_address', 45)->nullable();
            $table->timestamps();

            $table->unique(['partial_exam_id', 'student_name_key'], 'partial_exam_results_student_unique');
            $table->index(['partial_exam_id', 'total_score'], 'partial_exam_results_ranking_index');
        });

        Schema::create('partial_exam_result_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('partial_exam_result_id')->constrained('partial_exam_results')->cascadeOnDelete();
            $table->foreignId('partial_exam_subject_id')->constrained('partial_exam_subjects')->cascadeOnDelete();
            $table->decimal('score', 6, 2);
            $table->timestamps();

            $table->unique(['partial_exam_result_id', 'partial_exam_subject_id'], 'partial_exam_result_scores_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('partial_exam_result_scores');
        Schema::dropIfExists('partial_exam_results');
        Schema::dropIfExists('partial_exam_subjects');
        Schema::dropIfExists('partial_exams');
    }
};
