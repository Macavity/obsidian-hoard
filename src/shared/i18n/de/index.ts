import type en from "../en";
import type { DeepPartial } from "../index";
import add from "./add";
import app from "./app";
import common from "./common";
import detail from "./detail";
import edit from "./edit";
import form from "./form";
import labels from "./labels";
import list from "./list";
import misc from "./misc";
import notices from "./notices";
import settings from "./settings";

export default { add, app, common, detail, edit, form, labels, list, misc, notices, settings } as const satisfies DeepPartial<typeof en>;
