import { expect, it } from "vitest";
import { money } from "./service";
it("formats rupees", () => expect(money("123456.50")).toBe("₹1,23,456.5"));
