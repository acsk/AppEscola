<?php

/*
 * Resultados parciais (provas cadastradas no painel em "Resultados parciais").
 * public_app_url: endereço do app web do aluno, usado para montar o link que a escola
 * envia aos responsáveis. Sem ele (nem MOBILE_WEB_URL), o painel mostra só o caminho.
 */
return [
    // Sem variável própria, usa o mesmo endereço do app web do aluno (MOBILE_WEB_URL);
    // em ambiente local, o app web roda na porta 8082.
    'public_app_url' => rtrim((string) env(
        'PARTIAL_RESULTS_PUBLIC_APP_URL',
        env('MOBILE_WEB_URL', env('APP_ENV') === 'local' ? 'http://localhost:8082' : '')
    ), '/'),
    // O prazo de envio é a hora local da escola, como digitada no painel.
    'timezone' => env('PARTIAL_RESULTS_TIMEZONE', 'America/Sao_Paulo'),
];
