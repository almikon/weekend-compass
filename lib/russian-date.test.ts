import { expect, it } from "vitest";
import { displayDate, parseDate, parseTime } from "./russian-date";

it("converts Russian dates without changing the calendar day", () => {
  expect(displayDate("2027-01-03")).toBe("03.01.2027");
  expect(parseDate("03.01.2027")).toBe("2027-01-03");
  expect(parseDate("29022028")).toBe("2028-02-29");
  for (const bad of ["29.02.2027", "03/01/2027", "03.012027", "31.04.2027", ""]) expect(parseDate(bad)).toBe("");
});

it("normalizes numeric input and rejects invalid 24-hour times", () => {
  expect(parseTime("0000")).toBe("00:00");
  expect(parseTime("9:05")).toBe("09:05");
  expect(parseTime("2359")).toBe("23:59");
  for (const bad of ["24:00", "15:60", "9:5", "9 PM", ""]) expect(parseTime(bad)).toBe("");
});
