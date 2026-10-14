export const PRESET_HEADER_COLORS = [
  // Soft / Pastel Tones (Row 1)
  "#b9ddd1", // Mint / Sage
  "#bdd1ee", // Soft Blue / Sky
  "#dccbed", // Lavender / Violet
  "#ecd6b3", // Peach / Apricot
  "#eac8c2", // Coral / Rose
  "#c9d8b5", // Pistachio / Olive
  "#f6e594", // Lemon / Sunlight
  "#cbd5ce", // Slate Grey / Mineral

  // Vibrant / Modern Midtones (Row 2 & 3)
  "#7ec499", // Spring Emerald
  "#5ea9df", // Vibrant Azure
  "#9b7ce6", // Amethyst Purple
  "#f39b6f", // Sunset Orange
  "#ea7a8f", // Berry Pink
  "#4dc9c0", // Tropical Teal
  "#e6c35c", // Goldenrod
  "#a5b4fc", // Periwinkle Blue

  // Deep / Dark / High-Contrast Tones (Row 3 & 4)
  "#2d5a49", // Deep Forest
  "#2b4c7e", // Classic Navy
  "#5e3a7a", // Royal Plum
  "#8c3e2e", // Terracotta Rust
  "#1b5357", // Deep Pine
  "#34495e", // Midnight Slate
  "#614051", // Dark Mulberry
  "#142320", // Obsidian Charcoal
] as const;

export type PresetHeaderColor = (typeof PRESET_HEADER_COLORS)[number];

/**
 * Get a single random header color from the curated palette
 */
export function getRandomHeaderColor(): string {
  const index = Math.floor(Math.random() * PRESET_HEADER_COLORS.length);
  return PRESET_HEADER_COLORS[index];
}

/**
 * Assigns randomized, well-distributed distinct colors to a list of tables.
 * Shuffles the palette so adjacent tables are unlikely to share the same color.
 */
export function generateRandomizedTableColors(tableKeys: string[]): Record<string, string> {
  const shuffled = [...PRESET_HEADER_COLORS].sort(() => Math.random() - 0.5);
  const colorMap: Record<string, string> = {};

  tableKeys.forEach((key, index) => {
    colorMap[key] = shuffled[index % shuffled.length];
  });

  return colorMap;
}
