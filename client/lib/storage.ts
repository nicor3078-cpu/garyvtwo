import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  USER_API_KEY: "gary_user_api_key",
  OPENROUTER_API_KEY: "gary_openrouter_api_key",
  ACTIVE_PROVIDER: "gary_active_provider",
  MEMORY_VAULT: "gary_memory_vault",
  CONVERSATIONS: "gary_conversations",
  CURRENT_CONVERSATION: "gary_current_conversation",
};

export type AIProvider = "gemini" | "openrouter";

export interface ProviderSettings {
  activeProvider: AIProvider;
  keys: Record<AIProvider, string | null>;
}

const PROVIDER_KEY_STORAGE: Record<Exclude<AIProvider, "gemini">, string> = {
  openrouter: KEYS.OPENROUTER_API_KEY,
};

export interface MemoryVault {
  name: string;
  birthday: string;
  interests: string;
  grade: string;
}

export async function getUserApiKey(): Promise<string | null> {
  try {
    const key = await AsyncStorage.getItem(KEYS.USER_API_KEY);
    return key && key.trim().length > 0 ? key.trim() : null;
  } catch {
    return null;
  }
}

export async function setUserApiKey(key: string): Promise<void> {
  await AsyncStorage.removeItem(KEYS.USER_API_KEY);
  await AsyncStorage.setItem(KEYS.USER_API_KEY, key.trim());
}

export async function clearUserApiKey(): Promise<void> {
  await AsyncStorage.removeItem(KEYS.USER_API_KEY);
}

export async function getProviderApiKey(provider: AIProvider): Promise<string | null> {
  if (provider === "gemini") return getUserApiKey();
  try {
    const key = await AsyncStorage.getItem(PROVIDER_KEY_STORAGE[provider]);
    return key && key.trim().length > 0 ? key.trim() : null;
  } catch {
    return null;
  }
}

export async function setProviderApiKey(provider: AIProvider, key: string): Promise<void> {
  const normalizedKey = key.trim();
  if (!normalizedKey) throw new Error("API key cannot be empty");
  if (provider === "gemini") {
    await setUserApiKey(normalizedKey);
    return;
  }
  await AsyncStorage.setItem(PROVIDER_KEY_STORAGE[provider], normalizedKey);
}

export async function clearProviderApiKey(provider: AIProvider): Promise<void> {
  if (provider === "gemini") {
    await clearUserApiKey();
  } else {
    await AsyncStorage.removeItem(PROVIDER_KEY_STORAGE[provider]);
  }
  if ((await getActiveProvider()) === provider) {
    await setActiveProvider("gemini");
  }
}

export async function getActiveProvider(): Promise<AIProvider> {
  try {
    const provider = await AsyncStorage.getItem(KEYS.ACTIVE_PROVIDER);
    if (provider === "gemini" || provider === "openrouter") return provider;

    // Normalize removed or invalid provider values without deleting saved keys.
    if (provider !== null) {
      await AsyncStorage.setItem(KEYS.ACTIVE_PROVIDER, "gemini");
    }
  } catch {
    // A missing or unreadable preference keeps Gemini as the default.
  }
  return "gemini";
}

export async function setActiveProvider(provider: AIProvider): Promise<void> {
  await AsyncStorage.setItem(KEYS.ACTIVE_PROVIDER, provider);
}

export async function getProviderSettings(): Promise<ProviderSettings> {
  const [activeProvider, gemini, openrouter] = await Promise.all([
    getActiveProvider(),
    getProviderApiKey("gemini"),
    getProviderApiKey("openrouter"),
  ]);
  return {
    activeProvider,
    keys: { gemini, openrouter },
  };
}

export async function getMemoryVault(): Promise<MemoryVault> {
  try {
    const data = await AsyncStorage.getItem(KEYS.MEMORY_VAULT);
    if (data) {
      const profile = JSON.parse(data) as Partial<MemoryVault> | null;
      return {
        name: typeof profile?.name === "string" ? profile.name : "",
        birthday: typeof profile?.birthday === "string" ? profile.birthday : "",
        interests: typeof profile?.interests === "string" ? profile.interests : "",
        grade: typeof profile?.grade === "string" ? profile.grade : "",
      };
    }
    return { name: "", birthday: "", interests: "", grade: "" };
  } catch {
    return { name: "", birthday: "", interests: "", grade: "" };
  }
}

export async function saveMemoryVault(vault: MemoryVault): Promise<void> {
  await AsyncStorage.setItem(KEYS.MEMORY_VAULT, JSON.stringify(vault));
}

export { KEYS };
