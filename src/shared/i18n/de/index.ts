import type en from "../en";
import type { DeepPartial } from "../index";
import app from "./app";
import common from "./common";
import labels from "./labels";
import list from "./list";
import notices from "./notices";
import settings from "./settings";

export default { app, common, labels, list, notices, settings } as const satisfies DeepPartial<typeof en>;
