/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as adminInvites from "../adminInvites.js";
import type * as age from "../age.js";
import type * as alertMedia from "../alertMedia.js";
import type * as alerts from "../alerts.js";
import type * as certLabels from "../certLabels.js";
import type * as certifications from "../certifications.js";
import type * as communities from "../communities.js";
import type * as contactAlertText from "../contactAlertText.js";
import type * as contactAlerts from "../contactAlerts.js";
import type * as crons from "../crons.js";
import type * as emergencyContacts from "../emergencyContacts.js";
import type * as facilities from "../facilities.js";
import type * as limits from "../limits.js";
import type * as locations from "../locations.js";
import type * as medicalProfile from "../medicalProfile.js";
import type * as news from "../news.js";
import type * as phone from "../phone.js";
import type * as profileCompletion from "../profileCompletion.js";
import type * as responderTerms from "../responderTerms.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adminInvites: typeof adminInvites;
  age: typeof age;
  alertMedia: typeof alertMedia;
  alerts: typeof alerts;
  certLabels: typeof certLabels;
  certifications: typeof certifications;
  communities: typeof communities;
  contactAlertText: typeof contactAlertText;
  contactAlerts: typeof contactAlerts;
  crons: typeof crons;
  emergencyContacts: typeof emergencyContacts;
  facilities: typeof facilities;
  limits: typeof limits;
  locations: typeof locations;
  medicalProfile: typeof medicalProfile;
  news: typeof news;
  phone: typeof phone;
  profileCompletion: typeof profileCompletion;
  responderTerms: typeof responderTerms;
  users: typeof users;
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
