// N2 cross-lesson unit review registry (5 three-lesson unit groups).
import { N2_REVIEW_UNIT01 } from "./unit01.ts";
import { N2_REVIEW_UNIT02 } from "./unit02.ts";
import { N2_REVIEW_UNIT03 } from "./unit03.ts";
import { N2_REVIEW_UNIT04 } from "./unit04.ts";
import { N2_REVIEW_UNIT05 } from "./unit05.ts";
import type { TryReview } from "../../shared/tryTypes.ts";

export const N2_REVIEWS: TryReview[] = [
  N2_REVIEW_UNIT01 as TryReview,
  N2_REVIEW_UNIT02 as TryReview,
  N2_REVIEW_UNIT03 as TryReview,
  N2_REVIEW_UNIT04 as TryReview,
  N2_REVIEW_UNIT05 as TryReview,
];
