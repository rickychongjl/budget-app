## Smoke test: tooling demo, not a smoke test of this PR

Commit: `see header` · Stack: a static page in Chromium · Agent: none (published by hand from the BGT-8 check)

This run shows the publishing tooling working end to end on the real repo: an annotated screenshot,
the recording as a GIF and an MP4, and the comment. It has no acceptance criteria to check, so its
result counts as a fail and the gate will not treat it as a passing smoke test.

### Not tested, and why

- Every criterion: this PR changes review tooling only; its node tests are the evidence.
