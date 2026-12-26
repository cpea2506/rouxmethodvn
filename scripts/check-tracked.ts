// Stops secrets and lessons from entering the repository, which anyone can read.
import { MAX_SIZE, isPicture, unsafeName, unsafeText } from "./unsafe.ts";

/** Asks Git about the files as they would be committed, which can differ from those on disk. */
function git(...args: string[]): string {
    const { stdout, stderr, exitCode } = Bun.spawnSync(["git", "-c", "core.quotepath=off", ...args], {
        maxBuffer: 200_000_000,
    });

    // Searching ends with 1 when nothing matches.
    if (exitCode === null || exitCode > 1) {
        throw new Error(stderr.toString());
    }

    return stdout.toString();
}

const problems: string[] = [];
// Git takes text in some encodings, such as UTF-16, for binary and would search past it.
const readable = new Set(git("grep", "--cached", "-I", "-l", "-z", "-e", "").split("\0"));

for (const row of git("ls-files", "-z", "--format=%(objectsize) %(path)").split("\0").filter(Boolean)) {
    const at = row.indexOf(" ");
    const name = row.slice(at + 1);
    const size = Number(row.slice(0, at));

    const reason =
        unsafeName(name) ??
        (size > MAX_SIZE ? "larger than 1 MB" : undefined) ??
        (size && !readable.has(name) && !isPicture(name) ? "not readable as text" : undefined);

    if (reason) {
        problems.push(`${name}: ${reason}`);
    }
}

// The lock file holds only names and checksums of public packages.
for (const row of git("grep", "--cached", "-I", "-n", "-z", "-e", "", "--", ".", ":!bun.lock").split("\n")) {
    const [name, line, ...text] = row.split("\0");
    const reason = unsafeText(text.join("\0"));

    if (reason) {
        problems.push(`${name}:${line}: ${reason}`);
    }
}

if (problems.length) {
    console.error(`These must not be committed:\n${problems.map((each) => `  ${each}`).join("\n")}`);
    process.exit(1);
}

console.log("No secrets or lessons are tracked");
