import { test, expect, request, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';

/**
 * Resultados parciais: painel (cadastro e notas) + página pública dos responsáveis.
 * Segue o roteiro em mobileEscola/docs/roteiro-teste-resultado-parcial.md.
 *
 * Requer: API em :4000, painel em :8081 e app do aluno (web) em :8082.
 * Rodar: npx playwright test tests/partialResults.spec.ts --project=chromium
 */

const PANEL = process.env.PANEL_URL ?? 'http://localhost:8081';
const PUBLIC = process.env.PUBLIC_URL ?? 'http://localhost:8082';
const API = process.env.API_URL ?? 'http://localhost:4000/api';
const SHOTS = process.env.PW_SHOTS ?? 'test-results/resultados-parciais';
const ADMIN = { login: 'admin@cursinhoexemplo.com', password: '123456' };
const TENANT = 'cursinho-exemplo';
const EXAM_TITLE = 'CPM 2026';
const EXAM_SLUG = 'cpm-2026';
const DRAFT_SLUG = 'pw-rascunho';
const PUBLIC_EXAM = `${PUBLIC}/${TENANT}/resultado-parcial/${EXAM_SLUG}`;

let api: APIRequestContext;
let adminCtx: BrowserContext;
let parentCtx: BrowserContext;
let admin: Page;
let parent: Page;
let examId = 0;
const codes: Record<string, string> = {};

const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

async function apiLogin(): Promise<APIRequestContext> {
  const anon = await request.newContext({ baseURL: `${API}/`, extraHTTPHeaders: { Accept: 'application/json' } });
  const res = await anon.post('login', { data: ADMIN });
  expect(res.ok(), 'login na API').toBeTruthy();
  const json = await res.json();
  const token = (json.body?.token ?? json.token) as string;
  await anon.dispose();
  return request.newContext({
    baseURL: `${API}/`,
    extraHTTPHeaders: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });
}

/** Apaga provas criadas por execuções anteriores deste spec. */
async function cleanup() {
  const res = await api.get('partial-exams?per_page=100');
  const exams: Array<{ id: number; slug: string }> = (await res.json()).body.data;
  for (const exam of exams.filter((e) => [EXAM_SLUG, DRAFT_SLUG].includes(e.slug))) {
    await api.delete(`partial-exams/${exam.id}`);
  }
}

async function loginPanel(browser: Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: PANEL });
  const page = await ctx.newPage();
  await page.goto(`${PANEL}/#/login`);
  await page.fill('#login-email-input', ADMIN.login);
  await page.fill('#login-password-input', ADMIN.password);
  const submit = page.getByRole('button', { name: 'Entrar' });
  await expect(submit).toBeEnabled({ timeout: 15_000 });
  await submit.click();
  await expect(page.getByText(/Bem-vindo de volta|Dashboard/).first()).toBeVisible({ timeout: 30_000 });
  admin = page;
  return ctx;
}

async function openExamInPanel() {
  await admin.goto(`${PANEL}/#/resultados-parciais/${examId}`);
  await admin.reload(); // mesmo hash não recarrega os dados
  await expect(admin.getByText('Notas recebidas')).toBeVisible({ timeout: 20_000 });
}

async function chooseSubject(name: string) {
  await admin.getByText('Selecione a disciplina...').first().click();
  await admin.getByPlaceholder('Buscar...').fill(name);
  await admin.getByText(name, { exact: true }).last().click();
  await expect(admin.getByText('Selecionar disciplina')).toBeHidden();
}

async function openPublic(url = PUBLIC_EXAM) {
  await parent.goto(url);
  await parent.waitForLoadState('networkidle');
}

/** Campos do formulário público. */
const form = {
  student: () => parent.getByPlaceholder('Ex.: Ana Beatriz Souza'),
  guardian: () => parent.getByPlaceholder('Nome e sobrenome'),
  score: (i: number) => parent.getByPlaceholder('0', { exact: true }).nth(i),
  consent: () => parent.getByRole('checkbox'),
  submit: () => parent.getByText(/^(Enviar nota|Salvar correção)$/),
};
const lookup = {
  name: () => parent.locator('input').nth(0),
  code: () => parent.getByPlaceholder('Ex.: K7M2QX'),
  submit: () => parent.getByText('Consultar', { exact: true }),
};

async function fillAndSend(data: { student?: string; guardian?: string; pt?: string; mat?: string; consent?: boolean }) {
  if (data.student !== undefined) await form.student().fill(data.student);
  if (data.guardian !== undefined) await form.guardian().fill(data.guardian);
  if (data.pt !== undefined) await form.score(0).fill(data.pt);
  if (data.mat !== undefined) await form.score(1).fill(data.mat);
  if (data.consent && (await form.consent().getAttribute('aria-checked')) !== 'true') await form.consent().click();
  return postWithRetry(() => form.submit().click());
}

/**
 * Clica e devolve a resposta do POST público. O envio e a consulta têm limite de
 * 10 por minuto: se vier 429, espera o Retry-After e tenta de novo (uma vez).
 */
async function postWithRetry(click: () => Promise<void>) {
  const wait = () => parent.waitForResponse((r) => r.url().includes('/partial-results/') && r.request().method() === 'POST');
  let pending = wait();
  await click();
  let res = await pending;
  if (res.status() === 429) {
    const seconds = Number(res.headers()['retry-after'] ?? 60);
    await parent.waitForTimeout((seconds + 1) * 1000);
    pending = wait();
    await click();
    res = await pending;
  }
  return res;
}

/** A página não pode rolar na horizontal. */
async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'sem rolagem horizontal').toBeLessThanOrEqual(1);
}

// Espera de até 1 min quando o limite de envios por minuto é atingido.
test.describe.configure({ mode: 'serial', timeout: 150_000 });

test.describe('Resultados parciais', () => {
  test.beforeAll(async ({ browser }) => {
    api = await apiLogin();
    await cleanup();
    adminCtx = await loginPanel(browser);
    parentCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    parent = await parentCtx.newPage();
  });

  test.afterAll(async () => {
    await adminCtx?.close();
    await parentCtx?.close();
    await api?.dispose();
  });

  // ---------- P. Painel: cadastro ----------

  test('P1 lista de provas abre pelo menu', async () => {
    await admin.goto(`${PANEL}/#/resultados-parciais`);
    await expect(admin.getByRole('heading', { name: 'Resultados parciais' }).or(admin.getByText('Resultados parciais').nth(1))).toBeVisible();
    await expect(admin.getByText('Nova prova').first()).toBeVisible();
    await shot(admin, 'P1-lista');
  });

  test('P5 salvar sem título mostra erro da API', async () => {
    await admin.getByText('Nova prova').first().click();
    await expect(admin.getByText('Dados da prova')).toBeVisible();
    const response = admin.waitForResponse((r) => r.url().includes('/partial-exams') && r.request().method() === 'POST');
    await admin.getByText('Cadastrar prova').click();
    const res = await response;
    expect(res.status(), await res.text()).toBe(422);
    const errors = (await res.json()).errors ?? {};
    expect(Object.keys(errors)).toEqual(expect.arrayContaining(['title']));
    await shot(admin, 'P5-erros');
  });

  test('P2–P4 cadastra prova com disciplinas e notas máximas', async () => {
    await admin.getByPlaceholder('Ex.: CPM 2026').fill(EXAM_TITLE);
    await admin.getByPlaceholder('DD/MM/AAAA', { exact: true }).pressSequentially('13122026');
    await admin.locator('select').first().selectOption({ label: 'Recebendo notas' });

    await chooseSubject('Português');
    await admin.getByPlaceholder('Ex.: 20').nth(0).fill('0');

    await admin.getByText('Adicionar disciplina').click();
    await chooseSubject('Matemática');
    await admin.getByPlaceholder('Ex.: 20').nth(1).fill('20');

    // P4: disciplina já usada não aparece numa nova linha
    await admin.getByText('Adicionar disciplina').click();
    await admin.getByText('Selecione a disciplina...').first().click();
    await expect(admin.getByText('Física', { exact: true })).toBeVisible();
    await expect(admin.getByText('Português', { exact: true })).toHaveCount(1); // só a linha já preenchida
    await expect(admin.getByText('Matemática', { exact: true })).toHaveCount(1);
    await shot(admin, 'P4-disciplina-usada-oculta');
    await admin.getByText('Fechar', { exact: true }).click();

    // P3: remove a 3ª linha
    await admin.getByLabel('Remover disciplina').last().click();
    await expect(admin.getByPlaceholder('Ex.: 20')).toHaveCount(2);

    // P5 (nota máxima 0)
    const bad = admin.waitForResponse((r) => r.url().includes('/partial-exams') && r.request().method() === 'POST');
    await admin.getByText('Cadastrar prova').click();
    const badRes = await bad;
    expect(badRes.status()).toBe(422);
    expect(Object.keys((await badRes.json()).errors)).toEqual(expect.arrayContaining(['subjects.0.max_score']));

    await admin.getByPlaceholder('Ex.: 20').nth(0).fill('10');
    await expect(admin.getByText('Nota máxima total: 30')).toBeVisible();

    const ok = admin.waitForResponse((r) => r.url().includes('/partial-exams') && r.request().method() === 'POST');
    await admin.getByText('Cadastrar prova').click();
    const okRes = await ok;
    expect(okRes.status()).toBe(201);
    examId = (await okRes.json()).body.id ?? (await okRes.json()).body.exam?.id;
    expect(examId).toBeTruthy();

    await expect(admin.getByText('Prova cadastrada.')).toBeVisible();
    await expect(admin.getByText('Link para os responsáveis')).toBeVisible();
    await expect(admin.getByText(`/${TENANT}/resultado-parcial/${EXAM_SLUG}`)).toBeVisible();
    await shot(admin, 'P2-prova-cadastrada');
  });

  test('P6 copiar link', async () => {
    await admin.getByText('Copiar link').click();
    await expect(admin.getByText('Link copiado.')).toBeVisible();
    const copied = await admin.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain(`/${TENANT}/resultado-parcial/${EXAM_SLUG}`);
  });

  test('P7 prova em rascunho não abre na página pública', async () => {
    const res = await api.post('partial-exams', {
      data: { title: 'PW Rascunho', slug: DRAFT_SLUG, status: 'draft', subjects: [{ subject_id: 1, max_score: 10 }] },
    });
    expect(res.status(), await res.text()).toBe(201);
    await openPublic(`${PUBLIC}/${TENANT}/resultado-parcial/${DRAFT_SLUG}`);
    await expect(parent.getByText('Prova não encontrada. Confira o link com a escola.')).toBeVisible();
  });

  // ---------- E / V. Página pública: envio e validações ----------

  test('E1–E2 página pública confidencial, sem lista nem médias', async () => {
    const get = parent.waitForResponse((r) => r.url().includes(`/partial-results/${EXAM_SLUG}`) && r.request().method() === 'GET');
    await openPublic();
    const body = JSON.stringify(await (await get).json());
    for (const key of ['average', 'media', 'position', 'results', 'ranking', 'guardian_name']) {
      expect(body, `GET não traz ${key}`).not.toContain(`"${key}"`);
    }
    await expect(parent.getByText(EXAM_TITLE, { exact: true })).toBeVisible();
    await expect(parent.getByText(/13\/12\/2026/)).toBeVisible();
    await expect(parent.getByText(/Envio confidencial/)).toBeVisible();
    await expect(parent.getByText(/PORTUGUÊS · até 10/i)).toBeVisible();
    await expect(parent.getByText(/MATEMÁTICA · até 20/i)).toBeVisible();
    await expect(parent.getByText(/média|ranking|posição/i)).toHaveCount(0);
    await shot(parent, 'E1-pagina-publica');
  });

  test('V1 envio vazio mostra erro em cada campo', async () => {
    const res = await fillAndSend({});
    expect(res.status(), await res.text()).toBe(422);
    const keys = Object.keys((await res.json()).errors);
    expect(keys).toEqual(expect.arrayContaining(['student_name', 'guardian_name', 'consent']));
    expect(keys.filter((k) => k.startsWith('scores')).length).toBeGreaterThan(0);
    await shot(parent, 'V1-erros');
  });

  test('V2 nome só com primeiro nome', async () => {
    await fillAndSend({ student: 'Joaozinho' });
    await expect(parent.getByText('Informe nome e sobrenome do aluno, só com letras.')).toBeVisible();
  });

  test('V3 nota acima do máximo da disciplina', async () => {
    await fillAndSend({ student: 'Joao da Silva', guardian: 'Maria da Silva', pt: '11', mat: '18', consent: true });
    await expect(parent.getByText(/vai até 10/)).toBeVisible();
  });

  test('V5 campo de nota aceita só número com até 2 casas', async () => {
    await form.score(0).fill('');
    await form.score(0).pressSequentially('8,555');
    await expect(form.score(0)).toHaveValue('8,55');
    await form.score(0).fill('');
    await form.score(0).pressSequentially('abc');
    await expect(form.score(0)).toHaveValue('');
  });

  test('E3–E4 responsável envia e recebe código', async () => {
    const res = await fillAndSend({ student: 'joão  da SILVA', guardian: 'Maria da Silva', pt: '8,5', mat: '18', consent: true });
    expect(res.status(), await res.text()).toBe(201);
    const json = await res.json();
    const raw = JSON.stringify(json);
    for (const key of ['position', 'average', 'guardian_name', 'results']) expect(raw).not.toContain(`"${key}"`);
    codes.joao = json.body.edit_code;
    expect(codes.joao).toMatch(/^[A-Z2-9]{6}$/);

    await expect(parent.getByText('Nota enviada')).toBeVisible();
    await expect(parent.getByText('João Da Silva')).toBeVisible();
    await expect(parent.getByText(codes.joao, { exact: true })).toBeVisible();
    await expect(parent.getByText(/^26,5/)).toBeVisible();
    await shot(parent, 'E3-nota-enviada');
  });

  test('E5 + V4 envia outro aluno com nota decimal', async () => {
    await parent.getByText('Enviar a nota de outro aluno').click();
    const res = await fillAndSend({ student: 'Ana Lúcia Souza', guardian: 'Carla Souza', pt: '10', mat: '19,5', consent: true });
    expect(res.status(), await res.text()).toBe(201);
    codes.ana = (await res.json()).body.edit_code;
    await expect(parent.getByText('Ana Lúcia Souza')).toBeVisible();
    await expect(parent.getByText('João Da Silva')).toHaveCount(0);
  });

  test('V6 reenvio do mesmo aluno sem código é recusado', async () => {
    await parent.getByText('Enviar a nota de outro aluno').click();
    const res = await fillAndSend({ student: 'JOAO DA SILVA', guardian: 'Outra Pessoa', pt: '1', mat: '1', consent: true });
    expect(res.status(), await res.text()).toBe(422);
    await expect(parent.getByText(/Já existe um envio para este aluno/)).toBeVisible();
    await shot(parent, 'V6-duplicado');
  });

  // ---------- C. Consultar e corrigir ----------

  test('C1 consulta vem preenchida com o último envio do navegador', async () => {
    await parent.getByText('Já enviei: consultar ou corrigir').click();
    await expect(parent.getByText('Consultar meu envio')).toBeVisible();
    await expect(lookup.name()).toHaveValue('Ana Lúcia Souza');
    await expect(lookup.code()).toHaveValue(codes.ana);
  });

  test('C3–C4 nome ou código errado dão a mesma mensagem', async () => {
    await lookup.name().fill('João Da Silva');
    await lookup.code().fill('ABCDEF');
    await postWithRetry(() => lookup.submit().click());
    await expect(parent.getByText('Não encontramos um envio com este nome e código.')).toBeVisible();

    await lookup.name().fill('Pedro Alves');
    await lookup.code().fill(codes.joao);
    await postWithRetry(() => lookup.submit().click());
    await expect(parent.getByText('Não encontramos um envio com este nome e código.')).toBeVisible();
    await shot(parent, 'C4-mensagem-igual');
  });

  test('C6 + C2 código em minúsculas é aceito e mostra o próprio envio', async () => {
    await lookup.name().fill('joão da silva');
    await lookup.code().fill('');
    await lookup.code().pressSequentially(codes.joao.toLowerCase());
    await expect(lookup.code()).toHaveValue(codes.joao);
    await postWithRetry(() => lookup.submit().click());
    await expect(parent.getByText('Seu envio', { exact: true })).toBeVisible();
    await expect(parent.getByText('João Da Silva')).toBeVisible();
    await expect(parent.getByText('Ana Lúcia Souza')).toHaveCount(0);
    await shot(parent, 'C2-seu-envio');
  });

  test('C5 corrige a nota com o código', async () => {
    await parent.getByText('Corrigir nota').click();
    await expect(form.student()).toHaveValue('João Da Silva');
    await expect(form.student()).not.toBeEditable();
    await form.score(1).fill('5');
    const res = await fillAndSend({ guardian: 'Maria da Silva', consent: true });
    expect(res.status(), await res.text()).toBe(200);
    await expect(parent.getByText('Nota corrigida')).toBeVisible();
    await expect(parent.getByText(/^13,5/)).toBeVisible();
    await shot(parent, 'C5-nota-corrigida');
  });

  // ---------- N. Painel: notas recebidas ----------

  test('N1 painel lista as notas com posição', async () => {
    await openExamInPanel();
    const ana = admin.getByText('Ana Lúcia Souza');
    const joao = admin.getByText('João Da Silva');
    await expect(ana).toBeVisible();
    await expect(joao).toBeVisible();
    expect((await ana.boundingBox())!.y).toBeLessThan((await joao.boundingBox())!.y);
    await expect(admin.getByText('Resp.: Carla Souza')).toBeVisible();
    await shot(admin, 'N1-notas-recebidas');
  });

  test('N2 busca mantém a posição', async () => {
    await admin.getByPlaceholder('Nome do aluno ou do responsável').fill('lucia');
    await expect(admin.getByText('João Da Silva')).toHaveCount(0);
    await expect(admin.getByText('Ana Lúcia Souza')).toBeVisible();
    await expect(admin.getByText('1º')).toBeVisible();
    await admin.getByPlaceholder('Nome do aluno ou do responsável').fill('');
  });

  test('N3 disciplinas travadas depois das notas; título segue editável', async () => {
    await expect(admin.getByText(/Já há notas enviadas/)).toBeVisible();
    await expect(admin.getByPlaceholder('Ex.: 20').first()).not.toBeEditable();
    await admin.getByPlaceholder('Ex.: CPM 2026').fill(`${EXAM_TITLE} (parcial)`);
    await admin.getByText('Salvar alterações').click();
    await expect(admin.getByText('Prova salva.').or(admin.getByText(/salva/i)).first()).toBeVisible();
    await shot(admin, 'N3-travado');
  });

  // ---------- S. Segurança ----------

  test('S1 link de outra escola não abre a prova', async () => {
    await openPublic(`${PUBLIC}/escola-teste-b/resultado-parcial/${EXAM_SLUG}`);
    await expect(parent.getByText('Prova não encontrada. Confira o link com a escola.')).toBeVisible();
  });

  test('S3 campo isca recusa robô', async () => {
    const anon = await request.newContext({ extraHTTPHeaders: { Accept: 'application/json' } });
    const info = await (await anon.get(`${API}/public/${TENANT}/partial-results/${EXAM_SLUG}`)).json();
    const scores = Object.fromEntries(info.body.subjects.map((s: { id: number }) => [s.id, 5]));
    const send = () =>
      anon.post(`${API}/public/${TENANT}/partial-results/${EXAM_SLUG}`, {
        data: { student_name: 'Robo Teste', guardian_name: 'Robo Teste', scores, consent: true, website: 'http://spam' },
      });
    let res = await send();
    if (res.status() === 429) {
      await new Promise((r) => setTimeout(r, (Number(res.headers()['retry-after'] ?? 60) + 1) * 1000));
      res = await send();
    }
    expect(res.status(), await res.text()).toBe(422);
    await anon.dispose();
  });

  // ---------- R. Responsividade ----------

  test('R1–R2 página pública em 360, 768 e 1440', async () => {
    await openPublic();
    for (const width of [360, 768, 1440]) {
      await parent.setViewportSize({ width, height: 900 });
      await parent.waitForTimeout(400);
      await expectNoHorizontalScroll(parent);
      await shot(parent, `R-publica-${width}`);
    }
  });

  test('R3 painel em 360', async () => {
    await admin.setViewportSize({ width: 360, height: 900 });
    await openExamInPanel();
    await expectNoHorizontalScroll(admin);
    await shot(admin, 'R3-painel-360');
    await admin.setViewportSize({ width: 1440, height: 1000 });
  });

  // ---------- N5/N6: encerramento ----------

  test('N5 prova encerrada só permite consultar', async () => {
    await openExamInPanel();
    await admin.locator('select').first().selectOption({ label: 'Encerrada' });
    await admin.getByText('Salvar alterações').click();
    await expect(admin.getByText(/salva/i).first()).toBeVisible();

    await openPublic();
    await expect(parent.getByText('Consultar meu envio')).toBeVisible();
    await expect(parent.getByText('O envio de notas foi encerrado. Você ainda pode consultar o seu.')).toBeVisible();
    await expect(parent.getByText('Enviar nota', { exact: true })).toHaveCount(0);
    await shot(parent, 'N5-encerrada');
  });

  test('N6 prazo vencido também fecha o envio', async () => {
    await openExamInPanel();
    await admin.locator('select').first().selectOption({ label: 'Recebendo notas' });
    await admin.getByPlaceholder('DD/MM/AAAA HH:MM').pressSequentially('010120260800');
    await admin.getByText('Salvar alterações').click();
    await expect(admin.getByText(/salva/i).first()).toBeVisible();

    await openPublic();
    await expect(parent.getByText('O envio de notas foi encerrado. Você ainda pode consultar o seu.')).toBeVisible();
  });

  test('S2 limite de tentativas por minuto', async () => {
    // Prova ainda fechada pelo prazo: usa a consulta, que tem o mesmo limite do envio.
    const anon = await request.newContext({ extraHTTPHeaders: { Accept: 'application/json' } });
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await anon.post(`${API}/public/${TENANT}/partial-results/${EXAM_SLUG}/mine`, {
        data: { student_name: 'Pedro Alves', edit_code: 'ABCDEF' },
      });
      statuses.push(res.status());
    }
    expect(statuses).toContain(429);
    await anon.dispose();
  });

  // ---------- Exclusões por último ----------

  test('N4 exclui um envio', async () => {
    await openExamInPanel();
    await admin.getByLabel('Excluir envio de João Da Silva').click();
    await admin.getByRole('button', { name: /^Excluir$/ }).or(admin.getByText('Excluir', { exact: true })).last().click();
    await expect(admin.getByText('Envio excluído.')).toBeVisible();
    await expect(admin.getByText('João Da Silva')).toHaveCount(0);
  });

  test('N7 exclui a prova', async () => {
    await admin.getByText('Excluir prova').click();
    await expect(admin.getByText(/nota/).last()).toBeVisible();
    await shot(admin, 'N7-confirmacao');
    await admin.getByRole('button', { name: /^Excluir$/ }).or(admin.getByText('Excluir', { exact: true })).last().click();
    await expect(admin.getByText('Nova prova').first()).toBeVisible();
    await expect(admin.getByText(`${EXAM_TITLE} (parcial)`)).toHaveCount(0);
    await cleanup();
  });
});
