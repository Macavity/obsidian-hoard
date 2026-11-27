// eslint.config.mjs
import tsparser from "@typescript-eslint/parser";
import { defineConfig } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";
import { restrictedImportsOptions } from "eslint-plugin-obsidianmd/dist/lib/ruleOptions.js";
import globals from "globals";
import { existsSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import importX, { createNodeResolver } from "eslint-plugin-import-x";

const ARCH_DOC = "See docs/technical-framework.md.";

const NO_NEW_SERVICE = {
  selector: "NewExpression[callee.name=/(Manager|Service|Reader|Writer|Cache|Gateway)$/]",
  message: `Do not construct a Manager, Service, Reader, Writer, Cache or Gateway here: take it as a constructor dependency and let src/app wire it. ${ARCH_DOC}`,
};

// A module's public surface is src/modules/<m>/exports.ts. import-x 4.17.1 matches `except` against the
// absolute import path, and `**` does not cross dot folders (.claude/worktrees), hence the absolute glob.
const ROOT = fileURLToPath(new URL(".", import.meta.url));
const MODULES = existsSync(`${ROOT}src/modules`)
  ? readdirSync(`${ROOT}src/modules`).filter((m) => statSync(`${ROOT}src/modules/${m}`).isDirectory())
  : [];
const MODULE_EXPORTS = [`${ROOT}src/modules/*/exports.ts`];
const BARREL_MSG = `Import another module only through its exports.ts; adding a symbol there goes through the exports-reviewer agent. ${ARCH_DOC}`;
const EXPORTS_SELECTORS = [{
  selector: "Program > :not(ExportNamedDeclaration[source])",
  message: `exports.ts only re-exports by name (\`export { a } from './x'\`); define the symbol in the module file where it belongs. ${ARCH_DOC}`,
}, {
  // exports.ts sits at the module root, so any `../` leaves the module (esquery cannot parse `/` inside a regex)
  selector: "ExportNamedDeclaration[source.value=/^\\.\\./]",
  message: `exports.ts only re-exports files of its own module. ${ARCH_DOC}`,
}];

const STYLE_SELECTORS = [{
  selector: "MemberExpression[property.name='style']",
  message: "Use CSS classes or setCssProps with custom properties.",
}, {
  // a plain key (`top: …`) is an inline style by another name; computed keys hold `--hoard-…` constants
  selector: "CallExpression[callee.property.name='setCssProps'] > ObjectExpression > Property[computed=false][key.type='Identifier']",
  message: "setCssProps takes custom properties only (keys starting with --).",
}, {
  selector: "CallExpression[callee.property.name='setCssProps'] > ObjectExpression > Property[key.type='Literal']:not([key.value=/^--/])",
  message: "setCssProps takes custom properties only (keys starting with --).",
}];

// Constructor injection (docs/technical-framework.md): no `*Deps` bags, no `deps` names, dependencies are separate parameters.
const DI_SELECTORS = [{
  selector: "TSInterfaceDeclaration[id.name=/Deps$/]",
  message: `Do not declare a *Deps type: take each dependency as a private readonly constructor parameter. ${ARCH_DOC}`,
}, {
  selector: "TSTypeAliasDeclaration[id.name=/Deps$/]",
  message: `Do not declare a *Deps type: take each dependency as a private readonly constructor parameter. ${ARCH_DOC}`,
}, {
  selector: "Identifier[name='deps']",
  message: `Do not pass dependencies as a \`deps\` bag: use explicit constructor parameters. ${ARCH_DOC}`,
}, {
  selector: "MethodDefinition[kind='constructor'] RestElement",
  message: `Constructors take named parameters, not a rest tuple of dependencies. ${ARCH_DOC}`,
}];

// Only src/app may hold App; modules and shared take Vault, Workspace, MetadataCache or a Pick instead.
const NO_THIS_APP = {
  selector: "MemberExpression[object.type='ThisExpression'][property.name='app']",
  message: `Do not reach for this.app: inject Vault, Workspace, MetadataCache or a Pick of them (App only for super(app)). ${ARCH_DOC}`,
};

const NO_UI_NAMESPACE_IMPORT = {
  selector: "ImportDeclaration[source.value='obsidian'] > :matches(ImportNamespaceSpecifier, ImportDefaultSpecifier)",
  message: `Services must not use Obsidian UI classes: import only what you need by name, and report a notice code instead of showing UI. ${ARCH_DOC}`,
};

const NO_OBSIDIAN_UI = {
  name: "obsidian",
  importNames: ["App", "Modal", "Notice", "Setting", "PluginSettingTab", "ItemView", "Menu"],
  message: `Services must not use Obsidian UI classes or App: inject Vault, Workspace or a Pick, and report a notice code for the UI to show. ${ARCH_DOC}`,
};
const NO_UI_IMPORT = {
  group: ["**/ui/**", "**/design-system/**"],
  message: `Services must not import UI: expose data or a code and let the UI call you. ${ARCH_DOC}`,
};
const NO_I18N_IMPORT = {
  group: ["**/i18n", "**/i18n/**"],
  message: `Services and storage must not import i18n: emit a notice code instead. ${ARCH_DOC}`,
};
// One rule key per file: a later block replaces an earlier one, so both blocks below carry all three bans.
const NO_UI_OR_TEXT_IMPORTS = ["error", {
  paths: [...restrictedImportsOptions, NO_OBSIDIAN_UI],
  patterns: [NO_UI_IMPORT, NO_I18N_IMPORT],
}];

const SERVICE_FILES = ["src/modules/*/services/**/*.ts", "src/shared/services/**/*.ts", "src/shared/storage/**/*.ts", "src/shared/api/**/*.ts"];

const BASE_SELECTORS = [...STYLE_SELECTORS, ...DI_SELECTORS];

export default defineConfig([
  {
    ignores: ["dist/**", "node_modules/**", ".claude/**", "scripts/**/*.d.mts"]
  },
  // obsidianmd recommended rules require type info, so only apply to TS files
  ...obsidianmd.configs.recommended.map((config) =>
    config.rules ? { ...config, files: config.files ?? ["**/*.ts"] } : config,
  ),
  {
    files: ["**/*.ts"],
    plugins: { obsidianmd },
    rules: {
      // Casing of UI text is a writing convention (docs/technical-framework.md), not a lint rule: the rule
      // only knows English and needs a list of interface words to stay quiet. The community scanner has it off.
      "obsidianmd/ui/sentence-case": "off",
    },
  },
  {
    files: ["**/*.ts"],
    // Enable reporting of unused disable directives (matches Obsidian bot behavior)
    linterOptions: {
      reportUnusedDisableDirectives: "error"
    },
    languageOptions: {
      parser: tsparser,
      parserOptions: { 
        project: "./tsconfig.json",
        sourceType: "module"
      },
      globals: {
        ...globals.browser,
        require: "readonly", // Node.js require function (available in Obsidian's environment)
        DomElementInfo: "readonly",
        SvgElementInfo: "readonly",
        activeDocument: "readonly",
        activeWindow: "readonly",
        ajax: "readonly",
        ajaxPromise: "readonly",
        createDiv: "readonly",
        createEl: "readonly",
        createFragment: "readonly",
        createSpan: "readonly",
        createSvg: "readonly",
        fish: "readonly",
        fishAll: "readonly",
        isBoolean: "readonly",
        nextFrame: "readonly",
        ready: "readonly",
        sleep: "readonly"
      }
    },
    // Custom rule overrides
    rules: {
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": true }],
      "@typescript-eslint/no-misused-promises": ["error",{"checksVoidReturn":{"attributes":false,"properties":false,"returns":false,"variables":false}}],
      // Console rules: Match Obsidian bot requirements (only warn/error/debug allowed)
      "no-console": ["error", { "allow": ["warn", "error", "debug"] }],
      // Require await in async functions (matches Obsidian bot)
      "@typescript-eslint/require-await": "error",
      "@typescript-eslint/no-empty-function": "error",
    },
  },
  {
    // Tests may suppress a type error when they say why.
    files: ["test/**/*.ts", "**/*.test.ts"],
    rules: {
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": "allow-with-description" }],
    },
  },
  {
    files: ["**/*.mjs", "vitest.config.ts"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
        Buffer: "readonly",
        __dirname: "readonly",
        __filename: "readonly"
      }
    },
    // Build tooling runs in Node, not inside the plugin sandbox, so the
    // mobile-compatibility and console restrictions that apply to plugin
    // source are not relevant here. The community scorecard scans plugin
    // source only and does not flag these files either.
    rules: {
      "obsidianmd/no-nodejs-modules": "off",
      "obsidianmd/rule-custom-message": "off",
      // tooling names `.obsidian` as a path pattern, it never resolves a vault's config folder
      "obsidianmd/hardcoded-config-path": "off",
      // Node scripts use fetch and setTimeout; there is no popout window or requestUrl
      "obsidianmd/prefer-window-timers": "off",
      "no-restricted-globals": "off",
      "no-console": "off"
    }
  },

  {
    // Inline ESLint disable directives would let a change switch the architecture rules off: source files take no inline config.
    files: ["src/**/*.ts"],
    linterOptions: { noInlineConfig: true },
  },
  {
    // Obsidian guideline: no inline styles from code.
    files: ["src/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...BASE_SELECTORS] },
  },
  {
    // Objects are wired once, in src/app. Same rule key as above, so it repeats the style selectors.
    files: ["src/**/*.ts"],
    ignores: ["src/app/**", "src/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...BASE_SELECTORS, NO_THIS_APP, NO_NEW_SERVICE],
    },
  },
  {
    // Tests build what they test: no NO_NEW_SERVICE, every other selector stays.
    files: ["src/**/*.test.ts"],
    ignores: ["src/app/**"],
    rules: {
      "no-restricted-syntax": ["error", ...BASE_SELECTORS, NO_THIS_APP],
    },
  },
  {
    // Test code lives next to its source and may use test/ helpers; nothing else in src reaches into test/.
    files: ["src/**/*.ts"],
    ignores: ["src/**/*.test.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["**/test/**"],
          message: `Only *.test.ts files may import from test/. ${ARCH_DOC}`,
        }],
      }],
    },
  },
  {
    // test/ is a leaf: it imports nothing from src.
    files: ["test/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["**/src", "**/src/**"],
          message: `test/ must not import from src: tests in src import test/, never the reverse. ${ARCH_DOC}`,
        }],
      }],
    },
  },
  {
    // Module boundaries: other modules, shared and design-system reach a module only through its exports.ts.
    // fallow (.fallowrc.json) decides which module edges exist; this decides that they go through the barrel.
    files: ["src/**/*.ts"],
    ignores: ["src/app/**"],
    plugins: { "import-x": importX },
    settings: { "import-x/resolver-next": [createNodeResolver({ extensions: [".ts", ".js"] })] },
    rules: {
      "import-x/no-restricted-paths": ["error", {
        zones: [
          ...MODULES.map((m) => ({ target: `./src/modules/${m}/**/*`, from: `./src/modules/!(${m})/**/*`, except: MODULE_EXPORTS, message: BARREL_MSG })),
          { target: ["./src/shared/**/*", "./src/design-system/**/*"], from: "./src/modules/**/*", except: MODULE_EXPORTS, message: BARREL_MSG },
        ],
      }],
    },
  },
  {
    // exports.ts only re-exports by name from its own module. Same rule key as above, so it repeats those selectors.
    files: ["src/modules/*/exports.ts"],
    rules: { "no-restricted-syntax": ["error", ...BASE_SELECTORS, NO_THIS_APP, NO_NEW_SERVICE, ...EXPORTS_SELECTORS] },
  },
  {
    // UI reaches data and services only through injected dependencies.
    files: ["src/modules/*/ui/**/*.ts"],
    rules: {
      // Same rule key as obsidianmd recommended, so its bans (axios, moment, ...) are repeated via restrictedImportsOptions.
      "@typescript-eslint/no-restricted-imports": ["error", {
        paths: restrictedImportsOptions,
        patterns: [
          {
            group: ["**/shared/storage/**"],
            message: `UI must not touch storage: depend on an injected service interface instead. ${ARCH_DOC}`,
          },
          {
            group: ["**/app/**"],
            message: `UI must not import from app: receive what you need as a constructor dependency. ${ARCH_DOC}`,
          },
        ],
      }],
    },
  },
  {
    // Services report notice codes; they never show UI.
    files: SERVICE_FILES,
    rules: {
      // Named imports are caught below; a namespace or default import would reach the same UI classes.
      "no-restricted-syntax": ["error", ...BASE_SELECTORS, NO_THIS_APP, NO_UI_NAMESPACE_IMPORT, NO_NEW_SERVICE],
      "@typescript-eslint/no-restricted-imports": NO_UI_OR_TEXT_IMPORTS,
    },
  },
  {
    // Tests of services build what they test: no NO_NEW_SERVICE, the other selectors stay.
    files: SERVICE_FILES.map((f) => f.replace(/\.ts$/, ".test.ts")),
    rules: {
      "no-restricted-syntax": ["error", ...BASE_SELECTORS, NO_THIS_APP, NO_UI_NAMESPACE_IMPORT],
    },
  },
  {
    // Outside data is read from `unknown`, never asserted (docs/technical-framework.md): the data layer stays assertion-free.
    // Every new file that reads outside data goes into this list.
    files: [
      "src/shared/storage/**/*.ts",
      "src/shared/domain/read.ts",
      "src/shared/api/**/*.ts",
      "src/shared/listing/shelfLayout.ts",
      "src/shared/listing/ListStateStore.ts",
      "src/shared/services/SourceCache.ts",
      "src/shared/services/EntryReader.ts",
      "src/shared/util/patchList.ts",
      "src/modules/watchlist/domain/entryProps.ts",
      "src/modules/watchlist/domain/rewriteProps.ts",
      "src/modules/watchlist/domain/seasonsPatch.ts",
      "src/modules/watchlist/services/WatchlistReader.ts",
      "src/modules/watchlist/services/WatchlistWriter.ts",
      "src/modules/watchlist/services/SourceCache.ts",
      "src/modules/comics/domain/entryProps.ts",
      "src/modules/comics/domain/rewriteProps.ts",
      "src/modules/comics/domain/volumesPatch.ts",
      "src/modules/comics/services/ComicSourceCache.ts",
      "src/modules/settings/domain/validate.ts",
      "src/app/wiring/seasonFolds.ts",
    ],
    rules: {
      "@typescript-eslint/no-unsafe-type-assertion": "error",
      // Storage reports notice codes; the UI layer turns them into text.
      "@typescript-eslint/no-restricted-imports": NO_UI_OR_TEXT_IMPORTS,
    },
  },
  {
    // Tests run in Node/happy-dom, not in the plugin sandbox: obsidianmd rules off.
    files: ["test/**/*.ts", "src/**/*.test.ts"],
    rules: Object.fromEntries(
      Object.keys(obsidianmd.rules).map((name) => [`obsidianmd/${name}`, "off"]),
    ),
  },
]);
