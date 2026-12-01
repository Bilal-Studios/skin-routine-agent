import { loadCatalogue } from "./catalogue/load.ts";
import { profileSkin } from "./profile/profile-skin.ts";
import { buildRoutine } from "./routine/build-routine.ts";
import { checkRoutine } from "./rules/index.ts";
import type { Product } from "./schemas/product.ts";
import {
  BuildRoutineInput,
  BuildRoutineOutput,
  CheckRoutineInput,
  CheckRoutineOutput,
  ProfileSkinInput,
  ProfileSkinOutput,
  SearchProductsInput,
  SearchProductsOutput,
} from "./schemas/tools.ts";
import { searchProducts } from "./search/search-products.ts";

// The four tools as the MCP server will call them: unknown input in, validated output out.
// Each one parses its input and its output with the zod schemas, so a contract bug fails
// loudly here instead of reaching a client. The catalogue defaults to the committed snapshot.

const defaultProducts = (): readonly Product[] => loadCatalogue().products;

export function profileSkinTool(input: unknown): ProfileSkinOutput {
  return ProfileSkinOutput.parse(profileSkin(ProfileSkinInput.parse(input)));
}

export function searchProductsTool(
  input: unknown,
  catalogue: readonly Product[] = defaultProducts(),
): SearchProductsOutput {
  return SearchProductsOutput.parse(searchProducts(SearchProductsInput.parse(input), catalogue));
}

export function buildRoutineTool(
  input: unknown,
  catalogue: readonly Product[] = defaultProducts(),
): BuildRoutineOutput {
  return BuildRoutineOutput.parse(buildRoutine(BuildRoutineInput.parse(input), catalogue));
}

export function checkRoutineTool(
  input: unknown,
  catalogue: readonly Product[] = defaultProducts(),
): CheckRoutineOutput {
  const { routine, profile } = CheckRoutineInput.parse(input);
  const violations = checkRoutine(routine, profile, catalogue);
  return CheckRoutineOutput.parse({ ok: violations.length === 0, violations });
}
