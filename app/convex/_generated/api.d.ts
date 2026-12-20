/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as city from "../city.js";
import type * as http from "../http.js";
import type * as lib_agent_door from "../lib/agent_door.js";
import type * as lib_city_mutations from "../lib/city_mutations.js";
import type * as lib_city_queries from "../lib/city_queries.js";
import type * as lib_http_support from "../lib/http_support.js";
import type * as lib_maps_payload from "../lib/maps_payload.js";
import type * as lib_player_directory from "../lib/player_directory.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  city: typeof city;
  http: typeof http;
  "lib/agent_door": typeof lib_agent_door;
  "lib/city_mutations": typeof lib_city_mutations;
  "lib/city_queries": typeof lib_city_queries;
  "lib/http_support": typeof lib_http_support;
  "lib/maps_payload": typeof lib_maps_payload;
  "lib/player_directory": typeof lib_player_directory;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
