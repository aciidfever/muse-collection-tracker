// Emoji reactions on shared setlists
import { reactionsApi } from "../lib/game-social.js";
import { SETLISTS } from "../lib/setlists.js";

const api = reactionsApi(SETLISTS);
export const onRequestGet = api.get;
export const onRequestPost = api.post;
