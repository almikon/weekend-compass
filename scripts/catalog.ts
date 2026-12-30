import { ZodError } from "zod";
import { audit, CatalogError, digest, importCatalog, loadCatalog, stats } from "../lib/catalog/catalog";
import { closeDatabase, getDatabase } from "../lib/storage/client";

async function main() {
  const [, , command, root = "catalog", ...extra] = process.argv;
  if (extra.length || root.startsWith("-")) throw new CatalogError("Expected one catalog directory");
  const catalog = await loadCatalog(root);
  switch (command) {
    case "validate": return { version: digest(catalog), destinations: catalog.destinations.length };
    case "stats": return stats(catalog);
    case "audit": return audit(catalog);
    case "import":
      if (!process.env.DATABASE_URL) throw new CatalogError("DATABASE_URL is required");
      return importCatalog(getDatabase(), catalog);
    default: throw new CatalogError("Expected validate, stats, audit or import");
  }
}

main().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
  if (error instanceof ZodError) {
    for (const issue of error.issues) {
      console.error(issue.path.join("."), issue.code === "custom" ? issue.message : issue.code);
    }
  } else {
    console.error(error instanceof CatalogError ? error.message : "Catalog operation failed. Check directories and database migrations.");
  }
  process.exitCode = 1;
}).finally(closeDatabase);
