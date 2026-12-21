# Protected review branch experiment

Disposable synthetic repository. Do not add secrets, production code or self-hosted runners.

Run `node --test test.mjs` to check the tree validator. The manually dispatched publisher on protected main uses GitHub App workload federation with the public client ID in `SANDBOX_CLIENT_ID`. It accepts a single child of main on `codex/work-317` that adds only a small regular `candidate.txt`. It never checks out the worker branch.

A successful run creates a fresh review branch, tests that the App cannot update or delete it, and opens a draft. The optional hold waits for an independent change to the worker branch after the review branch is frozen. The PR marker never executes candidate code. Close all test drafts without merging.
