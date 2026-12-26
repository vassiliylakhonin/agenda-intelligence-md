# Client setup — one skill, existing Agenda plugin

The canonical skill is the `skills/agent-evidence-assurance/` folder in the
existing Agenda Intelligence repository. Do not duplicate the skill or add a
new MCP backend. The full plugin already declares Agent Plugins 1.0
(`plugin.json` and `mcp.json`) and includes Claude and Codex compatibility
manifests. Installation from source is opt-in and is not a public marketplace
approval.

Prefer the **skill-only** option for users who want offline review guidance
without adding any MCP server: copy the complete skill directory, including
its references and script, from a reviewed checkout. Choose one documented
workspace skill location for the intended client; do not add duplicates.
In repositories which already have a same-name skill, inspect it rather
than overwrite it.

| Client | Skill-only workspace location | Existing plugin path |
| --- | --- | --- |
| Claude Code | `.claude/skills/agent-evidence-assurance/` | Existing Agenda plugin: `/plugin marketplace add vassiliylakhonin/agenda-intelligence-md`, then `/plugin install agenda-intelligence@agenda-intelligence` |
| Codex | `.agents/skills/agent-evidence-assurance/` | Existing root Agent Plugins manifest and Codex overlay; see the documented local plugin setup |
| GitHub Copilot (compatible CLI / IDE surfaces) | `.github/skills/agent-evidence-assurance/` | Existing root Agent Plugins 1.0 manifest; use supported client-specific install instructions |
| Google Antigravity | `.agents/skills/agent-evidence-assurance/` | Existing plugin root follows Agent Plugins 1.0, which Antigravity supports. Validate first with `agy plugin validate <checkout>` before optionally installing |

The current GitHub CLI also supports `gh skill install` for compatible clients. Use its [install manual](https://cli.github.com/manual/gh_skill_install) to select a reviewed source/ref and agent.

Restart or reload client skills as documented. Invoke the skill by name if
the client doesn't automatically select it. Try a fictional prompt such as:
"Use Agent Evidence Assurance to review an x402 payment with a confirmed
receipt and missing result; explain what evidence is needed before recovery,
without executing anything."

Legacy Gemini CLI has supported Agent Skills in `.gemini/skills/`, but is
moving to Google Antigravity; prefer Antigravity for new setup. These are
developer-client instructions, not a claim that the Gemini, Claude, ChatGPT
or Copilot consumer chat has installed or indexed this skill.

When approved, the existing full plugin can start its local Agenda MCP
server using the declared `uvx` command. Initial installation may need
network to obtain packages; the evidence checks used by this skill run
offline after setup. The full plugin contains other tools, and optional
model-backed analysis has a different contract. Do not enable broad tool
approvals or set model credentials to run the evidence replay. The skill
does not require remote servers.

Current documented formats:
- [Agent Skills specification](https://agentskills.io/specification)
- [Claude Code skills](https://code.claude.com/docs/en/skills)
- [Codex plugin packages](https://developers.openai.com/plugins/build/plugins)
- [Copilot Agent Plugins format](https://docs.github.com/en/copilot/reference/plugin-and-marketplace-reference)
- [Copilot skills](https://docs.github.com/en/copilot/concepts/customizations/agent-skills)
- [Antigravity plugin format](https://antigravity.google/docs/build-plugins/)
- [Antigravity skills](https://antigravity.google/docs/skills/)
- [Gemini CLI transition](https://geminicli.com/)

Schema/fixture validation is distinct from a live cross-client integration
test. This source change does not register an official marketplace entry.
