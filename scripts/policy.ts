/** Returns the rules on what a page may load, which stop a script that slipped into a lesson. */
export function policyOf(html: string, { connect = [], isFramed }: { connect?: string[]; isFramed: boolean }): string {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code = ""]) => {
        const hash = new Bun.CryptoHasher("sha256").update(code).digest("base64");

        return `'sha256-${hash}'`;
    });

    const rules = {
        "default-src": ["'self'"],
        "script-src": ["'self'", ...new Set(inline)],
        // Colours chosen for a lesson are written on its elements.
        "style-src": ["'self'", "'unsafe-inline'"],
        "img-src": ["'self'", "data:"],
        "connect-src": ["'self'", ...connect],
        "frame-src": ["https:"],
        "object-src": ["'none'"],
        "base-uri": ["'self'"],
        "form-action": ["'self'"],
        "frame-ancestors": [isFramed ? "'self'" : "'none'"],
    };

    return Object.entries(rules)
        .map(([name, sources]) => `${name} ${sources.join(" ")}`)
        .join("; ");
}
