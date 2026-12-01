import { describe, expect, it } from "vitest";
import { formatAmount, parseAmount, scaleQuantity, servingsFactor } from "./scaling";

describe("parseAmount", () => {
  it.each([
    ["2", 2],
    ["1.5", 1.5],
    ["1,5", 1.5],
    ["1/2", 0.5],
    ["1 1/2", 1.5],
    ["½", 0.5],
    ["1½", 1.5],
    ["2 ¾", 2.75],
  ])("parses %s", (input, expected) => {
    expect(parseAmount(input)).toBeCloseTo(expected);
  });

  it.each(["", "לפי הטעם", "קורט", "1/0", "abc"])("returns null for %s", (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe("formatAmount", () => {
  it.each([
    [4, "4"],
    [0.5, "½"],
    [1.25, "1¼"],
    [0.3333333, "⅓"],
    [2.4, "2.4"],
    [1.999, "2"],
    [37.5, "37.5"],
  ])("formats %s as %s", (input, expected) => {
    expect(formatAmount(input)).toBe(expected);
  });
});

describe("scaleQuantity – servings change (4 → 8 doubles every amount)", () => {
  const factor = servingsFactor(4, 8);

  it("doubles 2 cups to 4 cups", () => expect(scaleQuantity("2", factor)).toBe("4"));
  it("doubles 1 tablespoon to 2", () => expect(scaleQuantity("1", factor)).toBe("2"));
  it("doubles fractions", () => expect(scaleQuantity("1/2", factor)).toBe("1"));
  it("doubles unicode fractions", () => expect(scaleQuantity("¾", factor)).toBe("1½"));
  it("doubles ranges", () => expect(scaleQuantity("2-3", factor)).toBe("4–6"));
  it("leaves free text untouched", () => expect(scaleQuantity("לפי הטעם", factor)).toBe("לפי הטעם"));
  it("leaves empty quantity untouched", () => expect(scaleQuantity("", factor)).toBe(""));
});

describe("scaleQuantity – halving and odd factors", () => {
  it("halves 1 cup to ½", () => expect(scaleQuantity("1", servingsFactor(4, 2))).toBe("½"));
  it("scales 3 eggs from 6 to 4 servings", () => expect(scaleQuantity("3", servingsFactor(6, 4))).toBe("2"));
  it("scales 200 grams by 1.5", () => expect(scaleQuantity("200", servingsFactor(4, 6))).toBe("300"));
  it("is identity at factor 1", () => expect(scaleQuantity("1 1/2", 1)).toBe("1 1/2"));
});

describe("servingsFactor", () => {
  it("is 1 when the original servings are unknown", () => expect(servingsFactor(null, 8)).toBe(1));
  it("is 1 for an invalid target", () => expect(servingsFactor(4, 0)).toBe(1));
  it("computes the ratio", () => expect(servingsFactor(4, 8)).toBe(2));
});
