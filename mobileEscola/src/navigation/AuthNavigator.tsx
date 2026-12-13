import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '../features/auth/screens/LoginScreen';
import { PublicRegisterScreen } from '../features/auth/screens/PublicRegisterScreen';
import { PartialResultScreen } from '../features/resultado-parcial/screens/PartialResultScreen';

export type AuthStackParamList = {
  Login: undefined;
  PublicRegister: { tenantSlug?: string } | undefined;
  PartialResult: { tenantSlug?: string; examKey?: string } | undefined;
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="PublicRegister" component={PublicRegisterScreen} />
      <Stack.Screen name="PartialResult" component={PartialResultScreen} options={{ title: 'Resultado parcial' }} />
    </Stack.Navigator>
  );
}
