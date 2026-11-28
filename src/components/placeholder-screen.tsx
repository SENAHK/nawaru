import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';

// Temporary body for routes that exist in the navigation but are not built yet.
export function PlaceholderScreen({ title }: { title: string; withHeader?: boolean }) {
  return (
    <Screen back title={title}>
      <EmptyState illustration="chalk" title={title} text="Not built yet." />
    </Screen>
  );
}
