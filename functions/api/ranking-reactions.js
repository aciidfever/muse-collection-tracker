// Emoji reactions on shared rankings
import { reactionsApi } from "../lib/game-social.js";
import { RANKINGS } from "../lib/rankings.js";

const api = reactionsApi(RANKINGS);
export const onRequestGet = api.get;
export const onRequestPost = api.post;
