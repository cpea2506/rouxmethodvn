// Made-up lessons for the tests and for people without access to the database.
import { SETTING_NAMES, type Settings } from "../../src/lib/content/settings.ts";
import { LOOKS, type CubeFields, type Look } from "../../src/lib/content/types.ts";
import type { Localized } from "../../src/lib/types.ts";
import type { CubeBlock, LessonBlock, Words } from "../../src/studio/lessons.ts";
import { checked } from "../../src/studio/server/rules.ts";
import { checkedSetting } from "../../src/studio/server/settings.ts";
import type { Picture, PublishedLesson, PublishedSetting } from "./published.ts";

const CREATED = "2026-01-01 00:00:00";
const PICTURE = "sample.png";
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export const samplePictures: Picture[] = [{ file: PICTURE, bytes: Buffer.from(PIXEL, "base64") }];

const words = (vi: string, en: string | null = null): Words => ({
    vi: [{ text: vi }],
    en: en === null ? null : [{ text: en }],
});

const heading = (id: string, vi: string, en: string | null = null): LessonBlock => ({
    type: "heading",
    level: 2,
    id,
    ...words(vi, en),
});

const paragraph = (vi: string, en: string | null = null, look: Look | null = null): LessonBlock => ({
    type: "paragraph",
    look,
    ...words(vi, en),
});

const cube = (id: string, fields: CubeFields): CubeBlock => ({ type: "cube", id, fields, enTitle: "", enAlgs: null });

/** Edges of the top layer, which are of no interest while the corners are solved. */
const TOP_EDGES = "UF UR UB UL FU RU BU LU";

const grid = (...cubes: CubeBlock[]): LessonBlock => ({ type: "grid", cubes });

const intro = (name: string): LessonBlock[] => [
    paragraph(`Bài mẫu về ${name}.`, `A sample lesson about ${name}.`),
    heading("vi-du", "Ví dụ", "Example"),
];

/** One of every block, so the tests and the editor meet them all. */
const everyBlock: LessonBlock[] = [
    ...intro("mọi loại nội dung"),
    ...LOOKS.map((look) => paragraph(`1. Đoạn kiểu ${look}`, `1. A ${look} paragraph`, look)),
    {
        type: "paragraph",
        look: null,
        vi: [
            { text: "Chữ " },
            { text: "đậm", bold: true },
            { text: ", " },
            { text: "nghiêng", italic: true },
            { text: ", " },
            { text: "có màu", color: "purple" },
            { text: " và " },
            { text: "liên kết", href: "/fb/ghep-canh" },
        ],
        en: null,
    },
    { type: "list", ordered: false, start: 1, items: [words("Một", "One"), words("Hai")] },
    {
        type: "list",
        ordered: true,
        start: 3,
        items: [{ ...words("Ba", "Three"), children: { ordered: false, items: [words("Bên trong", "Inside")] } }],
    },
    { type: "image", file: PICTURE, alt: { vi: "Ảnh mẫu", en: "Sample picture" }, size: "small" },
    { type: "embed", src: "https://www.youtube-nocookie.com/embed/aaaaaaaaaaa", openUrl: "" },
    { type: "embed", src: "https://cubegrass.appspot.com/block_trainer/", openUrl: "" },
    { type: "paragraph", look: "note", color: "teal", ...words("Ghi chú có màu", "A coloured note") },
    grid(cube("fb-khoi-vuong-c1", { alg: "R U R'" }), cube("fb-khoi-vuong-c2", { alg: "F' U F" })),
    grid(cube("fb-khoi-vuong-c4", { size: "4", alg: "Rr U2 r' Uw2", hide: "UFr" })),
    grid(cube("fb-khoi-vuong-c3", { title: "Hàng mới", alg: "*r U r' | M' U2 M", hide: "UFR" })),
];

const LESSONS: [path: string, vi: string, en: string, blocks: LessonBlock[]][] = [
    ["tongquan", "Tổng quan", "Overview", intro("Roux")],
    ["fb", "FB", "FB", [...intro("FB"), grid(cube("fb-c1", { alg: "L U L'" }))]],
    ["fb/khoi-vuong", "Khối vuông", "Square", everyBlock],
    [
        "fb/ghep-canh",
        "Ghép cạnh",
        "Pairing",
        [...intro("ghép cạnh"), grid(cube("fb-ghep-canh-c1", { alg: "U R U'" })), paragraph("Hết.")],
    ],
    ["sb", "SB", "SB", [...intro("SB"), grid(cube("sb-c1", { alg: "R U R'" }))]],
    ["cmll", "CMLL", "CMLL", intro("CMLL")],
    [
        "cmll/all-cmll",
        "Tổng hợp CMLL",
        "All CMLL",
        [
            heading("t", "T"),
            grid(cube("cmll-all-cmll-f1", { alg: "R U R' U' R' F R F'", hide: TOP_EDGES })),
            heading("s", "S"),
            grid(cube("cmll-all-cmll-f2", { alg: "R U R' U R U2 R'", hide: TOP_EDGES })),
        ],
    ],
    ["lse", "LSE", "LSE", [...intro("LSE"), grid(cube("lse-c1", { alg: "M' U M'" }))]],
    ["oh", "OH", "OH", intro("OH")],
    ["nangcao", "Nâng cao", "Advanced", intro("Advanced")],
];

export const sampleLessons: PublishedLesson[] = LESSONS.map(([path, vi, en, blocks], i) => ({
    path,
    revision: i + 1,
    created: CREATED,
    content: checked(path, { title: { vi, en }, banner: { vi: "", en: "" }, blocks }),
}));

const both = (vi: string, en = ""): Localized<string> => ({ vi, en });

const SETTINGS: Settings = {
    home: {
        kicker: both("Trang mẫu", "Sample site"),
        title: both("Phương pháp mẫu", "Sample method"),
        lead: both("Lời giới thiệu mẫu.", "A sample introduction."),
        buttons: [
            { label: both("Học", "Learn"), href: "/tongquan" },
            { label: both("Công thức", "Algorithms"), href: "/cmll/all-cmll" },
        ],
        solve: {
            scramble: "R U R' U'",
            inspection: "",
            stages: [
                { name: "Một", alg: "U R" },
                { name: "Hai", alg: "U' R'" },
            ],
            caption: both("Lời giải mẫu.", "A sample solve."),
        },
        steps: {
            title: both("Các bước", "Steps"),
            lead: both("Mỗi bước một khối.", "One cube for each step."),
            items: [
                { name: "First Block", short: "FB", href: "/fb", cube: { alg: "L U L'" }, text: both("Khối trái.") },
                { name: "LSE", short: "LSE", href: "/lse", cube: { alg: "M' U M" }, text: both("Sáu cạnh cuối.") },
            ],
        },
        paths: {
            title: both("Bắt đầu", "Start"),
            items: [
                { title: both("Người mới", "New"), text: both("Đọc trước.", "Read first."), href: "/tongquan#vi-du" },
            ],
        },
        more: { title: both("Đọc thêm", "More"), items: [{ label: both("Luyện tập", "Practice"), href: "/practice" }] },
    },
    contact: {
        kicker: both("Những người mẫu", "Sample people"),
        title: both("Liên hệ", "Contact"),
        lead: both("Trang liên hệ mẫu.", "A sample contact page."),
        people: [{ name: "Người Mẫu", initials: "NM", role: both("Viết bài.", "Writes."), color: "red" }],
        thanks: { title: both("Cảm ơn", "Thanks"), text: both("Cảm ơn mọi người.", "Thanks to everyone.") },
    },
    practice: {
        title: both("Luyện tập", "Practice"),
        lead: both("Chọn nhóm đúng.", "Choose the right group."),
        sets: [{ source: "cmll/all-cmll", groups: ["T", "S"] }],
        count: both("trường hợp", "cases"),
    },
    site: {
        name: "Roux Method Sample",
        description: "Trang mẫu để thử mã nguồn.",
        footer: both("Nội dung mẫu.", "Sample content."),
        note: both("Không có gì thật ở đây.", "Nothing here is real."),
        archive: { label: both("Xem bản lưu trữ", "View the archive"), href: "https://example.com/" },
        repository: "https://example.com/code",
    },
};

export const sampleSettings: PublishedSetting[] = SETTING_NAMES.map((path, i) => ({
    path,
    revision: LESSONS.length + i + 1,
    content: checkedSetting(path, { ...SETTINGS[path] }),
}));
