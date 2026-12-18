"use strict";
const { reviewShipment } = require("./engine.mjs");
module.exports = { reviewShipment };
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: node review.cjs packet.json");
    const packet = JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8"));
    const result = reviewShipment(packet);
    console.log(JSON.stringify(result, null, 2));
    if (!result.shortlist.length) process.exitCode = 2;
  } catch (err) {
    console.error("Invalid input: " + err.message);
    process.exitCode = 1;
  }
}
