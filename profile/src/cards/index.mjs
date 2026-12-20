// Every card on the profile, in one list. Each entry: { name, alt, href?, group?, w, h, tone, draw }.
import hero from "./hero.mjs";
import stats from "./stats.mjs";
import activity from "./activity.mjs";
import languages from "./languages.mjs";
import history from "./history.mjs";
import oss from "./oss.mjs";
import graph from "./graph.mjs";
import now from "./now.mjs";
import experience from "./experience.mjs";
import education from "./education.mjs";
import stack from "./stack.mjs";
import lists from "./lists.mjs";
import footer from "./footer.mjs";

export const buildCards = (ctx) =>
  [hero, stats, activity, languages, history, oss, graph, now, experience, education, stack, lists, footer].flatMap((make) => make(ctx));

// README width for a card: content width + 16px padding, as a share of the 900px column.
export const widthOf = (card) => `${+(((card.w + 16) / 900) * 100).toFixed(2)}%`;
