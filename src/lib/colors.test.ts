import test from "node:test";
import assert from "node:assert/strict";
import { PRESET_HEADER_COLORS, getRandomHeaderColor, generateRandomizedTableColors } from "./colors";

test("PRESET_HEADER_COLORS has at least 24 colors", () => {
  assert.ok(PRESET_HEADER_COLORS.length >= 24, "Palette should contain at least 24 colors");
  for (const color of PRESET_HEADER_COLORS) {
    assert.match(color, /^#[0-9a-fA-F]{6}$/, `${color} should be a valid hex color string`);
  }
});

test("getRandomHeaderColor returns a valid color from PRESET_HEADER_COLORS", () => {
  const color = getRandomHeaderColor();
  assert.ok(PRESET_HEADER_COLORS.includes(color as any));
});

test("generateRandomizedTableColors assigns colors to all tables", () => {
  const tableNames = ["users", "orders", "products", "order_items", "customers", "logs"];
  const colorMap = generateRandomizedTableColors(tableNames);

  for (const name of tableNames) {
    assert.ok(colorMap[name], `Should have assigned a color for ${name}`);
    assert.ok(PRESET_HEADER_COLORS.includes(colorMap[name] as any));
  }
});
