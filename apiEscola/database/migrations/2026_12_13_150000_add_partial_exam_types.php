<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tipo de prova do resultado parcial (ex.: Público, Particular, Filho de militar).
 * A escola cadastra vários tipos por prova; o responsável escolhe um só, o da inscrição do aluno.
 * A posição na lista do painel é contada entre alunos do mesmo tipo.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('partial_exam_types', function (Blueprint $table) {
            $table->id();
            $table->foreignId('partial_exam_id')->constrained('partial_exams')->cascadeOnDelete();
            $table->string('name', 60);
            // Ajuda na escolha (ex.: "Estudou o ano todo em escola pública.").
            $table->string('description', 160)->nullable();
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();

            $table->unique(['partial_exam_id', 'name'], 'partial_exam_types_name_unique');
        });

        Schema::table('partial_exam_results', function (Blueprint $table) {
            // Nulo em provas sem tipos cadastrados. Tipo com envios não pode ser excluído.
            $table->foreignId('partial_exam_type_id')
                ->nullable()
                ->after('partial_exam_id')
                ->constrained('partial_exam_types')
                ->restrictOnDelete();
            $table->index(['partial_exam_id', 'partial_exam_type_id', 'total_score'], 'partial_exam_results_type_ranking_index');
        });
    }

    public function down(): void
    {
        Schema::table('partial_exam_results', function (Blueprint $table) {
            $table->dropForeign(['partial_exam_type_id']);
            $table->dropIndex('partial_exam_results_type_ranking_index');
            $table->dropColumn('partial_exam_type_id');
        });

        Schema::dropIfExists('partial_exam_types');
    }
};
