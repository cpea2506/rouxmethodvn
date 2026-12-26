const BLOCKED_NAMES: [reason: string, name: RegExp][] = [
    ["lessons live in the database", /^(src\/)?content\//],
    [
        "a file for secrets",
        /(^|\/)([\w-]*\.env(rc|[.-].+)?|\.dev\.vars.*|\.npmrc|id_(rsa|ed25519|ecdsa).*|(credentials|service[_-]?account).*\.json)$/i,
    ],
    ["a key or certificate", /\.(pem|key|p12|pfx|jks|keystore)$/i],
    ["a database, log or recording", /\.(sqlite3?|db|sql\.gz|log|har|dump|bak)(-\w+)?$/i],
    ["a copy of a database", /^(?!migrations\/).*\.sql$/i],
    ["an archive, which hides what is in it", /\.(zip|7z|rar|tgz|gz)$/i],
];

/** Files without text, which nobody can look through for secrets. Only these kinds are known to be harmless. */
const PICTURE = /\.(png|webp|jpe?g|ico|woff2)$/i;

/** Names of what gives access, also inside a longer name such as `apiToken`. */
const SECRET = "(api[_-]?key|secret|token|password|passwd|deploy[_-]?hook)";

const BLOCKED_TEXT: [reason: string, text: RegExp][] = [
    ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
    [
        "an access token",
        /\b((gh[pousr]_|github_pat_|glpat-|xox[abprs]-|sk-|AKIA|AIza|cf(ut|at|k)_)[\w-]{16,}|npm_[a-z\d]{30,})/i,
    ],
    ["a sign-in token", /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\./],
    ["a sign-in token", /\bBearer\s+(?=\S*\d)[\w+/.=~-]{16,}/i],
    ["a password or key", new RegExp(`${SECRET}\\w*["']?\\s*[:=]\\s*["'\`][\\w+/.=:-]{16,}["'\`]`, "i")],
    // Settings and shell files need no quotes. Names in code rarely hold a digit.
    [
        "a password or key",
        new RegExp(`^[\\s-]*(export\\s+)?[\\w-]*${SECRET}[\\w-]*\\s*[:=]\\s*(?=\\S*\\d)[\\w+/.=:-]{16,}\\s*$`, "i"),
    ],
    ["a setting of Studio", /\bSTUDIO_(ACCOUNT|DATABASE|TEAM|AUDIENCE)["']?\s*[:=]\s*["']?[\w.-]{8,}/],
    ["a deploy hook, which anyone could call", /deploy_hooks\/[\w-]{8,}/],
];

/** Biggest file that belongs in the repository. */
export const MAX_SIZE = 1_000_000;

export const unsafeName = (name: string): string | undefined =>
    BLOCKED_NAMES.find(([, pattern]) => pattern.test(name))?.[0];

export const isPicture = (name: string): boolean => PICTURE.test(name);

/** Returns what a line gives away, without repeating it. */
export const unsafeText = (line: string): string | undefined =>
    BLOCKED_TEXT.find(([, pattern]) => pattern.test(line))?.[0];
