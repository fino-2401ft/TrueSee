import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { ChatThreadScreen } from '../../../src/presentation/ChatThreadScreen';

export default function MessengerThreadRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!id || typeof id !== 'string') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text>Conversation not found</Text>
      </View>
    );
  }
  return <ChatThreadScreen conversationId={id} />;
}
