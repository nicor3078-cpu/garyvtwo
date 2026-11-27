import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ActivityIndicator,
  Linking,
  Platform,
} from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { Colors, Spacing, BorderRadius, Fonts } from "@/constants/theme";
import {
  AIProvider,
  MemoryVault,
} from "@/lib/storage";
import { useGARYState } from "@/lib/gary-state";

const AI_STUDIO_URL = "https://aistudio.google.com/apikey";
const PROVIDER_DETAILS: Record<
  AIProvider,
  { title: string; description: string; linkText: string; keyUrl: string; placeholder: string; inputId: string; linkId: string; clearId: string }
> = {
  gemini: {
    title: "Sovereign Key",
    description: "Your personal Gemini API key gives you unlimited, private access to GARY. Without one, Gary is silent.",
    linkText: "Get your free key from Google AI Studio",
    keyUrl: AI_STUDIO_URL,
    placeholder: "Paste your Gemini API key...",
    inputId: "input-api-key",
    linkId: "button-ai-studio-link",
    clearId: "button-clear-api-key",
  },
  openrouter: {
    title: "OpenRouter",
    description: "Automatically routes to available free models for better availability.",
    linkText: "Get your OpenRouter API key",
    keyUrl: "https://openrouter.ai/keys",
    placeholder: "Paste your OpenRouter API key...",
    inputId: "input-openrouter-api-key",
    linkId: "button-openrouter-key-link",
    clearId: "button-clear-openrouter-key",
  },
};

type ProviderStatus = { kind: "valid" | "invalid"; message: string } | null;

function ProviderKeyBlock({
  provider,
  apiKey,
  saved,
  active,
  selected,
  status,
  onSelect,
  onChange,
  onClear,
}: {
  provider: AIProvider;
  apiKey: string;
  saved: boolean;
  active: boolean;
  selected: boolean;
  status: ProviderStatus;
  onSelect: () => void;
  onChange: (value: string) => void;
  onClear: () => void;
}) {
  const theme = Colors.dark;
  const details = PROVIDER_DETAILS[provider];
  const maskedKey = saved && apiKey
    ? `${apiKey.slice(0, 8)}${"*".repeat(20)}${apiKey.slice(-4)}`
    : null;
  const inputBorderColor = status?.kind === "valid"
    ? theme.success
    : status?.kind === "invalid"
      ? theme.error
      : theme.border;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Feather name="key" size={15} color={theme.accent} />
        <Text style={[styles.sectionTitle, { color: theme.accent, fontFamily: Fonts.monoBold }]}>
          {details.title}
        </Text>
        <Pressable
          onPress={onSelect}
          style={({ pressed }) => [styles.providerSelect, { opacity: pressed ? 0.6 : 1 }]}
          accessibilityRole="radio"
          accessibilityState={{ selected }}
          testID={`button-select-${provider}`}
        >
          <Feather
            name={selected ? "check-circle" : "circle"}
            size={13}
            color={selected ? theme.accent : theme.textSecondary}
          />
          <Text style={[styles.providerSelectText, { color: selected ? theme.accent : theme.textSecondary, fontFamily: Fonts.mono }]}>
            {active ? "active" : selected ? "selected" : "use"}
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.sectionDesc, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
        {details.description}
      </Text>

      <Pressable
        onPress={() => Linking.openURL(details.keyUrl)}
        style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.6 : 1 }]}
        testID={details.linkId}
      >
        <Feather name="external-link" size={13} color={theme.accent} />
        <Text style={[styles.linkText, { color: theme.accent, fontFamily: Fonts.mono }]}>
          {details.linkText}
        </Text>
      </Pressable>

      {saved && maskedKey ? (
        <View
          style={[
            styles.savedKeyRow,
            {
              backgroundColor: "rgba(0, 212, 170, 0.06)",
              borderColor: theme.success,
            },
          ]}
        >
          <Feather name="check-circle" size={13} color={theme.success} />
          <Text style={[styles.maskedKey, { color: theme.text, fontFamily: Fonts.mono }]} numberOfLines={1}>
            {maskedKey}
          </Text>
          <Pressable
            onPress={onClear}
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${details.title} API key`}
            testID={details.clearId}
          >
            <Feather name="trash-2" size={13} color={theme.error} />
          </Pressable>
        </View>
      ) : null}

      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: theme.backgroundSecondary,
            color: theme.text,
            borderColor: inputBorderColor,
            fontFamily: Fonts.mono,
          },
        ]}
        placeholder={details.placeholder}
        placeholderTextColor={theme.textSecondary}
        value={apiKey}
        onChangeText={onChange}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        testID={details.inputId}
      />

      {status ? (
        <Text style={[styles.statusText, { color: status.kind === "valid" ? theme.success : theme.error, fontFamily: Fonts.mono }]}>
          {status.message}
        </Text>
      ) : null}
    </View>
  );
}

export default function SettingsScreen() {
  const theme = Colors.dark;
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const {
    isReady,
    providerSettings,
    memoryVault,
    validateAndSaveProviderKey,
    clearProviderKey,
    saveMemoryProfile,
  } = useGARYState();

  const [providerKeys, setProviderKeys] = useState<Record<AIProvider, string>>({
    gemini: "",
    openrouter: "",
  });
  const [savedProviders, setSavedProviders] = useState<Record<AIProvider, boolean>>({
    gemini: false,
    openrouter: false,
  });
  const [activeProvider, setActiveProviderState] = useState<AIProvider>("gemini");
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>("gemini");
  const [providerStatuses, setProviderStatuses] = useState<Record<AIProvider, ProviderStatus>>({
    gemini: null,
    openrouter: null,
  });
  const [isValidating, setIsValidating] = useState(false);

  const [memory, setMemory] = useState<MemoryVault>({
    name: "",
    birthday: "",
    interests: "",
    grade: "",
  });
  const [isSavingMemory, setIsSavingMemory] = useState(false);
  const [memorySaved, setMemorySaved] = useState(false);
  const [memorySaveError, setMemorySaveError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!isReady) return;
      setProviderKeys({
        gemini: providerSettings.keys.gemini || "",
        openrouter: providerSettings.keys.openrouter || "",
      });
      setSavedProviders({
        gemini: !!providerSettings.keys.gemini,
        openrouter: !!providerSettings.keys.openrouter,
      });
      setActiveProviderState(providerSettings.activeProvider);
      setSelectedProvider(providerSettings.activeProvider);
      setProviderStatuses({ gemini: null, openrouter: null });
      setMemory(memoryVault);
    }, [isReady, providerSettings, memoryVault])
  );

  const handleSaveProviderKey = async () => {
    const provider = selectedProvider;
    const key = providerKeys[provider].trim();
    if (!key) {
      setProviderStatuses((statuses) => ({
        ...statuses,
        [provider]: { kind: "invalid", message: "Enter an API key before validating." },
      }));
      return;
    }

    setIsValidating(true);
    setProviderStatuses((statuses) => ({ ...statuses, [provider]: null }));
    try {
      await validateAndSaveProviderKey(provider, key);
      setSavedProviders((saved) => ({ ...saved, [provider]: true }));
      setActiveProviderState(provider);
      setProviderStatuses((statuses) => ({
        ...statuses,
        [provider]: { kind: "valid", message: "Key verified and saved. This provider is active." },
      }));
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      setProviderStatuses((statuses) => ({
        ...statuses,
        [provider]: {
          kind: "invalid",
          message: error instanceof Error ? error.message : "Could not validate this key.",
        },
      }));
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } finally {
      setIsValidating(false);
    }
  };

  const handleClearProviderKey = async (provider: AIProvider) => {
    const nextSettings = await clearProviderKey(provider);
    setProviderKeys((keys) => ({ ...keys, [provider]: "" }));
    setSavedProviders((saved) => ({ ...saved, [provider]: false }));
    setProviderStatuses((statuses) => ({ ...statuses, [provider]: null }));
    setActiveProviderState(nextSettings.activeProvider);
    setSelectedProvider(nextSettings.activeProvider);
  };

  const handleSaveMemory = async () => {
    setIsSavingMemory(true);
    setMemorySaveError(null);
    try {
      await saveMemoryProfile(memory);
      setMemorySaved(true);
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setTimeout(() => setMemorySaved(false), 2500);
    } catch {
      setMemorySaveError("Could not save your profile. Please try again.");
    } finally {
      setIsSavingMemory(false);
    }
  };

  const handleProviderKeyChange = (provider: AIProvider, value: string) => {
    setProviderKeys((keys) => ({ ...keys, [provider]: value }));
    setSelectedProvider(provider);
    setProviderStatuses((statuses) => ({ ...statuses, [provider]: null }));
  };

  return (
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing.xl,
        },
      ]}
    >
      <ProviderKeyBlock
        provider="gemini"
        apiKey={providerKeys.gemini}
        saved={savedProviders.gemini}
        active={activeProvider === "gemini"}
        selected={selectedProvider === "gemini"}
        status={providerStatuses.gemini}
        onSelect={() => setSelectedProvider("gemini")}
        onChange={(value) => handleProviderKeyChange("gemini", value)}
        onClear={() => handleClearProviderKey("gemini")}
      />

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Feather name="shuffle" size={15} color={theme.accent} />
          <Text style={[styles.sectionTitle, { color: theme.accent, fontFamily: Fonts.monoBold }]}>
            Alternative provider
          </Text>
        </View>
        <ProviderKeyBlock
          provider="openrouter"
          apiKey={providerKeys.openrouter}
          saved={savedProviders.openrouter}
          active={activeProvider === "openrouter"}
          selected={selectedProvider === "openrouter"}
          status={providerStatuses.openrouter}
          onSelect={() => setSelectedProvider("openrouter")}
          onChange={(value) => handleProviderKeyChange("openrouter", value)}
          onClear={() => handleClearProviderKey("openrouter")}
        />
      </View>

      <Pressable
        onPress={handleSaveProviderKey}
        disabled={isValidating}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor:
              providerKeys[selectedProvider].trim() && !isValidating
                ? theme.accent
                : theme.backgroundTertiary,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
        testID="button-validate-save-provider"
      >
        {isValidating ? (
          <ActivityIndicator size="small" color={theme.backgroundRoot} />
        ) : (
          <>
            <Feather
              name="check"
              size={15}
              color={providerKeys[selectedProvider].trim() ? theme.buttonText : theme.textSecondary}
            />
            <Text
              style={[
                styles.buttonText,
                {
                  color:
                    providerKeys[selectedProvider].trim()
                      ? theme.buttonText
                      : theme.textSecondary,
                  fontFamily: Fonts.monoBold,
                },
              ]}
            >
              Validate + Save
            </Text>
          </>
        )}
      </Pressable>
      <Text style={[styles.sectionDesc, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
        Select a saved provider to activate it, or enter a key and validate it to switch.
      </Text>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      {/* ── MEMORY VAULT ─────────────────────────── */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Feather name="user" size={15} color={theme.accent} />
          <Text style={[styles.sectionTitle, { color: theme.accent, fontFamily: Fonts.monoBold }]}>
            Memory Vault
          </Text>
        </View>
        <Text style={[styles.sectionDesc, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
          Tell Gary who you are. He'll personalize every explanation to match your level, interests, and life.
        </Text>

        <Text style={[styles.label, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
          your name
        </Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: theme.backgroundSecondary,
              color: theme.text,
              borderColor: theme.border,
              fontFamily: Fonts.mono,
            },
          ]}
          placeholder="e.g. Alex"
          placeholderTextColor={theme.textSecondary}
          value={memory.name}
          onChangeText={(t) => setMemory((m) => ({ ...m, name: t }))}
          testID="input-name"
        />

        <Text style={[styles.label, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
          grade / level
        </Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: theme.backgroundSecondary,
              color: theme.text,
              borderColor: theme.border,
              fontFamily: Fonts.mono,
            },
          ]}
          placeholder="e.g. Grade 10, University Year 2, Self-taught"
          placeholderTextColor={theme.textSecondary}
          value={memory.grade}
          onChangeText={(t) => setMemory((m) => ({ ...m, grade: t }))}
          testID="input-grade"
        />

        <Text style={[styles.label, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
          birthday (optional)
        </Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: theme.backgroundSecondary,
              color: theme.text,
              borderColor: theme.border,
              fontFamily: Fonts.mono,
            },
          ]}
          placeholder="e.g. March 15"
          placeholderTextColor={theme.textSecondary}
          value={memory.birthday}
          onChangeText={(t) => setMemory((m) => ({ ...m, birthday: t }))}
          testID="input-birthday"
        />

        <Text style={[styles.label, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
          interests & hobbies
        </Text>
        <TextInput
          style={[
            styles.input,
            styles.multilineInput,
            {
              backgroundColor: theme.backgroundSecondary,
              color: theme.text,
              borderColor: theme.border,
              fontFamily: Fonts.mono,
            },
          ]}
          placeholder="e.g. basketball, gaming, music production..."
          placeholderTextColor={theme.textSecondary}
          value={memory.interests}
          onChangeText={(t) => setMemory((m) => ({ ...m, interests: t }))}
          multiline
          numberOfLines={3}
          testID="input-interests"
        />

        {memorySaveError ? (
          <Text style={[styles.statusText, { color: theme.error, fontFamily: Fonts.mono }]}>
            {memorySaveError}
          </Text>
        ) : null}

        <Pressable
          onPress={handleSaveMemory}
          disabled={isSavingMemory}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: memorySaved ? theme.success : theme.accent,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
          testID="button-save-memory"
        >
          {isSavingMemory ? (
            <ActivityIndicator size="small" color={theme.backgroundRoot} />
          ) : (
            <>
              <Feather
                name={memorySaved ? "check" : "save"}
                size={15}
                color={theme.buttonText}
              />
              <Text
                style={[
                  styles.buttonText,
                  { color: theme.buttonText, fontFamily: Fonts.monoBold },
                ]}
              >
                {memorySaved ? "saved to vault" : "save to memory vault"}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      {/* ── ABOUT ────────────────────────────────── */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Feather name="terminal" size={15} color={theme.textSecondary} />
          <Text
            style={[
              styles.sectionTitle,
              { color: theme.textSecondary, fontFamily: Fonts.monoBold },
            ]}
          >
            About Gary
          </Text>
        </View>
        <Text style={[styles.aboutText, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
          GARY is an elite polymath mentor powered by the Feynman Technique. Every answer ends with a Dad's Summary, Reflexion Questions, and a Book Recommendation.
        </Text>
        <Text style={[styles.aboutText, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
          Gemini keeps its existing dynamic model configuration. Alternative providers use the selected model route.
        </Text>
      </View>
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  section: {
    gap: Spacing.md,
  },
  providerSelect: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginLeft: "auto",
    paddingVertical: Spacing.xs,
  },
  providerSelectText: {
    fontSize: 11,
    textTransform: "uppercase",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  sectionTitle: {
    fontSize: 13,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  sectionDesc: {
    fontSize: 13,
    lineHeight: 21,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  linkText: {
    fontSize: 13,
    textDecorationLine: "underline",
  },
  label: {
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: -Spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    fontSize: 13,
    minHeight: 46,
  },
  multilineInput: {
    minHeight: 80,
    textAlignVertical: "top",
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    height: 46,
    borderRadius: BorderRadius.xs,
  },
  buttonText: {
    fontSize: 13,
  },
  savedKeyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: BorderRadius.xs,
    padding: Spacing.md,
  },
  maskedKey: {
    flex: 1,
    fontSize: 12,
  },
  statusText: {
    fontSize: 12,
    marginTop: -Spacing.xs,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.xl,
    opacity: 0.3,
  },
  aboutText: {
    fontSize: 13,
    lineHeight: 21,
  },
  backgroundTertiary: {},
});
