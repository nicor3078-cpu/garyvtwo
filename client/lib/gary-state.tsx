import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  AIProvider,
  MemoryVault,
  ProviderSettings,
  clearProviderApiKey as clearStoredProviderApiKey,
  getMemoryVault,
  getProviderSettings,
  saveMemoryVault as saveStoredMemoryVault,
  setActiveProvider as setStoredActiveProvider,
  setProviderApiKey as saveStoredProviderApiKey,
} from "@/lib/storage";
import { validateProviderApiKey } from "@/lib/gemini";

export type OnboardingStep = "apiKey" | "memoryVault" | null;

interface GARYStateValue {
  isReady: boolean;
  providerSettings: ProviderSettings;
  memoryVault: MemoryVault;
  onboardingStep: OnboardingStep;
  hasActiveApiKey: boolean;
  validateAndSaveProviderKey: (provider: AIProvider, key: string) => Promise<void>;
  clearProviderKey: (provider: AIProvider) => Promise<ProviderSettings>;
  saveMemoryProfile: (profile: MemoryVault) => Promise<void>;
}

const EMPTY_PROFILE: MemoryVault = {
  name: "",
  birthday: "",
  interests: "",
  grade: "",
};

const EMPTY_SETTINGS: ProviderSettings = {
  activeProvider: "gemini",
  keys: { gemini: null, openrouter: null },
};

const GARYStateContext = createContext<GARYStateValue | null>(null);

function hasSavedProfileData(profile: MemoryVault): boolean {
  return Boolean(
    profile.name?.trim() || profile.grade?.trim() || profile.interests?.trim(),
  );
}

export function GARYStateProvider({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [providerSettings, setProviderSettings] =
    useState<ProviderSettings>(EMPTY_SETTINGS);
  const [memoryVault, setMemoryVault] = useState<MemoryVault>(EMPTY_PROFILE);
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>(null);

  useEffect(() => {
    let mounted = true;

    const loadState = async () => {
      const [settings, profile] = await Promise.all([
        getProviderSettings(),
        getMemoryVault(),
      ]);
      if (!mounted) return;

      setProviderSettings(settings);
      setMemoryVault(profile);
      setOnboardingStep(settings.keys[settings.activeProvider] ? null : "apiKey");
      setIsReady(true);
    };

    void loadState();
    return () => {
      mounted = false;
    };
  }, []);

  const validateAndSaveProviderKey = useCallback(
    async (provider: AIProvider, rawKey: string) => {
      const key = rawKey.trim();
      if (!key) throw new Error("Enter an API key before validating.");

      const validation = await validateProviderApiKey(provider, key);
      if (!validation.valid) {
        throw new Error(validation.error || "Could not validate this key.");
      }

      await saveStoredProviderApiKey(provider, key);
      await setStoredActiveProvider(provider);

      const nextSettings: ProviderSettings = {
        activeProvider: provider,
        keys: { ...providerSettings.keys, [provider]: key },
      };
      setProviderSettings(nextSettings);

      if (onboardingStep === "apiKey") {
        setOnboardingStep(hasSavedProfileData(memoryVault) ? null : "memoryVault");
      }
    },
    [memoryVault, onboardingStep, providerSettings.keys],
  );

  const clearProviderKey = useCallback(
    async (provider: AIProvider) => {
      await clearStoredProviderApiKey(provider);
      const nextSettings = await getProviderSettings();
      setProviderSettings(nextSettings);

      if (!nextSettings.keys[nextSettings.activeProvider]) {
        setOnboardingStep("apiKey");
      }
      return nextSettings;
    },
    [],
  );

  const saveMemoryProfile = useCallback(
    async (profile: MemoryVault) => {
      const normalizedProfile = {
        name: profile.name.trim(),
        grade: profile.grade.trim(),
        birthday: profile.birthday.trim(),
        interests: profile.interests.trim(),
      };
      await saveStoredMemoryVault(normalizedProfile);
      setMemoryVault(normalizedProfile);
      if (onboardingStep === "memoryVault") {
        setOnboardingStep(null);
      }
    },
    [onboardingStep],
  );

  const hasActiveApiKey = Boolean(
    providerSettings.keys[providerSettings.activeProvider]?.trim(),
  );

  const value = useMemo(
    () => ({
      isReady,
      providerSettings,
      memoryVault,
      onboardingStep,
      hasActiveApiKey,
      validateAndSaveProviderKey,
      clearProviderKey,
      saveMemoryProfile,
    }),
    [
      isReady,
      providerSettings,
      memoryVault,
      onboardingStep,
      hasActiveApiKey,
      validateAndSaveProviderKey,
      clearProviderKey,
      saveMemoryProfile,
    ],
  );

  return (
    <GARYStateContext.Provider value={value}>
      {children}
    </GARYStateContext.Provider>
  );
}

export function useGARYState(): GARYStateValue {
  const context = useContext(GARYStateContext);
  if (!context) {
    throw new Error("useGARYState must be used within GARYStateProvider");
  }
  return context;
}
