import { expect, test } from "bun:test";
import { policyOf } from "../scripts/policy.ts";

test("lets in the scripts written in the page and no other", () => {
    const policy = policyOf('<script>go()</script><script type="module" src="/a.js"></script>', { isFramed: true });

    // Worked out with `openssl dgst -sha256 -binary | base64`.
    expect(policy).toContain("script-src 'self' 'sha256-5KYv+PUboo5h+0+YAtGRPbwv5d/QxzHslP4YGnUaxRw='; ");
    expect(policy).not.toContain("script-src 'self' 'unsafe");
});

test("keeps Studio out of every other website", () => {
    const policy = policyOf("", { connect: ["https://roux.test"], isFramed: false });

    expect(policy).toContain("connect-src 'self' https://roux.test;");
    expect(policy).toEndWith("frame-ancestors 'none'");
});
