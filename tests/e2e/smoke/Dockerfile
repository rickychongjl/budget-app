# The smoke test runner: Playwright's browsers plus ffmpeg, so nothing is installed on the host.
# Keep the tag in step with @playwright/test in tests/e2e/package.json.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /repo/tests/e2e
