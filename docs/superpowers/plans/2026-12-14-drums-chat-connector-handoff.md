# Drums chat connector (v1.1): closing note, 2026-12-14

- Built, tested, reviewed and merged to main. Design: [docs/modules/drums.md](../../modules/drums.md#chat-connector-v11).
- Production needs `npx supabase functions deploy mcp --remote=pnsgmaraqepkoizpsaeg --no-verify-jwt --yes` after the final-review fixes. No database change since migration 0011.
- Once that's deployed, the worktree `.worktrees/drums-mcp` and branch `drums-mcp` can be removed.
- Deferred items are under "Small known issues" in the drums doc.
