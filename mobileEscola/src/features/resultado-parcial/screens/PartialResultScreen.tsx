import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AxiosError } from 'axios';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../../navigation/AuthNavigator';
import { getPublicTenantSlug } from '../../../services/public-registration.service';
import {
  apiErrorMessage,
  extractPartialResultErrors,
  findOwnPartialResult,
  getPartialExam,
  loadSavedEditCodes,
  OwnPartialResult,
  PartialExamInfo,
  saveEditCode,
  submitPartialResult,
} from '../../../services/partial-results.service';

type Props = NativeStackScreenProps<AuthStackParamList, 'PartialResult'>;

/** form: envio em etapas · lookup: consultar o próprio envio · done: enviado · own: envio consultado */
type Mode = 'form' | 'lookup' | 'done' | 'own';
/** "tipo" só aparece quando a prova tem tipos de prova cadastrados. */
type Step = 'aluno' | 'tipo' | 'notas' | 'confirmar';
type IconName = React.ComponentProps<typeof Ionicons>['name'];

type FormState = {
  studentName: string;
  guardianName: string;
  typeId: string; // '' = não escolhido
  scores: Record<string, string>;
  consent: boolean;
  editCode: string; // preenchido só ao corrigir
};

const EMPTY_FORM: FormState = { studentName: '', guardianName: '', typeId: '', scores: {}, consent: false, editCode: '' };
const STEP_LABELS: Record<Step, string> = { aluno: 'Aluno', tipo: 'Tipo', notas: 'Notas', confirmar: 'Confirmar' };
const TYPE_ICONS: IconName[] = ['business-outline', 'school-outline', 'shield-outline', 'people-outline', 'ribbon-outline'];
const SUBJECT_DOTS = ['#E5484D', '#6E56CF', '#0E9384', '#D97706', '#2F6FEB', '#C2298A'];
const DESKTOP = 1024;

// Paleta da página pública (mesma do protótipo "Envio de notas").
const c = {
  bg: '#F5F6F7',
  surface: '#FFFFFF',
  sunken: '#EEF0F2',
  inverse: '#121417',
  line: '#E2E5E9',
  lineStrong: '#8A929C',
  ink: '#121417',
  muted: '#525A65',
  subtle: '#636B77',
  brand: '#06843F',
  brandInk: '#056B36',
  successSoft: '#E7F5EC',
  danger: '#D12D20',
  dangerSoft: '#FDECEA',
  dangerInk: '#B42318',
  navBg: '#0F2E1F',
  navMuted: '#B4C7BC',
  navAccent: '#5BE394',
};

/** Só dígitos e uma vírgula, com até duas casas. */
function maskScore(value: string): string {
  const cleaned = value.replace('.', ',').replace(/[^\d,]/g, '');
  const [int, ...rest] = cleaned.split(',');
  if (rest.length === 0) return int.slice(0, 4);
  return `${int.slice(0, 4)},${rest.join('').slice(0, 2)}`;
}

function parseScore(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 2, useGrouping: false });
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

function safeTenantSlug(): string {
  try {
    return getPublicTenantSlug();
  } catch {
    return '';
  }
}

export function PartialResultScreen({ route }: Props) {
  const tenantSlug = route.params?.tenantSlug?.trim() || safeTenantSlug();
  const examSlug = route.params?.examKey?.trim() || '';
  const { width } = useWindowDimensions();
  const isDesktop = width >= DESKTOP;

  const [exam, setExam] = useState<PartialExamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('form');
  const [step, setStep] = useState<Step>('aluno');

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [lookup, setLookup] = useState({ studentName: '', editCode: '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const [done, setDone] = useState<{ result: OwnPartialResult; editCode: string | null; message: string } | null>(null);
  const [own, setOwn] = useState<{ result: OwnPartialResult; editCode: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!tenantSlug || !examSlug) {
        setLoadError('Link incompleto. Peça à escola o link certo.');
        setLoading(false);
        return;
      }
      try {
        const info = await getPartialExam(tenantSlug, examSlug);
        if (!active) return;
        setExam(info);
        if (!info.accepts_submissions) setMode('lookup');
      } catch (error: unknown) {
        if (!active) return;
        const status = (error as AxiosError).response?.status;
        setLoadError(status === 404 ? 'Prova não encontrada. Confira o link com a escola.' : 'Não foi possível abrir a página. Tente de novo.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [tenantSlug, examSlug]);

  const goTo = useCallback(
    async (next: Mode) => {
      setFieldErrors({});
      setFormError(null);
      setCopied(false);
      if (next === 'lookup') {
        // Sugere o último envio feito neste aparelho.
        const [last] = await loadSavedEditCodes(tenantSlug, examSlug);
        setLookup(last ? { studentName: last.name, editCode: last.code } : { studentName: '', editCode: '' });
      }
      if (next === 'form') {
        setForm(EMPTY_FORM);
        setStep('aluno');
      }
      setMode(next);
    },
    [tenantSlug, examSlug],
  );

  const handleError = (error: unknown, fallback: string) => {
    const errors = extractPartialResultErrors(error);
    setFieldErrors(errors);
    const status = (error as AxiosError).response?.status;
    if (status === 429) setFormError('Muitas tentativas seguidas. Aguarde um minuto e tente de novo.');
    else if (status === 403 || status === 404) setFormError(apiErrorMessage(error) ?? fallback);
    else if (Object.keys(errors).length === 0) setFormError(fallback);
    return errors;
  };

  /** Checagem rápida de cada etapa; as regras completas continuam na API. */
  const validateStep = (current: Step): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (current === 'aluno') {
      if (!form.studentName.trim()) errors.student_name = 'Informe o nome completo do aluno.';
      if (!form.guardianName.trim()) errors.guardian_name = 'Informe o seu nome.';
    }
    if (current === 'tipo' && !form.typeId) errors.type_id = 'Escolha o tipo de prova da inscrição.';
    if (current === 'notas' && exam) {
      exam.subjects.forEach((s) => {
        const value = parseScore(form.scores[String(s.id)]);
        if (value === null) errors[`scores.${s.id}`] = `Informe a nota de ${s.name}.`;
        else if (value > s.max_score) errors[`scores.${s.id}`] = `A nota de ${s.name} vai até ${formatScore(s.max_score)}.`;
      });
    }
    return errors;
  };

  const stepKeys: Step[] = exam && exam.types.length > 0 ? ['aluno', 'tipo', 'notas', 'confirmar'] : ['aluno', 'notas', 'confirmar'];
  const stepIndex = Math.max(0, stepKeys.indexOf(step));

  const next = () => {
    const errors = validateStep(step);
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length === 0 && stepIndex < stepKeys.length - 1) setStep(stepKeys[stepIndex + 1]);
  };

  const back = () => {
    setFieldErrors({});
    setFormError(null);
    if (stepIndex > 0) setStep(stepKeys[stepIndex - 1]);
  };

  const handleSubmit = async () => {
    if (!exam) return;
    setBusy(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const outcome = await submitPartialResult(tenantSlug, examSlug, {
        student_name: form.studentName.trim(),
        guardian_name: form.guardianName.trim(),
        type_id: form.typeId ? Number(form.typeId) : undefined,
        scores: form.scores,
        consent: form.consent,
        edit_code: form.editCode || undefined,
      });
      if (outcome.editCode) await saveEditCode(tenantSlug, examSlug, outcome.result.student_name, outcome.editCode);
      setDone(outcome);
      setForm(EMPTY_FORM);
      setStep('aluno');
      setCopied(false);
      setMode('done');
    } catch (error: unknown) {
      const errors = handleError(error, 'Não foi possível enviar a nota. Tente de novo.');
      // Volta para a etapa do campo com erro.
      if (errors.student_name || errors.guardian_name) setStep('aluno');
      else if (errors.type_id && stepKeys.includes('tipo')) setStep('tipo');
      else if (Object.keys(errors).some((k) => k.startsWith('scores'))) setStep('notas');
    } finally {
      setBusy(false);
    }
  };

  const handleLookup = async () => {
    setBusy(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const result = await findOwnPartialResult(tenantSlug, examSlug, lookup.studentName.trim(), lookup.editCode);
      setOwn({ result, editCode: lookup.editCode });
      setMode('own');
    } catch (error: unknown) {
      handleError(error, 'Não foi possível consultar. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const startCorrection = () => {
    if (!own) return;
    setForm({
      studentName: own.result.student_name,
      guardianName: '',
      typeId: own.result.type ? String(own.result.type.id) : '',
      scores: Object.fromEntries(Object.entries(own.result.scores).map(([id, v]) => [id, formatScore(v)])),
      consent: false,
      editCode: own.editCode,
    });
    setFieldErrors({});
    setFormError(null);
    setStep('aluno');
    setMode('form');
  };

  const copyCode = async (code: string) => {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
      } else {
        await Share.share({ message: code });
      }
    } catch {
      setCopied(false);
    }
  };

  const setScore = (id: string, value: string) => setForm((p) => ({ ...p, scores: { ...p.scores, [id]: value } }));

  if (loading) {
    return (
      <View style={[styles.page, styles.center]}>
        <ActivityIndicator size="large" color={c.brand} />
      </View>
    );
  }

  if (loadError || !exam) {
    return (
      <View style={[styles.page, styles.center, { padding: 24 }]}>
        <Ionicons name="alert-circle-outline" size={40} color={c.subtle} />
        <Text style={[styles.lead, { textAlign: 'center', marginTop: 12 }]}>{loadError}</Text>
      </View>
    );
  }

  const maxTotal = exam.subjects.reduce((sum, s) => sum + s.max_score, 0);
  const typedTotal = exam.subjects.reduce((sum, s) => sum + (parseScore(form.scores[String(s.id)]) ?? 0), 0);
  const student = firstName(form.studentName);
  const subtitle = `Resultado parcial${exam.exam_date ? ` · prova de ${formatDate(exam.exam_date)}` : ''}`;

  // ---------- Conteúdo de cada tela ----------
  let body: React.ReactNode = null;
  let footer: React.ReactNode = null;

  if (mode === 'form') {
    const isCorrection = !!form.editCode;
    body = (
      <>
        <Steps steps={stepKeys} current={step} />
        {step === 'aluno' ? (
          <>
            <Heading
              title={isCorrection ? 'Corrigir nota' : 'Quem fez a prova?'}
              lead={isCorrection ? 'O nome do aluno não muda na correção.' : 'Use o nome como está na inscrição.'}
            />
            <Field label="Nome completo do aluno" error={fieldErrors.student_name}>
              <TextInput
                style={[styles.input, fieldErrors.student_name ? styles.inputError : null, isCorrection ? styles.inputLocked : null]}
                value={form.studentName}
                onChangeText={(v) => setForm((p) => ({ ...p, studentName: v }))}
                placeholder="Ex.: Ana Beatriz Souza"
                placeholderTextColor={c.subtle}
                autoCapitalize="words"
                maxLength={120}
                editable={!isCorrection}
              />
            </Field>
            <Field label="Seu nome (responsável)" error={fieldErrors.guardian_name}>
              <TextInput
                style={[styles.input, fieldErrors.guardian_name ? styles.inputError : null]}
                value={form.guardianName}
                onChangeText={(v) => setForm((p) => ({ ...p, guardianName: v }))}
                placeholder="Nome e sobrenome"
                placeholderTextColor={c.subtle}
                autoCapitalize="words"
                maxLength={120}
              />
            </Field>
            <Privacy text="Você vê apenas o que enviou, e pode corrigir até o resultado oficial." />
            {isCorrection ? (
              <LinkButton label="Cancelar correção" onPress={() => goTo('form')} />
            ) : (
              <LinkButton label="Já enviei: consultar ou corrigir" onPress={() => goTo('lookup')} />
            )}
          </>
        ) : null}

        {step === 'tipo' ? (
          <>
            <Heading
              title={student ? `Qual o tipo de prova de ${student}?` : 'Qual o tipo de prova do aluno?'}
              lead="Marque o mesmo da inscrição. Só uma opção vale."
            />
            <View style={{ gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel="Tipo de prova">
              {exam.types.map((t, i) => (
                <TypeCard
                  key={t.id}
                  name={t.name}
                  description={t.description}
                  icon={TYPE_ICONS[i % TYPE_ICONS.length]}
                  selected={form.typeId === String(t.id)}
                  onPress={() => {
                    setForm((p) => ({ ...p, typeId: String(t.id) }));
                    setFieldErrors((e) => ({ ...e, type_id: '' }));
                  }}
                />
              ))}
            </View>
            {fieldErrors.type_id ? <Text style={styles.errorText}>{fieldErrors.type_id}</Text> : null}
            <View style={styles.priv}>
              <Ionicons name="information-circle-outline" size={16} color={c.ink} style={{ marginTop: 1 }} />
              <Text style={styles.privText}>Na dúvida, confira o comprovante de inscrição.</Text>
            </View>
          </>
        ) : null}

        {step === 'notas' ? (
          <>
            <Heading title={student ? `Quais foram as notas de ${student}?` : 'Quais foram as notas do aluno?'} lead="Confira no boletim ou na folha de respostas." />
            <View style={[styles.scoreGrid, isDesktop && exam.subjects.length > 1 ? styles.scoreGridTwo : null]}>
              {exam.subjects.map((s, i) => {
                const key = String(s.id);
                return (
                  <ScoreStepper
                    key={key}
                    name={s.name}
                    dot={SUBJECT_DOTS[i % SUBJECT_DOTS.length]}
                    max={s.max_score}
                    value={form.scores[key] ?? ''}
                    error={fieldErrors[`scores.${key}`]}
                    onChange={(v) => setScore(key, v)}
                    wide={isDesktop && exam.subjects.length > 1}
                  />
                );
              })}
            </View>
            {fieldErrors.scores ? <Text style={styles.errorText}>{fieldErrors.scores}</Text> : null}
            <TotalBar total={typedTotal} max={maxTotal} />
          </>
        ) : null}

        {step === 'confirmar' ? (
          <>
            <Heading title="Confira antes de enviar" />
            <View style={styles.summary}>
              <SummaryRow label="Aluno" value={form.studentName.trim()} onEdit={isCorrection ? undefined : () => setStep('aluno')} />
              <SummaryRow label="Responsável" value={form.guardianName.trim()} onEdit={() => setStep('aluno')} />
              {exam.types.length > 0 ? (
                <SummaryRow
                  label="Tipo de prova"
                  value={exam.types.find((t) => String(t.id) === form.typeId)?.name ?? '—'}
                  onEdit={() => setStep('tipo')}
                />
              ) : null}
              {exam.subjects.map((s) => (
                <SummaryRow
                  key={s.id}
                  label={s.name}
                  value={`${formatScore(parseScore(form.scores[String(s.id)]))} de ${formatScore(s.max_score)}`}
                  onEdit={() => setStep('notas')}
                />
              ))}
            </View>
            <TotalBar total={typedTotal} max={maxTotal} />
            <TouchableOpacity
              style={[styles.consent, fieldErrors.consent ? styles.consentError : null]}
              onPress={() => setForm((p) => ({ ...p, consent: !p.consent }))}
              accessibilityRole="checkbox"
              aria-checked={form.consent}
            >
              <View style={[styles.checkBox, form.consent ? styles.checkBoxOn : null]}>
                {form.consent ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
              </View>
              <Text style={styles.consentText}>
                Sou o responsável {student ? `por ${student}` : 'pelo aluno'} e autorizo enviar estes dados à escola. Só a escola vê as notas.
              </Text>
            </TouchableOpacity>
            {fieldErrors.consent ? <Text style={styles.errorText}>{fieldErrors.consent}</Text> : null}
          </>
        ) : null}

        {formError ? <Text style={styles.errorBox}>{formError}</Text> : null}
      </>
    );

    footer =
      step === 'aluno' ? (
        <PrimaryButton label="Continuar" icon="arrow-forward" iconRight onPress={next} />
      ) : (
        <View style={styles.footerRow}>
          <SecondaryButton label="Voltar" icon="chevron-back" onPress={back} />
          <View style={{ flex: 1 }}>
            {step !== 'confirmar' ? (
              <PrimaryButton label="Continuar" icon="arrow-forward" iconRight onPress={next} />
            ) : (
              <PrimaryButton label={isCorrection ? 'Salvar correção' : 'Enviar nota'} icon="checkmark" onPress={handleSubmit} busy={busy} />
            )}
          </View>
        </View>
      );
  }

  if (mode === 'lookup') {
    body = (
      <>
        <Heading
          title="Consultar meu envio"
          lead={
            exam.accepts_submissions
              ? 'Use o nome do aluno e o código recebido no envio.'
              : 'O envio de notas foi encerrado. Você ainda pode consultar o seu.'
          }
        />
        <Field label="Nome completo do aluno" error={fieldErrors.student_name}>
          <TextInput
            style={[styles.input, fieldErrors.student_name ? styles.inputError : null]}
            value={lookup.studentName}
            onChangeText={(v) => setLookup((p) => ({ ...p, studentName: v }))}
            autoCapitalize="words"
            maxLength={120}
          />
        </Field>
        <Field label="Código de edição" error={fieldErrors.edit_code}>
          <TextInput
            style={[styles.input, styles.codeInput, fieldErrors.edit_code ? styles.inputError : null]}
            value={lookup.editCode}
            onChangeText={(v) => setLookup((p) => ({ ...p, editCode: v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) }))}
            placeholder="Ex.: K7M2QX"
            placeholderTextColor={c.subtle}
            autoCapitalize="characters"
            autoCorrect={false}
          />
        </Field>
        {formError ? <Text style={styles.errorBox}>{formError}</Text> : null}
        {exam.accepts_submissions ? <LinkButton label="Voltar para o envio" onPress={() => goTo('form')} /> : null}
      </>
    );
    footer = <PrimaryButton label="Consultar" icon="search" onPress={handleLookup} busy={busy} />;
  }

  if (mode === 'done' && done) {
    const doneCode = done.editCode;
    body = (
      <>
        <View style={styles.ok}>
          <View style={styles.okIcon}>
            <Ionicons name="checkmark" size={32} color={c.brand} />
          </View>
          <Text style={styles.okTitle}>{doneCode ? 'Nota enviada' : 'Nota corrigida'}</Text>
          <Text style={styles.okText}>
            Recebemos <Text style={styles.okStrong}>{formatScore(done.result.total_score)} de {formatScore(maxTotal)}</Text> de{' '}
            {done.result.student_name}. Obrigado!
          </Text>
        </View>
        {doneCode ? (
          <View style={styles.code}>
            <View>
              <Text style={styles.codeLabel}>Seu código</Text>
              <Text style={styles.codeValue} selectable>
                {doneCode}
              </Text>
            </View>
            <SecondaryButton small label={copied ? 'Copiado' : 'Copiar'} icon={copied ? 'checkmark' : 'copy-outline'} onPress={() => copyCode(doneCode)} />
          </View>
        ) : null}
        <OwnScores exam={exam} result={done.result} maxTotal={maxTotal} />
        <View style={styles.nextList}>
          <NextItem icon="key-outline" text="Guarde o código para consultar ou corrigir a nota até a saída do resultado oficial." />
          <NextItem icon="bar-chart-outline" text="Com as notas dos responsáveis, a escola monta o resultado parcial da turma." />
        </View>
      </>
    );
    footer = <SecondaryButton label="Enviar nota de outro aluno" icon="add" onPress={() => goTo('form')} />;
  }

  if (mode === 'own' && own) {
    body = (
      <>
        <Heading title="Seu envio" />
        <OwnScores exam={exam} result={own.result} maxTotal={maxTotal} />
        <LinkButton label="Consultar outro envio" onPress={() => goTo('lookup')} />
      </>
    );
    footer = exam.accepts_submissions ? <PrimaryButton label="Corrigir nota" icon="create-outline" onPress={startCorrection} /> : null;
  }

  // ---------- Desktop: painel lateral + formulário ----------
  if (isDesktop) {
    return (
      <View style={styles.desk}>
        <ScrollView style={styles.deskSide} contentContainerStyle={styles.deskSideInner}>
          <Text style={styles.mark}>{exam.school_name ?? 'Resultado parcial'}</Text>
          <Text style={styles.deskTitle}>{exam.title}</Text>
          <Text style={styles.deskSub}>
            {subtitle}. Informe as notas do aluno antes do resultado oficial: a escola usa os envios para montar a prévia da turma.
          </Text>
          {exam.notice ? <Text style={styles.deskNotice}>{exam.notice}</Text> : null}
          <View style={styles.deskList}>
            <DeskItem icon="time-outline" title="Leva 1 minuto" text={exam.types.length > 0 ? '4 etapas: aluno, tipo de prova, notas e confirmar.' : '3 etapas: aluno, notas e confirmar.'} />
            <DeskItem icon="lock-closed-outline" title="Só a escola vê" text="Nenhuma nota aparece para outras famílias." />
            <DeskItem icon="key-outline" title="Dá para corrigir" text="Com o código que você recebe no final." />
          </View>
          {exam.accepts_submissions && mode !== 'lookup' ? (
            <TouchableOpacity onPress={() => goTo('lookup')} style={styles.deskLink}>
              <Text style={styles.deskLinkText}>Já enviou? Consultar ou corrigir</Text>
              <Ionicons name="chevron-forward" size={16} color={c.navAccent} />
            </TouchableOpacity>
          ) : null}
        </ScrollView>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.deskMain} keyboardShouldPersistTaps="handled">
          <View style={styles.deskForm}>
            {body}
            {footer ? <View style={styles.deskActions}>{footer}</View> : null}
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---------- Celular e tablet ----------
  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <View style={styles.topInner}>
            {exam.school_name ? <Text style={styles.mark}>{exam.school_name}</Text> : null}
            <Text style={styles.topTitle}>{exam.title}</Text>
            <Text style={styles.topSub}>{subtitle}</Text>
          </View>
        </View>
        <View style={styles.body}>
          {exam.notice && mode === 'form' && step === 'aluno' ? <Text style={styles.notice}>{exam.notice}</Text> : null}
          {body}
        </View>
      </ScrollView>
      {footer ? (
        <View style={styles.bottomBar}>
          <View style={styles.bottomInner}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

// ---------- Componentes ----------

function Steps({ steps, current }: { steps: Step[]; current: Step }) {
  const currentIndex = Math.max(0, steps.indexOf(current));
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.stepsCount}>
        Etapa {currentIndex + 1} de {steps.length}
      </Text>
      <View style={styles.stepsRow}>
        {steps.map((key, i) => {
          const label = STEP_LABELS[key];
          const isDone = i < currentIndex;
          const isNow = i === currentIndex;
          return (
            <View key={label} style={styles.stepItem}>
              <View style={[styles.stepBar, isDone || isNow ? styles.stepBarOn : null]} />
              <View style={styles.stepLabelRow}>
                {isDone ? <Ionicons name="checkmark" size={14} color={c.brandInk} /> : null}
                <Text style={[styles.stepLabel, isNow ? styles.stepLabelNow : null, isDone ? { color: c.muted } : null]}>{label}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Heading({ title, lead }: { title: string; lead?: string }) {
  return (
    <View>
      <Text style={styles.h}>{title}</Text>
      {lead ? <Text style={styles.lead}>{lead}</Text> : null}
    </View>
  );
}

function ScoreStepper({
  name,
  dot,
  max,
  value,
  error,
  onChange,
  wide = false,
}: {
  wide?: boolean;
  name: string;
  dot: string;
  max: number;
  value: string;
  error?: string;
  onChange: (v: string) => void;
}) {
  const current = parseScore(value);
  const atMin = current !== null && current <= 0;
  const atMax = current !== null && current >= max;
  const bump = (delta: number) => {
    const base = current ?? 0;
    const nextValue = Math.min(max, Math.max(0, Math.round((base + delta) * 100) / 100));
    onChange(formatScore(nextValue));
  };
  return (
    <View style={[styles.score, wide ? styles.scoreWide : null, error ? styles.scoreError : null]}>
      <View style={styles.scoreHead}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text style={styles.scoreName}>{name}</Text>
        <Text style={styles.scoreMax}>até {formatScore(max)}</Text>
      </View>
      <View style={styles.scoreCtl}>
        <TouchableOpacity style={[styles.scoreBtn, atMin ? styles.scoreBtnOff : null]} onPress={() => bump(-1)} disabled={atMin} accessibilityLabel={`Menos 1 em ${name}`}>
          <Ionicons name="remove" size={22} color={c.ink} />
        </TouchableOpacity>
        <View style={styles.scoreVal}>
          <TextInput
            style={styles.scoreInput}
            value={value}
            onChangeText={(v) => onChange(maskScore(v))}
            placeholder="0"
            placeholderTextColor={c.lineStrong}
            keyboardType="decimal-pad"
            accessibilityLabel={`Nota de ${name}`}
          />
          <Text style={styles.scoreOf}>/ {formatScore(max)}</Text>
        </View>
        <TouchableOpacity style={[styles.scoreBtn, atMax ? styles.scoreBtnOff : null]} onPress={() => bump(1)} disabled={atMax} accessibilityLabel={`Mais 1 em ${name}`}>
          <Ionicons name="add" size={22} color={c.ink} />
        </TouchableOpacity>
      </View>
      <Text style={[styles.scoreHint, error ? styles.scoreHintError : null]}>
        {error ?? `Nota de 0 a ${formatScore(max)}; use vírgula para decimais.`}
      </Text>
    </View>
  );
}

function TotalBar({ total, max }: { total: number; max: number }) {
  const pct = max > 0 ? Math.round((total / max) * 100) : 0;
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel}>Total</Text>
      <Text style={styles.totalValue}>
        {formatScore(total)} de {formatScore(max)}
        <Text style={styles.totalPct}>{`  ${pct}%`}</Text>
      </Text>
    </View>
  );
}

function SummaryRow({ label, value, onEdit, last = false }: { label: string; value: string; onEdit?: () => void; last?: boolean }) {
  return (
    <View style={[styles.sumRow, last ? { borderBottomWidth: 0 } : null]}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={styles.sumValue}>{value}</Text>
      {onEdit ? (
        <TouchableOpacity onPress={onEdit} hitSlop={8}>
          <Text style={styles.sumEdit}>Editar</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function OwnScores({ exam, result, maxTotal }: { exam: PartialExamInfo; result: OwnPartialResult; maxTotal: number }) {
  return (
    <View style={styles.summary}>
      <SummaryRow label="Aluno" value={result.student_name} />
      {result.type ? <SummaryRow label="Tipo de prova" value={result.type.name} /> : null}
      {exam.subjects.map((s) => (
        <SummaryRow key={s.id} label={s.name} value={`${formatScore(result.scores[String(s.id)])} de ${formatScore(s.max_score)}`} />
      ))}
      <SummaryRow label="Total" value={`${formatScore(result.total_score)} de ${formatScore(maxTotal)}`} last />
    </View>
  );
}

/** Cartão de opção única (mockup "Tipo"): ícone, nome, explicação e marcador. */
function TypeCard({
  name,
  description,
  icon,
  selected,
  onPress,
}: {
  name: string;
  description: string | null;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.typeCard, selected ? styles.typeCardOn : null]}
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={name}
      activeOpacity={0.85}
    >
      <View style={[styles.typeIcon, selected ? styles.typeIconOn : null]}>
        <Ionicons name={icon} size={22} color={selected ? '#FFFFFF' : c.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={styles.typeName}>{name}</Text>
        {description ? <Text style={styles.typeDesc}>{description}</Text> : null}
      </View>
      <View style={[styles.typeDot, selected ? styles.typeDotOn : null]} />
    </TouchableOpacity>
  );
}

function Privacy({ text }: { text: string }) {
  return (
    <View style={styles.priv}>
      <Ionicons name="lock-closed-outline" size={16} color={c.ink} style={{ marginTop: 1 }} />
      <Text style={styles.privText}>
        <Text style={{ fontWeight: '700', color: c.ink }}>Só a escola vê as notas. </Text>
        {text}
      </Text>
    </View>
  );
}

function NextItem({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Ionicons name={icon} size={18} color={c.subtle} style={{ marginTop: 1 }} />
      <Text style={styles.nextText}>{text}</Text>
    </View>
  );
}

function DeskItem({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <Ionicons name={icon} size={22} color={c.navAccent} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.deskItemTitle}>{title}</Text>
        <Text style={styles.deskItemText}>{text}</Text>
      </View>
    </View>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
  busy = false,
  icon,
  iconRight = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  icon?: IconName;
  iconRight?: boolean;
}) {
  const iconEl = icon ? <Ionicons name={icon} size={20} color="#FFFFFF" /> : null;
  return (
    <TouchableOpacity style={[styles.btn, styles.btnPrimary, busy ? { opacity: 0.6 } : null]} onPress={onPress} disabled={busy}>
      {busy ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          {!iconRight ? iconEl : null}
          <Text style={styles.btnPrimaryText}>{label}</Text>
          {iconRight ? iconEl : null}
        </>
      )}
    </TouchableOpacity>
  );
}

function SecondaryButton({ label, onPress, icon, small = false }: { label: string; onPress: () => void; icon?: IconName; small?: boolean }) {
  return (
    <TouchableOpacity style={[styles.btn, styles.btnSecondary, small ? styles.btnSmall : null]} onPress={onPress}>
      {icon ? <Ionicons name={icon} size={small ? 18 : 20} color={c.ink} /> : null}
      <Text style={[styles.btnSecondaryText, small ? { fontSize: 14 } : null]}>{label}</Text>
    </TouchableOpacity>
  );
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.link} onPress={onPress}>
      <Text style={styles.linkText}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  center: { alignItems: 'center', justifyContent: 'center' },

  top: { backgroundColor: c.navBg, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20 },
  topInner: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 4 },
  mark: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', marginBottom: 8 },
  topTitle: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: '#FFFFFF' },
  topSub: { fontSize: 14, color: c.navMuted },

  body: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 16, paddingTop: 20, paddingBottom: 24, gap: 20 },
  notice: { fontSize: 14, lineHeight: 21, color: c.muted },
  h: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: c.ink },
  lead: { fontSize: 15, lineHeight: 22, color: c.muted, marginTop: 6 },

  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: c.line,
    backgroundColor: c.surface,
  },
  typeCardOn: { borderColor: c.ink, borderWidth: 2, paddingVertical: 13.5, paddingHorizontal: 15.5 },
  typeIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sunken },
  typeIconOn: { backgroundColor: c.inverse },
  typeName: { fontSize: 17, lineHeight: 22, fontWeight: '800', color: c.ink },
  typeDesc: { fontSize: 14, lineHeight: 20, color: c.muted },
  typeDot: { width: 22, height: 22, borderRadius: 999, borderWidth: 2, borderColor: c.lineStrong },
  typeDotOn: { borderWidth: 7, borderColor: c.inverse },
  stepsCount: { fontSize: 12, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase', color: c.subtle },
  stepsRow: { flexDirection: 'row', gap: 6 },
  stepItem: { flex: 1, gap: 6, minWidth: 0 },
  stepBar: { height: 4, borderRadius: 999, backgroundColor: c.sunken },
  stepBarOn: { backgroundColor: c.brand },
  stepLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepLabel: { fontSize: 13, fontWeight: '600', color: c.subtle },
  stepLabelNow: { color: c.ink, fontWeight: '800' },

  label: { fontSize: 14, fontWeight: '700', color: c.ink },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: c.lineStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: c.ink,
    backgroundColor: c.surface,
  },
  inputError: { borderColor: c.danger, borderWidth: 2 },
  inputLocked: { backgroundColor: c.sunken, color: c.muted },
  codeInput: { letterSpacing: 3, fontWeight: '800' },
  errorText: { fontSize: 13, fontWeight: '600', color: c.dangerInk },
  errorBox: { padding: 12, borderRadius: 12, backgroundColor: c.dangerSoft, color: c.dangerInk, fontSize: 14, fontWeight: '600' },

  priv: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: c.sunken },
  privText: { flex: 1, fontSize: 13, lineHeight: 19, color: c.muted },

  scoreGrid: { gap: 12 },
  scoreGridTwo: { flexDirection: 'row', flexWrap: 'wrap' },
  score: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.surface,
  },
  scoreWide: { flexGrow: 1, flexBasis: 220 },
  scoreError: { borderColor: c.danger, borderWidth: 2 },
  scoreHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 999 },
  scoreName: { fontSize: 15, fontWeight: '800', color: c.ink, flexShrink: 1 },
  scoreMax: { marginLeft: 'auto', fontSize: 13, fontWeight: '600', color: c.subtle },
  scoreCtl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreBtn: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.lineStrong,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBtnOff: { opacity: 0.4, borderColor: c.line },
  scoreVal: {
    flex: 1,
    height: 56,
    borderRadius: 12,
    backgroundColor: c.sunken,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scoreInput: { width: 80, fontSize: 30, fontWeight: '800', color: c.ink, textAlign: 'right', padding: 0 },
  scoreOf: { fontSize: 16, fontWeight: '700', color: c.subtle },
  scoreHint: { fontSize: 13, color: c.subtle },
  scoreHintError: { color: c.dangerInk, fontWeight: '600' },

  total: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: c.inverse,
  },
  totalLabel: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  totalValue: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  totalPct: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },

  summary: { borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, paddingHorizontal: 16, paddingVertical: 4 },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line },
  sumLabel: { width: 112, fontSize: 14, color: c.muted },
  sumValue: { flex: 1, fontSize: 16, fontWeight: '700', color: c.ink },
  sumEdit: { fontSize: 14, fontWeight: '700', color: c.brandInk },

  consent: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  consentError: { borderColor: c.danger, borderWidth: 2 },
  checkBox: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  checkBoxOn: { backgroundColor: c.inverse, borderColor: c.inverse },
  consentText: { flex: 1, fontSize: 14, lineHeight: 20, color: c.ink },

  ok: { alignItems: 'center', gap: 10, paddingTop: 8 },
  okIcon: { width: 64, height: 64, borderRadius: 999, backgroundColor: c.successSoft, alignItems: 'center', justifyContent: 'center' },
  okTitle: { fontSize: 24, fontWeight: '800', color: c.ink, marginTop: 6 },
  okText: { fontSize: 15, lineHeight: 22, color: c.muted, textAlign: 'center', maxWidth: 340 },
  okStrong: { color: c.ink, fontWeight: '700' },
  code: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: c.lineStrong,
    backgroundColor: c.surface,
  },
  codeLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase', color: c.subtle },
  codeValue: { fontSize: 26, fontWeight: '800', letterSpacing: 3, color: c.ink },
  nextList: { gap: 12 },
  nextText: { flex: 1, fontSize: 14, lineHeight: 20, color: c.muted },

  bottomBar: { backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  bottomInner: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  footerRow: { flexDirection: 'row', gap: 12 },

  btn: { height: 56, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20 },
  btnSmall: { height: 36, borderRadius: 8, paddingHorizontal: 12 },
  btnPrimary: { backgroundColor: c.brand },
  btnPrimaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 17 },
  btnSecondary: { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.lineStrong },
  btnSecondaryText: { color: c.ink, fontWeight: '700', fontSize: 17 },
  link: { alignItems: 'center', paddingVertical: 6 },
  linkText: { fontSize: 15, fontWeight: '700', color: c.brandInk },

  desk: { flex: 1, flexDirection: 'row', backgroundColor: c.bg },
  deskSide: { width: 480, flexGrow: 0, backgroundColor: c.navBg },
  deskSideInner: { padding: 48, paddingTop: 40, gap: 20, flexGrow: 1 },
  deskTitle: { marginTop: 40, fontSize: 44, lineHeight: 48, fontWeight: '800', color: '#FFFFFF' },
  deskSub: { fontSize: 17, lineHeight: 26, color: c.navMuted, maxWidth: 400 },
  deskNotice: { fontSize: 15, lineHeight: 22, color: '#FFFFFF', maxWidth: 400 },
  deskList: { gap: 16, marginTop: 8 },
  deskItemTitle: { fontSize: 16, lineHeight: 22, color: '#FFFFFF' },
  deskItemText: { fontSize: 14, color: c.navMuted, marginTop: 2 },
  deskLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 'auto', paddingTop: 24 },
  deskLinkText: { fontSize: 15, fontWeight: '700', color: c.navAccent },
  deskMain: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 32 },
  deskForm: { width: '100%', maxWidth: 560, gap: 24 },
  deskActions: { paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line },
});
