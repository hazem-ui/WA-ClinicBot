/**
 * Loads the complete clinic-data directory through one shared entry point.
 * Parsed and validated configuration is cached in memory after the first successful load.
 * No caller should read individual clinic JSON files directly.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { ClinicData } from "./knowledge.types.js";
import { validateClinicData } from "./knowledge.validation.js";

const clinicDataDirectory = fileURLToPath(new URL("../../clinic-data/", import.meta.url));
let cachedClinicData: ClinicData | undefined;
let loadingClinicData: Promise<ClinicData> | undefined;

async function readJsonFile(fileName: string): Promise<unknown> {
  const filePath = `${clinicDataDirectory}${fileName}`;
  let content: string;

  try {
    content = await readFile(filePath, "utf8");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to read clinic data file "${fileName}": ${detail}`);
  }

  try {
    return JSON.parse(content) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON in clinic data file "${fileName}": ${detail}`);
  }
}

async function readClinicData(): Promise<ClinicData> {
  const [clinic, branches, doctors, services, pricing, insurance, policies, faq, safety] = await Promise.all([
    readJsonFile("clinic.json"),
    readJsonFile("branches.json"),
    readJsonFile("doctors.json"),
    readJsonFile("services.json"),
    readJsonFile("pricing.json"),
    readJsonFile("insurance.json"),
    readJsonFile("policies.json"),
    readJsonFile("faq.json"),
    readJsonFile("safety.json")
  ]);

  const data = { clinic, branches, doctors, services, pricing, insurance, policies, faq, safety } as ClinicData;
  validateClinicData(data);
  return data;
}

/** Loads clinic data once and returns the cached object on subsequent calls. */
export async function loadClinicData(): Promise<ClinicData> {
  if (cachedClinicData) return cachedClinicData;
  if (!loadingClinicData) {
    loadingClinicData = readClinicData()
      .then((data) => {
        cachedClinicData = data;
        return data;
      })
      .catch((error: unknown) => {
        loadingClinicData = undefined;
        throw error;
      });
  }
  return loadingClinicData;
}

/** Returns the loaded cache and instructs callers to load it first when absent. */
export function getClinicData(): ClinicData {
  if (!cachedClinicData) throw new Error("Clinic data has not been loaded. Call loadClinicData() first.");
  return cachedClinicData;
}
