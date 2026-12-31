// Comments on shared rankings
import { commentsApi } from "../lib/game-social.js";
import { RANKINGS } from "../lib/rankings.js";

const api = commentsApi(RANKINGS);
export const onRequestGet = api.get;
export const onRequestPost = api.post;
export const onRequestDelete = api.remove;
