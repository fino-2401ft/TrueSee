/** `Alert.alert` shows nothing in the browser, so this uses its own dialogs. */
export function confirmDelete(
  title: string,
  message: string,
): Promise<boolean> {
  return Promise.resolve(window.confirm(`${title}\n\n${message}`));
}

export function showNotice(title: string, message: string): void {
  window.alert(`${title}\n\n${message}`);
}
