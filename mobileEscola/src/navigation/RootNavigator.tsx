import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer, LinkingOptions } from '@react-navigation/native';
import { navigationRef } from './navigationRef';
import { useAuth } from '../context/AuthContext';
import { AuthNavigator } from './AuthNavigator';
import { AlunoStack } from './stacks/AlunoStack';
import { AdminStack } from './stacks/AdminStack';
import { ProfessorStack } from './stacks/ProfessorStack';
import { ChangePasswordScreen } from '../features/auth/screens/ChangePasswordScreen';
import { SupportAccessBanner } from '../components/SupportAccessBanner';
import { colors } from '../theme';

import * as Linking from 'expo-linking';

const prefix = Linking.createURL('/');

const linking: LinkingOptions<any> = {
  prefixes: [prefix, 'mobileescola://'],
  config: {
    screens: {
      Login: 'login',
      PublicRegister: {
        path: ':tenantSlug/register',
        parse: {
          tenantSlug: (slug: string) => slug,
        },
      },
      // Página pública: responsáveis publicam a nota parcial (ex.: /meu-curso/resultado-parcial/cpm-2026).
      PartialResult: {
        path: ':tenantSlug/resultado-parcial/:examKey',
        parse: {
          tenantSlug: (slug: string) => slug,
          examKey: (key: string) => key,
        },
      },
      AlunoTabs: {
        screens: {
          Home:       'home',
          Desempenho: 'desempenho',
          Simulados: {
            path: 'simulados',
            screens: {
              SimuladosList: '',
              ProvasAnteriores: 'provas-anteriores',
              Exercicios: 'exercicios',
              Materiais: 'materiais',
              ProvaAnteriorDetalhe: {
                path: 'provas-anteriores/:pastExamId',
                parse: { pastExamId: (id: string) => Number(id) },
                stringify: { pastExamId: (id: number) => String(id) },
              },
              // Toda tela da pilha precisa de caminho próprio: sem ele, a URL usa o nome da tela
              // (ex.: simulados/BancoQuestoes) e, ao recarregar, cai em ':examId' com examId = NaN.
              SimuladoResult: {
                path: 'resultado/:attemptId',
                parse:     { attemptId: (id: string) => Number(id) },
                stringify: { attemptId: (id: number) => String(id) },
              },
              BancoQuestoes: 'banco',
              BancoPraticar: {
                path: 'banco/praticar',
                parse: { subjectId: (id: string) => Number(id), topicId: (id: string) => Number(id) },
              },
              BancoSimulado: {
                path: 'banco/simulado',
                parse: { setId: (id: string) => Number(id), attemptId: (id: string) => Number(id) },
              },
              BancoDesempenho: 'banco/desempenho',
              BancoRanking: 'banco/ranking',
              Aprendizagem: 'banco/aprendizagem',
              SimuladoDetalhe: {
                path: ':examId',
                parse:     { examId: (id: string) => Number(id) },
                stringify: { examId: (id: number) => String(id) },
              },
              SimuladoExam: {
                path: ':examId/exam/:attemptId',
                parse: {
                  examId:    (id: string) => Number(id),
                  attemptId: (id: string) => Number(id),
                },
                stringify: {
                  examId:    (id: number) => String(id),
                  attemptId: (id: number) => String(id),
                },
              },
            },
          },
          Financeiro: 'financeiro',
        },
      },
      AlterarSenha: 'alterar-senha',
    },
  },
};

export function RootNavigator() {
  const { user, isLoading, requirePasswordChange, supportAccess } = useAuth();

  if (isLoading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  function renderStack() {
    if (!user) return <AuthNavigator />;

    if (requirePasswordChange) return <ChangePasswordScreen />;

    switch (user.role) {
      case 'admin':
      case 'coordenador':
      case 'super_admin':
        return <AdminStack />;
      case 'professor':
        return <ProfessorStack />;
      case 'aluno':
        return <AlunoStack />;
      default:
        return <AuthNavigator />;
    }
  }

  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      <View style={{ flex: 1 }}>
        {user && supportAccess ? <SupportAccessBanner expiresAt={supportAccess.expires_at} /> : null}
        <View style={{ flex: 1 }}>{renderStack()}</View>
      </View>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
});
