import { t } from "../shared/i18n";

/** One of the five named, coloured tiers; tier n belongs to n stars. */
export interface RatingTier {
    readonly label: string;
    readonly color: string;
}

export interface StarRatingOptions {
    value: number;
    /** The left half of a star picks the half value. Off only limits new input: a stored half still shows. */
    half: boolean;
    /** Five tiers, one per star. */
    tiers: readonly RatingTier[];
    /** Shows the tier label after the stars. */
    showLabel: boolean;
    /** The new rating (0 to 5); a click on the value already set reports 0. */
    onChange(value: number): void;
}

const STARS = 5;

/** 0 when unrated, else 1 to 5: a half shares the tier of the next whole star (2.5 and 3 → 3). */
export function ratingTier(rating: number): number {
    if (!(rating > 0)) return 0;
    return Math.min(STARS, Math.ceil(rating));
}

/** The tier of a rating, or undefined when it is unrated. */
function tierOf(rating: number, tiers: readonly RatingTier[]): RatingTier | undefined {
    const tier = ratingTier(rating);
    return tier === 0 ? undefined : tiers[tier - 1];
}

/** The value a click on star `n` means: its left half is n - 0.5 with halves on; a keyboard press is the whole star. */
function valueAt(star: HTMLElement, n: number, half: boolean, evt: MouseEvent): number {
    if (!half || evt.detail === 0) return n;
    const rect = star.getBoundingClientRect();
    return evt.clientX - rect.left < rect.width / 2 ? n - 0.5 : n;
}

/**
 * Five stars in `host` (emptied first): every filled star and the label take the colour of the value's tier,
 * hovering previews a value. The control knows no Type; tiers and value come from the caller.
 */
export function renderStarRating(host: HTMLElement, opts: StarRatingOptions): HTMLElement {
    host.empty();
    host.addClass("hoard-star-rating");
    const wrap = host.createSpan({ cls: "hoard-star-rating__stars" });
    const stars = Array.from({ length: STARS }, (_, i) =>
        wrap.createEl("button", { cls: "hoard-star-rating__star", text: "★", attr: { type: "button", "aria-label": t("misc.starRating.star", { count: i + 1 }) } }),
    );
    const label = opts.showLabel ? host.createSpan({ cls: "hoard-star-rating__label" }) : null;

    const paint = (value: number): void => {
        const tier = tierOf(value, opts.tiers);
        host.setCssProps({ "--hoard-star-rating-color": tier?.color ?? "var(--text-faint)" });
        stars.forEach((star, i) => {
            star.toggleClass("is-active", value >= i + 1);
            star.toggleClass("is-half", value === i + 0.5);
        });
        if (!label) return;
        label.setText(tier ? tier.label : t("misc.starRating.unrated"));
        label.toggleClass("is-unrated", !tier);
    };
    paint(opts.value);

    stars.forEach((star, i) => {
        star.addEventListener("mousemove", (evt) => paint(valueAt(star, i + 1, opts.half, evt)));
        star.addEventListener("click", (evt) => {
            const chosen = valueAt(star, i + 1, opts.half, evt);
            opts.onChange(chosen === opts.value ? 0 : chosen);
        });
    });
    wrap.addEventListener("mouseleave", () => paint(opts.value));
    return host;
}
