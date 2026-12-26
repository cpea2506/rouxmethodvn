# Security

Please report a problem in private, under **Security > Report a vulnerability** of this repository, and not
in an issue.

Useful to know:

- The public site is static and keeps nothing about its readers on a server. Marks and settings stay in the
  browser.
- Studio, the lesson editor, is the part worth attacking. It sits behind Cloudflare Access and checks each
  request again. [`docs/studio.md`](docs/studio.md) tells how.
- Only the newest version on `main` is looked after.
