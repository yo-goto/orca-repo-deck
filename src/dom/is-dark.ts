export const isDark = (): boolean => {
  const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g);
  if (!rgb) return matchMedia('(prefers-color-scheme: dark)').matches;
  const [r = 0, g = 0, b = 0] = rgb.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
};
