export function isNotificationPreferenceEnabled(value: unknown): boolean {
  return value == null || value === true;
}
