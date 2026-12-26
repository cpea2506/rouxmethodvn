import { expect, test } from "bun:test";
import { readMarks, toggledMark } from "../src/lib/reader-marks.ts";

test.each([null, "", "{", "null", "7", '{"a":1}'])("reads %p as no marks", (saved) => {
    expect(readMarks(saved).size).toBe(0);
});

test("keeps the names and drops the rest of an old value", () => {
    expect([...readMarks('["a", 1, null, "b", "a"]')]).toEqual(["a", "b"]);
});

test("marks a case and takes the mark away again", () => {
    const marked = toggledMark(readMarks('["a"]'), "b");

    expect(marked).toBe('["a","b"]');
    expect(toggledMark(readMarks(marked), "a")).toBe('["b"]');
});
