// N3 cross-lesson unit review registry (4 three-lesson unit groups).
import { N3_REVIEW_UNIT01 } from "./unit01.ts";
import { N3_REVIEW_UNIT02 } from "./unit02.ts";
import { N3_REVIEW_UNIT03 } from "./unit03.ts";
import { N3_REVIEW_UNIT04 } from "./unit04.ts";
import type { TryReview } from "../../shared/tryTypes.ts";

export const N3_REVIEWS: TryReview[] = [
  N3_REVIEW_UNIT01 as TryReview,
  N3_REVIEW_UNIT02 as TryReview,
  N3_REVIEW_UNIT03 as TryReview,
  N3_REVIEW_UNIT04 as TryReview,
];
