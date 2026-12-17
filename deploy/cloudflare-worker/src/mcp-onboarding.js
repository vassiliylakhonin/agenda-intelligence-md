// First-call guidance contains only server-published examples, not rejected input.
// The first runnable check validates shape; it never evaluates, pays, or uses a trial.
const READINESS = "com.agenda/readiness";
const VALIDATE = "validate_input";
const requestHeaders = () => ({
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
  "MCP-Protocol-Version": "2025-11-25"
});

export function mcpShapeCheck(tool, endpoint, authentication) {
  const input = tool?._meta?.[READINESS]?.example_arguments;
  if (tool?.name === VALIDATE || !input || typeof input !== "object" || Array.isArray(input)) return null;
  return {
    endpoint, method: "POST", headers: requestHeaders(),
    body: { jsonrpc: "2.0", id: "first-shape-check", method: "tools/call",
      params: { name: VALIDATE, arguments: { tool: tool.name, input } } },
    expected: { valid: true, evaluation_performed: false, payment_required: false, attempt_consumed: false, authorization_granted: false },
    authentication,
    example_is_synthetic: true,
    automatic_retry: false,
    automatic_payment: false
  };
}

export function withMcpFirstShapeCheck(tool, endpoint, authentication) {
  const check = mcpShapeCheck(tool, endpoint, authentication);
  if (!check) return tool;
  const readiness = tool._meta[READINESS];
  return {
    ...tool,
    description: tool.description + ` Set params.name to "${tool.name}" and put the input object inside params.arguments. The synthetic first_shape_check only validates input shape; it does not evaluate or consume a trial. Use your own authorized evidence for an evaluation.`,
    inputSchema: { ...tool.inputSchema, examples: [readiness.example_arguments] },
    _meta: { ...tool._meta, [READINESS]: { ...readiness,
      argument_location: "params.arguments", first_shape_check: check } }
  };
}

export function mcpCallRecovery(endpoint, tools, tool) {
  const names = tools.map(({name}) => name);
  const readiness = tool?._meta?.[READINESS];
  return {
    argument_location: "params.arguments",
    available_tools: names,
    ...(tool ? { tool: tool.name, required_argument_keys: readiness?.required_arguments || [] } : {}),
    discovery_request: { endpoint, method: "POST", headers: requestHeaders(),
      body: { jsonrpc: "2.0", id: "discover-tools", method: "tools/list" } },
    ...(readiness?.first_shape_check ? { first_shape_check: readiness.first_shape_check } : {}),
    automatic_retry: false,
    automatic_payment: false,
    instruction: "Copy an exact published name into params.name and its inputs into params.arguments. Keep your original evidence. If available, first_shape_check uses only synthetic data for validation; it is not an evaluation or permission to act."
  };
}
