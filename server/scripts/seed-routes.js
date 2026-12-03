import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { supabase } from "../src/supabaseClient.js";

const DATA_PATH = fileURLToPath(new URL("./seed-routes.json", import.meta.url));
const MAX_STEPS = 15;

function isPlaceholder(entry) {
  return (
    typeof entry?.title === "string" &&
    /^REPLACE ME\b/i.test(entry.title.trim())
  );
}

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function validateEntry(entry, index, transportTypes) {
  const errors = [];
  const label = `Entry ${index + 1}`;
  const requiredText = (value, field) => {
    if (typeof value !== "string" || !value.trim()) {
      errors.push(`${label}: ${field} is required`);
      return "";
    }
    return value.trim();
  };

  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return { errors: [`${label}: expected an object`] };
  }

  const author_username = requiredText(entry.author_username, "author_username");
  const title = requiredText(entry.title, "title");
  const origin_name = requiredText(entry.origin_name, "origin_name");
  const destination_name = requiredText(entry.destination_name, "destination_name");

  if (typeof entry.notes !== "string") {
    errors.push(`${label}: notes must be a string`);
  }
  if (!isDate(entry.verified_on)) {
    errors.push(`${label}: verified_on must be a real date in YYYY-MM-DD format`);
  }
  if (
    !Array.isArray(entry.steps) ||
    entry.steps.length < 1 ||
    entry.steps.length > MAX_STEPS
  ) {
    errors.push(`${label}: steps must contain between 1 and ${MAX_STEPS} items`);
    return { errors };
  }

  const steps = [];
  for (const [stepIndex, step] of entry.steps.entries()) {
    const stepLabel = `${label}, step ${stepIndex + 1}`;
    if (!step || typeof step !== "object" || Array.isArray(step)) {
      errors.push(`${stepLabel}: expected an object`);
      continue;
    }

    const vehicle =
      typeof step.vehicle === "string" ? step.vehicle.trim() : "";
    const matchingTypes = transportTypes.get(vehicle.toLowerCase()) || [];
    if (!vehicle) {
      errors.push(`${stepLabel}: vehicle is required`);
    } else if (matchingTypes.length === 0) {
      errors.push(`${stepLabel}: "${vehicle}" is not an active transport type`);
    } else if (matchingTypes.length > 1) {
      errors.push(`${stepLabel}: "${vehicle}" matches multiple active transport types`);
    }

    const board_at = requiredText(step.board_at, `${stepLabel} board_at`);
    const alight_at = requiredText(step.alight_at, `${stepLabel} alight_at`);
    if (
      typeof step.fare !== "number" ||
      !Number.isFinite(step.fare) ||
      step.fare < 0 ||
      step.fare > 100000
    ) {
      errors.push(`${stepLabel}: fare must be a number from 0 to 100000`);
    }
    if (
      typeof step.minutes !== "number" ||
      !Number.isSafeInteger(step.minutes) ||
      step.minutes < 0 ||
      step.minutes > 1440
    ) {
      errors.push(`${stepLabel}: minutes must be a whole number from 0 to 1440`);
    }
    for (const field of ["landmark", "instructions"]) {
      if (step[field] !== undefined && step[field] !== null && typeof step[field] !== "string") {
        errors.push(`${stepLabel}: ${field} must be a string`);
      }
    }

    steps.push({
      vehicle,
      transport_type_id: matchingTypes[0]?.id,
      board_at,
      alight_at,
      fare: step.fare,
      minutes: step.minutes,
      landmark: typeof step.landmark === "string" ? step.landmark.trim() || null : null,
      instructions:
        typeof step.instructions === "string"
          ? step.instructions.trim() || null
          : null,
    });
  }

  return {
    errors,
    entry: {
      author_username,
      title,
      origin_name,
      destination_name,
      notes: typeof entry.notes === "string" ? entry.notes.trim() : "",
      verified_on: entry.verified_on,
      steps,
    },
  };
}

function failValidation(errors) {
  console.error("Seed validation failed; no routes were inserted:");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
}

async function loadSeedEntries() {
  const contents = await readFile(DATA_PATH, "utf8");
  const entries = JSON.parse(contents);
  if (!Array.isArray(entries)) {
    throw new Error("seed-routes.json must contain a JSON array");
  }
  return entries;
}

async function loadTransportTypes() {
  const { data, error } = await supabase
    .from("transport_types")
    .select("id, name")
    .eq("is_active", true);
  if (error) throw new Error("Could not load active transport types");

  const types = new Map();
  for (const type of data || []) {
    const key = type.name.trim().toLowerCase();
    types.set(key, [...(types.get(key) || []), type]);
  }
  return types;
}

async function loadAuthors(entries) {
  const usernames = [
    ...new Set(entries.map((entry) => entry.author_username).filter(Boolean)),
  ];
  if (usernames.length === 0) return new Map();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username")
    .in("username", usernames);
  if (error) throw new Error("Could not load author profiles");
  return new Map((data || []).map((profile) => [profile.username, profile]));
}

async function routeAlreadyExists(authorId, title) {
  const { data, error } = await supabase
    .from("routes")
    .select("id")
    .eq("author_id", authorId)
    .eq("title", title)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Could not check for an existing route");
  return Boolean(data);
}

function buildRouteNotes(entry) {
  const verificationNote =
    `Personally verified by the developer on ${entry.verified_on}.`;
  return entry.notes
    ? `${verificationNote}\n\n${entry.notes}`
    : verificationNote;
}

async function insertRoute(plan) {
  const { entry, author } = plan;
  const routeSteps = entry.steps.map((step, index) => ({
    step_order: index + 1,
    transport_type_id: step.transport_type_id,
    board_at: step.board_at,
    alight_at: step.alight_at,
    fare: step.fare,
    minutes: step.minutes,
    landmark: step.landmark,
    instructions: step.instructions,
    source: "user",
    confidence: null,
  }));
  const totalFare = routeSteps.reduce((total, step) => total + step.fare, 0);
  const totalMinutes = routeSteps.reduce((total, step) => total + step.minutes, 0);

  const { data: route, error } = await supabase
    .from("routes")
    .insert({
      author_id: author.id,
      title: entry.title,
      origin_name: entry.origin_name,
      destination_name: entry.destination_name,
      notes: buildRouteNotes(entry),
      source: "community",
      total_fare: totalFare,
      total_minutes: totalMinutes,
    })
    .select("id")
    .single();
  if (error) throw new Error("Could not insert a route");

  const { error: stepsError } = await supabase
    .from("route_steps")
    .insert(routeSteps.map((step) => ({ ...step, route_id: route.id })));
  if (stepsError) {
    const { error: rollbackError } = await supabase
      .from("routes")
      .delete()
      .eq("id", route.id);
    const rollbackMessage = rollbackError
      ? ` Route cleanup also failed: ${rollbackError.message}`
      : "";
    throw new Error(
      `Could not insert steps for "${entry.title}": ${stepsError.message}.${rollbackMessage}`
    );
  }

  return route.id;
}

async function rollbackRoutes(routeIds) {
  const failures = [];
  for (const id of routeIds.reverse()) {
    const { error } = await supabase.from("routes").delete().eq("id", id);
    if (error) failures.push(id);
  }
  return failures;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--dry-run")) {
    throw new Error("Supported option: --dry-run");
  }
  const dryRun = args.includes("--dry-run");
  const entries = await loadSeedEntries();
  const placeholders = entries.filter(isPlaceholder);
  const candidates = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => !isPlaceholder(entry));

  const transportTypes = await loadTransportTypes();
  const validation = candidates.map(({ entry, index }) => ({
    ...validateEntry(entry, index, transportTypes),
    index,
  }));
  const validationErrors = validation.flatMap((result) => result.errors);
  const validEntries = validation
    .filter((result) => result.entry)
    .map(({ entry, index }) => ({ entry, index }));

  const authors = await loadAuthors(validEntries.map(({ entry }) => entry));
  for (const { entry, index } of validEntries) {
    const author = authors.get(entry.author_username);
    if (!author) {
      validationErrors.push(
        `Entry ${index + 1}: no profile found for username "${entry.author_username}"`
      );
    }
  }

  if (validationErrors.length) {
    failValidation(validationErrors);
    return;
  }

  const plans = [];
  const skippedDuplicates = [];
  const seen = new Set();
  for (const { entry } of validEntries) {
    const author = authors.get(entry.author_username);
    const key = `${author.id}\u0000${entry.title}`;
    if (seen.has(key) || (await routeAlreadyExists(author.id, entry.title))) {
      skippedDuplicates.push(`${entry.author_username}: ${entry.title}`);
      seen.add(key);
      continue;
    }
    seen.add(key);
    plans.push({ entry, author });
  }

  console.log(`Placeholders skipped: ${placeholders.length}`);
  console.log(`Existing or repeated routes skipped: ${skippedDuplicates.length}`);
  for (const duplicate of skippedDuplicates) {
    console.log(`  Skipped: ${duplicate}`);
  }

  if (dryRun) {
    console.log(`Dry run: ${plans.length} route(s) would be inserted.`);
    for (const { entry } of plans) {
      console.log(
        `  Would insert: ${entry.author_username} — ${entry.title} (${entry.steps.length} step(s))`
      );
    }
    return;
  }

  const insertedIds = [];
  try {
    for (const plan of plans) {
      insertedIds.push(await insertRoute(plan));
      console.log(`Inserted: ${plan.entry.author_username} — ${plan.entry.title}`);
    }
  } catch (error) {
    const rollbackFailures = await rollbackRoutes(insertedIds);
    console.error("Seed failed during route insertion");
    if (rollbackFailures.length) {
      console.error("Some routes inserted earlier in this run could not be rolled back:");
      for (const failure of rollbackFailures) console.error(`- ${failure}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`Seed complete: ${insertedIds.length} route(s) inserted.`);
}

main().catch((error) => {
  console.error("Seed failed before route insertion completed");
  process.exitCode = 1;
});
