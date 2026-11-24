import type en from "../en";
import type { DeepPartial } from "../index";
import common from "./common";
import labels from "./labels";
import notices from "./notices";
import settings from "./settings";

export default { common, labels, notices, settings } as const satisfies DeepPartial<typeof en>;
