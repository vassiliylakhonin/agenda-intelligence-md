export function publishedSnapshotFixture(generated_at_utc = new Date().toISOString(), firstName = "EXAMPLE LISTED NAME") {
  return {
    schema_version: "sanctions-name-index-compact.v1",
    generated_at_utc,
    summary: { source_count: 4, name_count: 4 },
    src: [
      ["US OFAC", "SDN"],
      ["US OFAC", "Consolidated non-SDN"],
      ["European Union", "EU consolidated financial sanctions"],
      ["United Kingdom FCDO", "UK Sanctions List"]
    ],
    entries: [[firstName, 0], ["EXAMPLE CONSOLIDATED RECORD", 1], ["EXAMPLE EU RECORD", 2], ["EXAMPLE UK RECORD", 3]]
  };
}
