/** Development-only read-only verification of Google Sheets authentication and expected dashboard worksheets. */
import { googleSheetsService } from "../google-sheets/index.js";

async function run(): Promise<void> {
  const worksheetNames = await googleSheetsService.listWorksheetNames();
  if (!worksheetNames.ok) {
    console.error(`Development-only Google Sheets smoke test failed: ${worksheetNames.error.code}.`);
    process.exitCode = 1;
    return;
  }

  console.log(`Development-only Google Sheets smoke test succeeded: ${worksheetNames.data.length} worksheet(s) listed.`);
}

void run().catch(() => {
  console.error("Development-only Google Sheets smoke test could not complete.");
  process.exitCode = 1;
});
