# Roteiro de testes: Resultados parciais (painel + página pública)

A escola cadastra a prova no painel (ex.: CPM 2026), escolhe as disciplinas e a nota máxima de cada uma. Os responsáveis enviam a nota do filho por um link público. **O envio é confidencial:** a página pública não mostra lista, ranking nem médias. Cada responsável vê só o próprio envio, com o código de edição. As notas de todos aparecem só no painel.

| O quê | Endereço local |
|-------|----------------|
| Painel | `http://localhost:8081` → menu **Acadêmico › Resultados parciais** |
| Página pública (app web do aluno) | `http://localhost:8082/<slug-da-escola>/resultado-parcial/<link-da-prova>` |
| API | `http://localhost:4000/api` |

Escolas no banco local: `cursinho-exemplo` (id 1) e `escola-teste-b` (id 2).

---

## 1. Preparação

```bash
# API (pasta apiEscola)
docker compose up -d
docker compose exec app php artisan migrate
docker compose exec app php artisan optimize:clear

# Painel (pasta painelEscola), se não estiver rodando
npx expo start --web --port 8081

# App web do aluno (pasta mobileEscola)
npx expo start --web --port 8082 --clear
```

- Painel: entre com um usuário **admin** da escola `cursinho-exemplo`.
- Página pública: abra numa **janela anônima** ou rode `localStorage.clear()` na 8082. Com login de aluno salvo, o app abre a área do aluno.

---

## 2. Casos de teste

Marque cada caso: ✅ passou · ❌ falhou · ⚠️ observação.

### P. Painel: cadastro da prova

| # | Passos | Resultado esperado | ✓ |
|---|--------|--------------------|---|
| P1 | Abrir **Acadêmico › Resultados parciais** | Título "Resultados parciais", botão **Nova prova**, estado vazio com orientação | |
| P2 | **Nova prova**: título `CPM 2026`, data 13/12/2026, situação **Recebendo notas**. Disciplinas: Língua Portuguesa (máx. `10`) e, com **Adicionar disciplina**, Matemática (máx. `20`). **Cadastrar prova** | Toast "Prova cadastrada."; abre a edição; "Nota máxima total: 30"; aparece o painel **Link para os responsáveis** com `/cursinho-exemplo/resultado-parcial/cpm-2026` | |
| P3 | Adicionar uma 3ª disciplina e removê-la com a lixeira vermelha | A linha some; a lixeira fica desativada quando sobra uma só | |
| P4 | Tentar escolher a mesma disciplina em duas linhas | A disciplina já usada não aparece no seletor da outra linha | |
| P5 | Salvar sem título, ou com nota máxima `0` | Erros nos campos, vindos da API | |
| P6 | **Copiar link** | Toast "Link copiado."; o texto colado é o caminho da prova | |
| P7 | Criar outra prova em **Rascunho** e abrir o link dela na 8082 | Página pública: "Prova não encontrada. Confira o link com a escola." | |
| P8 | Usuário **professor** ou **aluno** no painel | O item **Resultados parciais** não aparece no menu | |

### E. Página pública: envio

Use o link da prova do P2.

| # | Passos | Resultado esperado | ✓ |
|---|--------|--------------------|---|
| E1 | Abrir o link | Nome da escola, "CPM 2026", "Prova de 13/12/2026", aviso e o texto de envio confidencial. **Nenhuma** lista, ranking ou média | |
| E2 | Ver os campos de nota | "LÍNGUA PORTUGUESA · até 10" e "MATEMÁTICA · até 20" | |
| E3 | Aluno `joão  da SILVA`, responsável `Maria da Silva`, Português `8,5`, Matemática `18`, marcar a autorização, **Enviar nota** | Tela "Nota enviada" com João Da Silva, 8,5 / 10, 18 / 20, Total 26,5 / 30 e um **código de 6 caracteres** | |
| E4 | DevTools → Network: ver as respostas do GET e do POST | Nenhuma traz outros alunos, posição, médias ou o nome do responsável | |
| E5 | **Enviar a nota de outro aluno**: `Ana Lúcia Souza`, 10 e 20 | Envio aceito; a tela não mostra o João | |

### V. Página pública: validações

| # | Passos | Resultado esperado | ✓ |
|---|--------|--------------------|---|
| V1 | Enviar tudo vazio | Erros no nome do aluno, nome do responsável, em cada nota e na autorização | |
| V2 | Aluno só `Joao` | "Informe nome e sobrenome do aluno, só com letras." | |
| V3 | Português `11` | "A nota de LÍNGUA PORTUGUESA vai até 10." | |
| V4 | Matemática `19,5` (vale até 20) | Aceita | |
| V5 | Digitar `8,555` ou letras numa nota | O campo aceita no máximo duas casas e só números | |
| V6 | Reenviar `JOAO DA SILVA` sem código | "Já existe um envio para este aluno. Para corrigir, informe o código de edição…" | |

### C. Página pública: consultar e corrigir

| # | Passos | Resultado esperado | ✓ |
|---|--------|--------------------|---|
| C1 | **Já enviei: consultar ou corrigir** | Nome e código do último envio deste navegador já preenchidos | |
| C2 | **Consultar** | "Seu envio" com as notas do João e o total | |
| C3 | Trocar o código por `ABCDEF` e consultar | "Não encontramos um envio com este nome e código." | |
| C4 | Trocar o nome por `Pedro Alves` (não enviado) com o código certo | **Mesma** mensagem do C3: a página não revela quem enviou | |
| C5 | Consultar certo → **Corrigir nota** → Matemática `5`, preencher o responsável, autorizar, **Salvar correção** | "Nota corrigida"; total 13,5 / 30; o nome do aluno fica travado | |
| C6 | Digitar o código em minúsculas | Vira maiúsculas e é aceito | |

### N. Painel: notas recebidas (confidencial)

| # | Passos | Resultado esperado | ✓ |
|---|--------|--------------------|---|
| N1 | Abrir a prova no painel | Painel **Notas recebidas**: Ana em 1º, João em 2º; uma coluna por disciplina com a nota máxima; total; nome do responsável abaixo do aluno | |
| N2 | Buscar `lucia` | Só a Ana, mantendo a posição 1º | |
| N3 | Tentar trocar a nota máxima ou remover uma disciplina | Campos travados e o aviso "Já há notas enviadas…"; salvar o título continua funcionando | |
| N4 | Lixeira vermelha num envio → confirmar | Toast "Envio excluído."; a contagem cai; o responsável pode enviar de novo | |
| N5 | Situação **Encerrada** → salvar → abrir o link público | A página abre direto em "Consultar meu envio" e não aceita envio | |
| N6 | **Receber notas até** com data passada e situação **Recebendo notas** | Mesmo efeito do N5 | |
| N7 | **Excluir prova** | Confirmação avisa quantas notas serão excluídas; volta para a lista | |

### S. Segurança

| # | Passos | Resultado esperado | ✓ |
|---|--------|--------------------|---|
| S1 | Abrir `http://localhost:8082/escola-teste-b/resultado-parcial/cpm-2026` | "Prova não encontrada": a prova é de outra escola | |
| S2 | Fazer 11 envios ou consultas em menos de 1 minuto | "Muitas tentativas seguidas. Aguarde um minuto e tente de novo." | |
| S3 | Rodar o `curl` do campo isca (seção 3) | HTTP 422, nada gravado | |

### R. Responsividade

| # | Largura | Resultado esperado | ✓ |
|---|---------|--------------------|---|
| R1 | 360px, página pública | Sem rolagem horizontal; notas uma abaixo da outra | |
| R2 | 768px e 1440px, página pública | Cartão centralizado com até 560px; notas lado a lado | |
| R3 | 360px, painel | Disciplinas empilhadas; tabela de notas rola na horizontal | |
| R4 | Painel no tema escuro | Telas legíveis, sem cores fixas destoando | |
| R5 | Celular real | Teclado numérico nos campos de nota | |

---

## 3. Comandos de apoio

```bash
SLUG=cursinho-exemplo
PROVA=cpm-2026
URL=http://localhost:4000/api/public/$SLUG/partial-results/$PROVA

# Dados da prova (pegue os ids das disciplinas em .body.subjects)
curl -s "$URL" | jq '.body'

# Campo isca (S3): deve dar 422. Troque 1 e 2 pelos ids das disciplinas.
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$URL" -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -d '{"student_name":"Robo Teste","guardian_name":"Robo Teste","scores":{"1":5,"2":5},"consent":true,"website":"http://spam"}'
```

Para apagar as notas de teste (só no banco local):

```bash
docker compose exec -T db mysql -uappescola -pappescola appescola \
  -e "DELETE r FROM partial_exam_results r JOIN partial_exams e ON e.id = r.partial_exam_id WHERE e.tenant_id IN (1,2);"
```

## 4. Testes automatizados

```bash
docker compose exec app php artisan test --filter=PublicPartialResultTest
```

Esperado: 10 testes passando (no MySQL do Docker; o SQLite do `phpunit.xml` falha em migrations antigas).

---

## 5. Registro

| Data | Testador | Navegador / aparelho | Falhas encontradas |
|------|----------|----------------------|--------------------|
| | | | |
