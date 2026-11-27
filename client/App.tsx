import React, { useEffect } from "react";
import { StyleSheet } from "react-native";
import {
  NavigationContainer,
  useNavigationContainerRef,
} from "@react-navigation/native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { Feather } from "@expo/vector-icons";
import {
  useFonts,
  SpaceMono_400Regular,
  SpaceMono_700Bold,
} from "@expo-google-fonts/space-mono";
import { injectWebIconFont } from "@/lib/webIconFont";

injectWebIconFont();

import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";

import RootStackNavigator from "@/navigation/RootStackNavigator";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import OnboardingModal from "@/components/OnboardingModal";
import { GARYStateProvider, useGARYState } from "@/lib/gary-state";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

SplashScreen.preventAutoHideAsync();

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    SpaceMono_400Regular,
    SpaceMono_700Bold,
    ...Feather.font,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <GestureHandlerRootView style={styles.root}>
            <KeyboardProvider>
              <GARYStateProvider>
                <AppNavigation />
              </GARYStateProvider>
            </KeyboardProvider>
          </GestureHandlerRootView>
        </SafeAreaProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

function AppNavigation() {
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const { onboardingStep } = useGARYState();

  const routeToChatForSetup = () => {
    if (!onboardingStep || !navigationRef.isReady()) return;
    navigationRef.navigate("Main", {
      screen: "ChatTab",
      params: { screen: "Chat" },
    });
  };

  useEffect(() => {
    routeToChatForSetup();
  }, [onboardingStep]);

  return (
    <>
      <NavigationContainer ref={navigationRef} onReady={routeToChatForSetup}>
        <RootStackNavigator />
      </NavigationContainer>
      <OnboardingModal />
      <StatusBar style="light" />
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
