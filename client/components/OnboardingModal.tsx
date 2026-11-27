import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from "react-native";
import { Feather } from "@expo/vector-icons";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { BorderRadius, Colors, Fonts, Spacing } from "@/constants/theme";
import { useGARYState } from "@/lib/gary-state";
import { AIProvider, MemoryVault } from "@/lib/storage";

const PROVIDER_DETAILS: Record<
  AIProvider,
  { name: string; description: string; keyUrl: string; linkText: string; placeholder: string }
> = {
  gemini: {
    name: "Google Gemini",
    description: "Primary provider · default",
    keyUrl: "https://aistudio.google.com/apikey",
    linkText: "Get your free key from Google AI Studio",
    placeholder: "Paste your Gemini API key",
  },
  openrouter: {
    name: "OpenRouter",
    description: "Optional alternative provider",
    keyUrl: "https://openrouter.ai/keys",
    linkText: "Get your OpenRouter API key",
    placeholder: "Paste your OpenRouter API key",
  },
};

type Status = { kind: "error"; message: string } | null;

function ProviderLink({ href, label }: { href: string; label: string }) {
  const theme = Colors.dark;
  const linkStyle = {
    color: theme.accent,
    fontFamily: Fonts.mono,
    fontSize: 12,
    textDecorationLine: "underline",
  } as const;

  if (Platform.OS === "web") {
    return React.createElement(
      "a" as React.ElementType,
      {
        href,
        target: "_blank",
        rel: "noopener noreferrer",
        style: linkStyle,
      },
      label,
    );
  }

  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => {
        void Linking.openURL(href).catch(() => undefined);
      }}
      testID={`link-onboarding-${label.includes("OpenRouter") ? "openrouter" : "gemini"}`}
    >
      <Text style={linkStyle}>{label}</Text>
    </Pressable>
  );
}

function ProviderOption({
  provider,
  apiKey,
  saved,
  selected,
  status,
  onSelect,
  onChange,
}: {
  provider: AIProvider;
  apiKey: string;
  saved: boolean;
  selected: boolean;
  status: Status;
  onSelect: () => void;
  onChange: (value: string) => void;
}) {
  const theme = Colors.dark;
  const details = PROVIDER_DETAILS[provider];

  return (
    <View
      style={[
        styles.providerBlock,
        {
          borderColor: selected ? theme.accent : theme.border,
          backgroundColor: selected ? theme.accentGlow : theme.backgroundSecondary,
        },
      ]}
    >
      <View style={styles.providerHeader}>
        <View style={styles.providerTitleRow}>
          <Feather name="key" size={14} color={theme.accent} />
          <Text style={[styles.providerTitle, { color: theme.text, fontFamily: Fonts.monoBold }]}>
            {details.name}
          </Text>
        </View>
        <Pressable
          onPress={onSelect}
          accessibilityRole="radio"
          accessibilityState={{ selected }}
          style={styles.selectProvider}
          testID={`button-onboarding-select-${provider}`}
        >
          <Feather
            name={selected ? "check-circle" : "circle"}
            size={16}
            color={selected ? theme.accent : theme.textSecondary}
          />
          <Text
            style={[
              styles.selectText,
              { color: selected ? theme.accent : theme.textSecondary, fontFamily: Fonts.mono },
            ]}
          >
            {selected ? "selected" : "use"}
          </Text>
        </Pressable>
      </View>
      <Text style={[styles.providerDescription, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
        {details.description}
      </Text>
      <ProviderLink href={details.keyUrl} label={details.linkText} />
      {saved ? (
        <View style={[styles.savedLabel, { borderColor: theme.success }]}>
          <Feather name="check-circle" size={12} color={theme.success} />
          <Text style={[styles.savedText, { color: theme.success, fontFamily: Fonts.mono }]}>
            A key is already saved
          </Text>
        </View>
      ) : null}
      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: theme.backgroundRoot,
            borderColor: status ? theme.error : theme.border,
            color: theme.text,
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
        accessibilityLabel={`${details.name} API key`}
        testID={`input-onboarding-${provider}-api-key`}
      />
      {status ? (
        <Text style={[styles.errorText, { color: theme.error, fontFamily: Fonts.mono }]}>
          {status.message}
        </Text>
      ) : null}
    </View>
  );
}

function ApiKeyStep() {
  const theme = Colors.dark;
  const {
    providerSettings,
    validateAndSaveProviderKey,
  } = useGARYState();
  const [keys, setKeys] = useState<Record<AIProvider, string>>({
    gemini: providerSettings.keys.gemini || "",
    openrouter: providerSettings.keys.openrouter || "",
  });
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>(
    providerSettings.activeProvider,
  );
  const [statuses, setStatuses] = useState<Record<AIProvider, Status>>({
    gemini: null,
    openrouter: null,
  });
  const [isSaving, setIsSaving] = useState(false);

  const saveKey = async () => {
    const key = keys[selectedProvider].trim();
    if (!key) {
      setStatuses((current) => ({
        ...current,
        [selectedProvider]: { kind: "error", message: "Enter an API key before validating." },
      }));
      return;
    }

    setIsSaving(true);
    setStatuses((current) => ({ ...current, [selectedProvider]: null }));
    try {
      await validateAndSaveProviderKey(selectedProvider, key);
    } catch (error) {
      setStatuses((current) => ({
        ...current,
        [selectedProvider]: {
          kind: "error",
          message: error instanceof Error ? error.message : "Could not validate this key.",
        },
      }));
    } finally {
      setIsSaving(false);
    }
  };

  const hasSelectedKey = Boolean(keys[selectedProvider].trim());

  return (
    <>
      <View style={styles.headingRow}>
        <View style={[styles.stepBadge, { backgroundColor: theme.accentGlow }]}>
          <Text style={[styles.stepBadgeText, { color: theme.accent, fontFamily: Fonts.monoBold }]}>
            01
          </Text>
        </View>
        <Text style={[styles.modalTitle, { color: theme.text, fontFamily: Fonts.monoBold }]}>
          No API key detected.
        </Text>
      </View>
      <Text style={[styles.bodyText, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
        Generate a free key, paste it into either provider below, then select it and choose Validate + Save.
      </Text>

      <ProviderOption
        provider="gemini"
        apiKey={keys.gemini}
        saved={!!providerSettings.keys.gemini}
        selected={selectedProvider === "gemini"}
        status={statuses.gemini}
        onSelect={() => setSelectedProvider("gemini")}
        onChange={(value) => {
          setKeys((current) => ({ ...current, gemini: value }));
          setSelectedProvider("gemini");
          setStatuses((current) => ({ ...current, gemini: null }));
        }}
      />

      <View style={styles.alternativeHeading}>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <Text style={[styles.alternativeLabel, { color: theme.textSecondary, fontFamily: Fonts.monoBold }]}>
          OPTIONAL ALTERNATIVE
        </Text>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
      </View>

      <ProviderOption
        provider="openrouter"
        apiKey={keys.openrouter}
        saved={!!providerSettings.keys.openrouter}
        selected={selectedProvider === "openrouter"}
        status={statuses.openrouter}
        onSelect={() => setSelectedProvider("openrouter")}
        onChange={(value) => {
          setKeys((current) => ({ ...current, openrouter: value }));
          setSelectedProvider("openrouter");
          setStatuses((current) => ({ ...current, openrouter: null }));
        }}
      />

      <Pressable
        onPress={() => void saveKey()}
        disabled={isSaving}
        style={({ pressed }) => [
          styles.primaryButton,
          {
            backgroundColor: hasSelectedKey && !isSaving ? theme.accent : theme.backgroundTertiary,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
        testID="button-onboarding-validate-save"
      >
        {isSaving ? (
          <ActivityIndicator size="small" color={theme.backgroundRoot} />
        ) : (
          <>
            <Feather
              name="check"
              size={15}
              color={hasSelectedKey ? theme.buttonText : theme.textSecondary}
            />
            <Text
              style={[
                styles.primaryButtonText,
                {
                  color: hasSelectedKey ? theme.buttonText : theme.textSecondary,
                  fontFamily: Fonts.monoBold,
                },
              ]}
            >
              Validate + Save
            </Text>
          </>
        )}
      </Pressable>
    </>
  );
}

function ProfileField({
  label,
  value,
  placeholder,
  onChangeText,
  multiline = false,
  testID,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  testID: string;
}) {
  const theme = Colors.dark;
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
        {label}
      </Text>
      <TextInput
        style={[
          styles.input,
          multiline && styles.multilineInput,
          {
            backgroundColor: theme.backgroundRoot,
            borderColor: theme.border,
            color: theme.text,
            fontFamily: Fonts.mono,
          },
        ]}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        numberOfLines={multiline ? 3 : 1}
        autoCapitalize="sentences"
        testID={testID}
      />
    </View>
  );
}

function MemoryVaultStep() {
  const theme = Colors.dark;
  const { memoryVault, saveMemoryProfile } = useGARYState();
  const [profile, setProfile] = useState<MemoryVault>(memoryVault);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (field: keyof MemoryVault, value: string) => {
    setProfile((current) => ({ ...current, [field]: value }));
    setError(null);
  };

  const saveProfile = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await saveMemoryProfile(profile);
    } catch {
      setError("Could not save your profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <View style={styles.headingRow}>
        <View style={[styles.stepBadge, { backgroundColor: theme.accentGlow }]}>
          <Text style={[styles.stepBadgeText, { color: theme.accent, fontFamily: Fonts.monoBold }]}>
            02
          </Text>
        </View>
        <Text style={[styles.modalTitle, { color: theme.text, fontFamily: Fonts.monoBold }]}>
          Set up your Memory Vault
        </Text>
      </View>
      <Text style={[styles.bodyText, { color: theme.textSecondary, fontFamily: Fonts.mono }]}>
        Personalize GARY’s explanations. You can leave fields blank and update them later in Settings.
      </Text>
      <ProfileField
        label="Your Name"
        value={profile.name}
        placeholder="Name"
        onChangeText={(value) => update("name", value)}
        testID="input-onboarding-name"
      />
      <ProfileField
        label="Grade / Level"
        value={profile.grade}
        placeholder="e.g. Grade 10, university, self-taught"
        onChangeText={(value) => update("grade", value)}
        testID="input-onboarding-grade"
      />
      <ProfileField
        label="Birthday (Optional)"
        value={profile.birthday}
        placeholder="e.g. March 15"
        onChangeText={(value) => update("birthday", value)}
        testID="input-onboarding-birthday"
      />
      <ProfileField
        label="Interests & Hobbies"
        value={profile.interests}
        placeholder="e.g. basketball, music, coding"
        onChangeText={(value) => update("interests", value)}
        multiline
        testID="input-onboarding-interests"
      />
      {error ? (
        <Text style={[styles.errorText, { color: theme.error, fontFamily: Fonts.mono }]}>
          {error}
        </Text>
      ) : null}
      <Pressable
        onPress={() => void saveProfile()}
        disabled={isSaving}
        style={({ pressed }) => [
          styles.primaryButton,
          { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 },
        ]}
        testID="button-onboarding-save-memory"
      >
        {isSaving ? (
          <ActivityIndicator size="small" color={theme.backgroundRoot} />
        ) : (
          <>
            <Feather name="save" size={15} color={theme.buttonText} />
            <Text style={[styles.primaryButtonText, { color: theme.buttonText, fontFamily: Fonts.monoBold }]}>
              Save to Memory Vault
            </Text>
          </>
        )}
      </Pressable>
    </>
  );
}

export default function OnboardingModal() {
  const theme = Colors.dark;
  const { isReady, onboardingStep } = useGARYState();
  const scrollStyle: ViewStyle =
    Platform.OS === "web"
      ? ({ maxHeight: "90vh", overflowY: "auto" } as unknown as ViewStyle)
      : { maxHeight: "90%" };

  return (
    <Modal
      visible={isReady && onboardingStep !== null}
      transparent
      animationType="fade"
      onRequestClose={() => undefined}
      statusBarTranslucent
    >
      <View style={[styles.backdrop, { backgroundColor: "rgba(0, 0, 0, 0.78)" }]}>
        <KeyboardAwareScrollViewCompat
          style={[styles.modalScroll, scrollStyle]}
          contentContainerStyle={styles.modalScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.backgroundDefault, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalBrandRow}>
              <Feather name="cpu" size={15} color={theme.accent} />
              <Text style={[styles.brandLabel, { color: theme.accent, fontFamily: Fonts.monoBold }]}>
                GARY · SETUP
              </Text>
            </View>
            {onboardingStep === "memoryVault" ? <MemoryVaultStep /> : <ApiKeyStep />}
          </View>
        </KeyboardAwareScrollViewCompat>
      </View>
    </Modal>
  );
}

const styles = {
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xl,
  },
  modalScroll: {
    width: "100%",
    flexGrow: 0,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
  },
  modalCard: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  modalBrandRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  brandLabel: {
    fontSize: 11,
    letterSpacing: 1.1,
  },
  headingRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: Spacing.md,
  },
  stepBadge: {
    width: 34,
    height: 34,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderRadius: BorderRadius.full,
  },
  stepBadgeText: {
    fontSize: 11,
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    lineHeight: 25,
  },
  bodyText: {
    fontSize: 12,
    lineHeight: 19,
  },
  providerBlock: {
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
  },
  providerHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: Spacing.sm,
  },
  providerTitleRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: Spacing.sm,
  },
  providerTitle: {
    fontSize: 13,
  },
  selectProvider: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  selectText: {
    fontSize: 10,
    textTransform: "uppercase" as const,
  },
  providerDescription: {
    fontSize: 11,
    lineHeight: 17,
  },
  savedLabel: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    alignSelf: "flex-start" as const,
    gap: Spacing.xs,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  savedText: {
    fontSize: 10,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 12,
  },
  errorText: {
    fontSize: 11,
    lineHeight: 16,
  },
  alternativeHeading: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: Spacing.sm,
    marginVertical: Spacing.xs,
  },
  divider: {
    height: 1,
    flex: 1,
  },
  alternativeLabel: {
    fontSize: 9,
    letterSpacing: 0.8,
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: BorderRadius.xs,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginTop: Spacing.xs,
  },
  primaryButtonText: {
    fontSize: 12,
  },
  fieldGroup: {
    gap: Spacing.xs,
  },
  fieldLabel: {
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
  },
  multilineInput: {
    minHeight: 76,
    textAlignVertical: "top" as const,
  },
} satisfies Record<string, ViewStyle | object>;
