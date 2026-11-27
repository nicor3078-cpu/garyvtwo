import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { NavigatorScreenParams } from "@react-navigation/native";

import MainTabNavigator from "@/navigation/MainTabNavigator";
import TopicDetailScreen from "@/screens/TopicDetailScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { Message } from "@/components/ChatBubble";
import type { MainTabParamList } from "@/navigation/MainTabNavigator";

interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
}

export type RootStackParamList = {
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  TopicDetail: { conversation: Conversation };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Main"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="TopicDetail"
        component={TopicDetailScreen}
        options={({ route }) => ({
          title:
            route.params.conversation.title.slice(0, 28) +
            (route.params.conversation.title.length > 28 ? "..." : ""),
        })}
      />
    </Stack.Navigator>
  );
}
