/** The policy used until an admin saves one. First matching rule wins; no match = deny. */
export const DEFAULT_POLICY_YAML = `# MCPGuard policy. Rules are checked top to bottom; the first match wins.
# If no rule matches, the call is denied.
#
# match.tool / match.client: glob, "*" = anything, "a|b" = either.
# match.args.<name>: glob on that argument; prefix "!" to match when it does NOT match.
# then: allow | deny | require_approval

default_rate_limit: { limit: 60, window_seconds: 60 }

rules:
  - id: email-outside-example
    match: { tool: "ops.send_email", args: { to: "!*@example.com" } }
    then: deny

  - id: readonly-bot-no-writes
    match: { client: "readonly-bot", tool: "*.create_*|*.delete_*" }
    then: deny

  - id: ops-need-approval
    match: { tool: "ops.*" }
    then: require_approval
    rate_limit: { limit: 10, window_seconds: 60 }

  - id: delete-note-needs-approval
    match: { tool: "notes.delete_note" }
    then: require_approval

  - id: allow-everything-else
    match: { tool: "*" }
    then: allow
`;
