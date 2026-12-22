# Disposable CI isolation test

No secrets or self-hosted runners. Never publish. The public prerelease source comes from glitchwerks/vscode-claude-workspaces at dbde80323f9877568a0495a3cb988c59886e2ae4 under MIT.

Run `node --test test.mjs` on main. Only the maintainer can dispatch the publisher on main. Supply a full SHA from codex/work-317 whose sole parent is the current prerelease/0.15.x target. Only package.json may differ, including untrusted npm scripts. The publisher uses workload federation and SANDBOX_CLIENT_ID. It inspects Git objects and never installs dependencies. Hold mode requires a target update and should fail before opening a draft.

Only the isolated PR runners should run candidate code. Close the publisher drafts unmerged. Keep Publish blocked and disable Actions after the experiment.