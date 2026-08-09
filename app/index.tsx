import { Redirect } from 'expo-router';
import { useOnboardingStore } from '@/src/stores/onboardingStore';

export default function Index() {
  const completed = useOnboardingStore((state) => state.completed);
  if (completed) return <Redirect href={"/(tabs)/home" as any} />;
  return <Redirect href="/onboarding" />;
}
