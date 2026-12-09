"use strict";
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
const $ = (id) => document.getElementById(id);
const fa = (n) => String(n).replace(/\d/g, (d) => "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9"[d]);
const ERR = {
  version_blocked: "\u0627\u06CC\u0646 \u0646\u0633\u062E\u0647 \u0645\u0646\u0633\u0648\u062E \u0634\u062F\u0647 \u0627\u0633\u062A\u061B \u0622\u062E\u0631\u06CC\u0646 \u0646\u0633\u062E\u0647 \u0631\u0627 \u0646\u0635\u0628 \u06A9\u0646\u06CC\u062F.",
  too_slow: "\u0647\u0645\u0647\u0654 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u200C\u0634\u062F\u0647 \u062E\u06CC\u0644\u06CC \u06A9\u0646\u062F \u0628\u0648\u062F\u0646\u062F.",
  need_admin: "\u0628\u0631\u0627\u06CC \u062A\u0648\u0646\u0644 \u06A9\u0644 \u0633\u06CC\u0633\u062A\u0645 \u0628\u0631\u0646\u0627\u0645\u0647 \u0628\u0627\u06CC\u062F \u0628\u0627 \u062F\u0633\u062A\u0631\u0633\u06CC \u0627\u062F\u0645\u06CC\u0646 \u0627\u062C\u0631\u0627 \u0634\u0648\u062F .",
  vpn_denied: "\u0627\u062C\u0627\u0632\u0647\u0654 VPN \u062F\u0627\u062F\u0647 \u0646\u0634\u062F\u061B \u062F\u0648\u0628\u0627\u0631\u0647 \xAB\u0627\u062A\u0635\u0627\u0644\xBB \u0631\u0627 \u0628\u0632\u0646\u06CC\u062F \u0648 \u062F\u0631 \u067E\u0646\u062C\u0631\u0647\u0654 \u0627\u0646\u062F\u0631\u0648\u06CC\u062F \xAB\u062A\u0623\u06CC\u06CC\u062F\xBB \u06A9\u0646\u06CC\u062F.",
  not_supported_android: "\u0627\u06CC\u0646 \u0642\u0627\u0628\u0644\u06CC\u062A \u062F\u0631 \u0646\u0633\u062E\u0647\u0654 \u0627\u0646\u062F\u0631\u0648\u06CC\u062F \u0644\u0627\u0632\u0645 \u0646\u06CC\u0633\u062A.",
  root_denied: "\u0631\u0645\u0632 \u0627\u062F\u0645\u06CC\u0646 \u0648\u0627\u0631\u062F \u0646\u0634\u062F \u06CC\u0627 \u0631\u062F \u0634\u062F\u061B \u0628\u0631\u0627\u06CC \u062A\u0648\u0646\u0644 \u06A9\u0644 \u0633\u06CC\u0633\u062A\u0645 \u0644\u0627\u0632\u0645 \u0627\u0633\u062A. \u062F\u0648\u0628\u0627\u0631\u0647 \xAB\u0627\u062A\u0635\u0627\u0644\xBB \u0631\u0627 \u0628\u0632\u0646\u06CC\u062F.",
  need_root: "\u0628\u0631\u0627\u06CC \u062A\u0648\u0646\u0644 \u06A9\u0644 \u0633\u06CC\u0633\u062A\u0645 pkexec (\u0628\u0633\u062A\u0647\u0654 polkit) \u0648 ip (iproute2) \u0644\u0627\u0632\u0645 \u0627\u0633\u062A.",
  tun_setup_failed: "\u0633\u0627\u062E\u062A \u062A\u0648\u0646\u0644 \u0633\u06CC\u0633\u062A\u0645 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F.",
  all_dead: "\u0647\u06CC\u0686\u200C\u06A9\u062F\u0627\u0645 \u0627\u0632 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u200C\u0634\u062F\u0647 \u0633\u0627\u0644\u0645 \u0646\u0628\u0648\u062F. \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u0633\u0631\u0648\u0631 \u062F\u06CC\u06AF\u0631\u06CC \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F.",
  country_unavailable: "\u06A9\u0627\u0646\u0641\u06CC\u06AF \u0633\u0627\u0644\u0645\u06CC \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u06A9\u0634\u0648\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F. \u06A9\u0634\u0648\u0631 \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u0628\u0639\u062F\u0627\u064B \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F.",
  no_servers: "\u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u06CC \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F. \u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u06A9\u0646\u06CC\u062F.",
  server_empty: "\u062F\u0631 \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF \u0633\u0627\u0644\u0645\u06CC \u067E\u06CC\u062F\u0627 \u0646\u06A9\u0631\u062F\u0645. \u0633\u0631\u0648\u0631 \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u062D\u0627\u0644\u062A \xAB\u062E\u0648\u062F\u06A9\u0627\u0631\xBB \u0631\u0627 \u0628\u0632\u0646\u06CC\u062F.",
  server_country_miss: "\u062F\u0631 \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u0628\u0631\u0627\u06CC \u06A9\u0634\u0648\u0631\u0647\u0627\u06CC \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u06A9\u0627\u0646\u0641\u06CC\u06AF \u0633\u0627\u0644\u0645\u06CC \u067E\u06CC\u062F\u0627 \u0646\u06A9\u0631\u062F\u0645. \u06A9\u0634\u0648\u0631\u0647\u0627 \u0631\u0627 \u0639\u0648\u0636 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u0633\u0631\u0648\u0631 \xAB\u062E\u0648\u062F\u06A9\u0627\u0631\xBB \u0631\u0627 \u0628\u0632\u0646\u06CC\u062F.",
  no_traffic: "\u0627\u062A\u0635\u0627\u0644 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062F\u061B \u0633\u0631\u0648\u0631 \u067E\u0627\u0633\u062E \u0648\u0627\u0642\u0639\u06CC \u0646\u062F\u0627\u062F. \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F.",
  core_missing: document.body.classList.contains("android") ? "\u0647\u0633\u062A\u0647\u0654 \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u062F\u0627\u062E\u0644 \u0627\u06CC\u0646 APK \u0646\u06CC\u0633\u062A (\u0633\u0627\u062E\u062A \u0627\u0628\u0631\u06CC \u0622\u0646 \u0631\u0627 \u0646\u0633\u0627\u062E\u062A\u0647 \u0627\u0633\u062A)." : "\u0647\u0633\u062A\u0647\u0654 \u0644\u0627\u0632\u0645 \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u0646\u0635\u0628 \u0646\u06CC\u0633\u062A\u061B \u0627\u0632 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u203A \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0628\u0631\u0646\u0627\u0645\u0647 \u0646\u0635\u0628\u0634 \u06A9\u0646\u06CC\u062F.",
  core_failed: "\u0647\u0633\u062A\u0647 \u0627\u062C\u0631\u0627 \u0646\u0634\u062F.",
  core_exited: "\u0647\u0633\u062A\u0647 \u0628\u0647\u200C\u0637\u0648\u0631 \u0646\u0627\u06AF\u0647\u0627\u0646\u06CC \u0628\u0633\u062A\u0647 \u0634\u062F.",
  sub_empty: "\u0633\u0631\u0648\u0631\u06CC \u0628\u0631\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F.",
  bad_setting: "\u0645\u0642\u062F\u0627\u0631 \u0648\u0627\u0631\u062F\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A.",
  internal_error: "\u062E\u0637\u0627\u06CC \u062F\u0627\u062E\u0644\u06CC.",
  update_required: "\u0627\u06CC\u0646 \u0646\u0633\u062E\u0647 \u0645\u0646\u0633\u0648\u062E \u0634\u062F\u0647 \u0627\u0633\u062A\u061B \u0646\u0633\u062E\u0647\u0654 \u062C\u062F\u06CC\u062F \u0631\u0627 \u0646\u0635\u0628 \u06A9\u0646\u06CC\u062F.",
  key_required: "\u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u0648\u0631\u0648\u062F \u0641\u0642\u0637 \u0628\u0627 \u06A9\u0644\u06CC\u062F \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A.",
  api_unreachable: "\u062F\u0631\u06CC\u0627\u0641\u062A \u0641\u0647\u0631\u0633\u062A \u0627\u0632 \u0633\u0631\u0648\u0631 \u0645\u0645\u06A9\u0646 \u0646\u0634\u062F\u061B \u0641\u0647\u0631\u0633\u062A \u0630\u062E\u06CC\u0631\u0647\u200C\u0634\u062F\u0647 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.",
  bad_resolver: "\u0622\u062F\u0631\u0633 \u0631\u06CC\u0632\u0627\u0644\u0648\u0631 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A.",
  ovpn_userpass_not_supported: "OpenVPN \u0628\u0627 \u0646\u0627\u0645\u200C\u06A9\u0627\u0631\u0628\u0631\u06CC/\u06AF\u0630\u0631\u0648\u0627\u0698\u0647 \u0647\u0646\u0648\u0632 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.",
  ovpn_tls_wrap_not_supported: "OpenVPN \u0628\u0627 tls-auth/tls-crypt \u0647\u0646\u0648\u0632 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.",
  ovpn_no_inline_ca: "\u0641\u0627\u06CC\u0644 OpenVPN \u0628\u0627\u06CC\u062F \u06AF\u0648\u0627\u0647\u06CC CA \u0631\u0627 \u062F\u0631\u0648\u0646\u200C\u062E\u0637\u06CC (<ca>) \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u062F.",
  ovpn_no_remote: "\u062E\u0637 remote \u062F\u0631 \u0641\u0627\u06CC\u0644 OpenVPN \u0646\u0628\u0648\u062F.",
  no_valid_config: "\u062F\u0631 \u0645\u062A\u0646 \u06A9\u0644\u06CC\u067E\u200C\u0628\u0648\u0631\u062F \u0647\u06CC\u0686 \u06A9\u0627\u0646\u0641\u06CC\u06AF \u0645\u0639\u062A\u0628\u0631\u06CC \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F.",
  bad_sub_url: "\u0622\u062F\u0631\u0633 \u0633\u0627\u0628 \u0628\u0627\u06CC\u062F https \u0648 \u06CC\u06A9 \u062F\u0627\u0645\u0646\u0647\u0654 \u0645\u0639\u062A\u0628\u0631 \u0628\u0627\u0634\u062F.",
  sub_fetch_failed: "\u062F\u0631\u06CC\u0627\u0641\u062A \u0633\u0627\u0628 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F.",
  too_many_subs: "\u062D\u062F\u0627\u06A9\u062B\u0631 \u06F1\u06F0 \u0633\u0627\u0628 \u0645\u062C\u0627\u0632 \u0627\u0633\u062A.",
  busy: "\u0647\u0646\u06AF\u0627\u0645 \u0627\u062A\u0635\u0627\u0644 \u0645\u0645\u06A9\u0646 \u0646\u06CC\u0633\u062A\u061B \u0627\u0628\u062A\u062F\u0627 \u0642\u0637\u0639 \u06A9\u0646\u06CC\u062F.",
  daily_limit: "\u0633\u0647\u0645\u06CC\u0647\u0654 \u0627\u0645\u0631\u0648\u0632\u0650 \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0631\u0628\u0631 \u0639\u0627\u062F\u06CC \u062A\u0645\u0627\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0633\u0627\u0639\u062A \u06F0\u06F0:\u06F0\u06F0 \u0628\u0647 \u0648\u0642\u062A \u062A\u0647\u0631\u0627\u0646 \u062F\u0648\u0628\u0627\u0631\u0647 \u0628\u0627\u0632 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0628\u0627 \u06A9\u0644\u06CC\u062F \u067E\u0631\u0645\u06CC\u0648\u0645 \u0628\u062F\u0648\u0646 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u0627\u0633\u062A.",
  proxy_set_failed: "\u062A\u0646\u0638\u06CC\u0645 \u067E\u0631\u0648\u06A9\u0633\u06CC \u0648\u06CC\u0646\u062F\u0648\u0632 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F.",
  invalid_key: "\u06A9\u0644\u06CC\u062F \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A.",
  key_revoked: "\u06A9\u0644\u06CC\u062F \u0627\u0628\u0637\u0627\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A.",
  key_expired: "\u06A9\u0644\u06CC\u062F \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u0627\u0633\u062A.",
  device_limit: "\u0627\u06CC\u0646 \u06A9\u0644\u06CC\u062F \u0631\u0648\u06CC \u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0639\u062F\u0627\u062F \u062F\u0633\u062A\u06AF\u0627\u0647 \u0641\u0639\u0627\u0644 \u0627\u0633\u062A\u061B \u0627\u0632 \u06CC\u06A9\u06CC \u0627\u0632 \u062F\u0633\u062A\u06AF\u0627\u0647\u200C\u0647\u0627 \u062E\u0627\u0631\u062C \u0634\u0648\u06CC\u062F.",
  new_keys_disabled: "\u062F\u0631 \u062D\u0627\u0644\u062A \u0641\u0639\u0644\u06CC \u06A9\u0644\u06CC\u062F \u062C\u062F\u06CC\u062F \u067E\u0630\u06CC\u0631\u0641\u062A\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.",
  rate_limited: "\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634 \u0632\u06CC\u0627\u062F \u0627\u0633\u062A\u061B \u06A9\u0645\u06CC \u0628\u0639\u062F \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F.",
  download_failed: "\u062F\u0627\u0646\u0644\u0648\u062F \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F.",
  forbidden: "\u062F\u0633\u062A\u0631\u0633\u06CC \u0645\u062C\u0627\u0632 \u0646\u06CC\u0633\u062A."
};
let S = { groups: [], servers: [], meta: {}, status: { phase: "idle" }, settings: {}, versions: {}, account: {} };
const DNSERR = { dns_slow: "\u0631\u06CC\u0632\u0627\u0644\u0648\u0631\u0647\u0627 \u062F\u0631 \u0632\u0645\u0627\u0646 \u0645\u062C\u0627\u0632 \u062C\u0648\u0627\u0628 \u0646\u062F\u0627\u062F\u0646\u062F", timeout: "\u0631\u06CC\u0632\u0627\u0644\u0648\u0631\u0647\u0627 \u06CC\u0627 \u0633\u0631\u0648\u0631 \u062C\u0648\u0627\u0628 \u0646\u062F\u0627\u062F\u0646\u062F (\u0632\u0645\u0627\u0646 \u062A\u0645\u0627\u0645 \u0634\u062F)", dns: "\u0631\u06CC\u0632\u0627\u0644\u0648\u0631\u0647\u0627 \u0646\u0627\u0645 \u0633\u0631\u0648\u0631 \u0631\u0627 \u067E\u06CC\u062F\u0627 \u0646\u06A9\u0631\u062F\u0646\u062F", tls: "\u0627\u062A\u0635\u0627\u0644 \u0627\u0645\u0646 (TLS) \u0628\u0627 \u0622\u0646 IP \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062F", reset: "\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 IP \u067E\u06CC\u062F\u0627\u200C\u0634\u062F\u0647 \u0642\u0637\u0639 \u0634\u062F", other: "\u062E\u0637\u0627\u06CC \u0634\u0628\u06A9\u0647", offline: "\u0627\u06CC\u0646\u062A\u0631\u0646\u062A \u0642\u0637\u0639 \u0627\u0633\u062A", dns_timeout: "\u0631\u06CC\u0632\u0627\u0644\u0648\u0631 \u062C\u0648\u0627\u0628 \u0646\u062F\u0627\u062F (\u0632\u0645\u0627\u0646 \u062A\u0645\u0627\u0645 \u0634\u062F)", dns_unreachable: "\u0631\u06CC\u0632\u0627\u0644\u0648\u0631 \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A", dns_no_record: "\u0631\u06A9\u0648\u0631\u062F\u06CC \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F", dns_bad_signature: "\u0627\u0645\u0636\u0627\u06CC \u067E\u0627\u0633\u062E \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A (\u0631\u062F \u0634\u062F)", dns_bad_data: "\u062F\u0627\u062F\u0647 \u062E\u0631\u0627\u0628 \u06CC\u0627 \u062F\u0633\u062A\u200C\u06A9\u0627\u0631\u06CC\u200C\u0634\u062F\u0647 \u0628\u0648\u062F (\u0631\u062F \u0634\u062F)", dns_rollback: "\u0646\u0633\u062E\u0647\u0654 \u0642\u062F\u06CC\u0645\u06CC\u200C\u062A\u0631 \u0627\u0632 \u0642\u0628\u0644\u06CC (\u0631\u062F \u0634\u062F)", dns_expired: "\u067E\u0627\u0633\u062E \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u0627\u0633\u062A", dns_not_configured: "\u0647\u0646\u0648\u0632 \u067E\u0627\u0631\u0627\u0645\u062A\u0631\u0647\u0627\u06CC DNS \u0627\u0632 \u0633\u0631\u0648\u0631 \u06AF\u0631\u0641\u062A\u0647 \u0646\u0634\u062F\u0647 (\u06CC\u06A9 \u0628\u0627\u0631 \u0628\u0627 API \u0628\u0647\u200C\u0631\u0648\u0632 \u06A9\u0646\u06CC\u062F)", dns_no_resolvers: "\u0631\u06CC\u0632\u0627\u0644\u0648\u0631\u06CC \u0648\u0627\u0631\u062F \u0646\u0634\u062F\u0647", dns_failed: "\u062E\u0637\u0627\u06CC \u0646\u0627\u0645\u0634\u062E\u0635 DNS" };
const NETD = { dns: "\u0646\u0627\u0645 \u0633\u0631\u0648\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F (\u0645\u0634\u06A9\u0644 DNS \u06CC\u0627 \u0645\u0633\u062F\u0648\u062F\u0628\u0648\u062F\u0646 \u062F\u0627\u0645\u0646\u0647)", timeout: "\u067E\u0627\u0633\u062E\u06CC \u0646\u0631\u0633\u06CC\u062F (\u0632\u0645\u0627\u0646 \u0627\u0646\u062A\u0638\u0627\u0631 \u062A\u0645\u0627\u0645 \u0634\u062F\u061B \u0627\u062D\u062A\u0645\u0627\u0644\u0627\u064B \u062F\u0627\u0645\u0646\u0647 \u0641\u06CC\u0644\u062A\u0631 \u0627\u0633\u062A)", tls: "\u0627\u062A\u0635\u0627\u0644 \u0627\u0645\u0646 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062F (TLS)", reset: "\u0627\u062A\u0635\u0627\u0644 \u0642\u0637\u0639 \u06CC\u0627 \u0631\u062F \u0634\u062F", offline: "\u0627\u06CC\u0646\u062A\u0631\u0646\u062A \u062F\u0633\u062A\u06AF\u0627\u0647 \u0642\u0637\u0639 \u0627\u0633\u062A", other: "\u062E\u0637\u0627\u06CC \u0646\u0627\u0645\u0634\u062E\u0635 \u0634\u0628\u06A9\u0647" };
let tick = null, tick2 = null, adTimer = null, adIdx = 0;
const LITE = document.body.classList.contains("android");
const PERF = { level: 0 };
(function perfMon() {
  let last = 0, acc = 0, n = 0, good = 0;
  const f = (now) => {
    requestAnimationFrame(f);
    if (document.hidden) {
      last = 0;
      return;
    }
    if (last) {
      const d = now - last;
      if (d < 250) {
        acc += d;
        n++;
      }
    }
    last = now;
    if (n >= 45) {
      const avg = acc / n;
      acc = 0;
      n = 0;
      if (avg > 28 && PERF.level < 2) {
        PERF.level++;
        good = 0;
      } else if (avg < 19 && PERF.level > 0 && ++good >= 5) {
        PERF.level--;
        good = 0;
      }
    }
  };
  requestAnimationFrame(f);
})();
let fbKey = null, fbT = null;
function askFeedback(st) {
  const bar = $("fb-bar");
  if (st.phase !== "connected") {
    clearTimeout(fbT);
    bar.classList.remove("show");
    if (st.phase === "idle") fbKey = null;
    return;
  }
  if (st.activeGroup === "masterdns") {
    clearTimeout(fbT);
    bar.classList.remove("show");
    return;
  }
  if (!st.serverId || !st.since || fbKey === st.since || Date.now() - st.since > 6e3 || !window.iwana.feedback) return;
  fbKey = st.since;
  clearTimeout(fbT);
  fbT = setTimeout(() => {
    bar.classList.add("show");
  }, 4e3);
}
function pacer(budgetMs, galaxy) {
  let gap = 0, n = 0, cost = 0, calm = 0;
  return {
    due: (now, last) => now - last >= 0.8 * Math.max(gap, 15, galaxy ? PERF.level === 2 ? 33 : 0 : PERF.level >= 1 ? 34 : 0),
    // حداکثر ~۶۰ فریم: روان و مناسب گوشی، بدون مصرف اضافه
    note(ms) {
      cost += ms;
      if (++n < 30) return;
      const avg = cost / n;
      n = 0;
      cost = 0;
      if (avg > budgetMs && gap < 34) {
        gap = gap ? Math.min(34, gap * 2) : 17;
        calm = 0;
      } else if (avg < budgetMs * 0.5 && gap && ++calm >= 8) {
        gap = gap > 17 ? Math.round(gap / 2) : 0;
        calm = 0;
      }
    }
  };
}
(function stars() {
  const c = $("stars"), g = c.getContext("2d");
  let W = 0, H = 0, layers = [], shoot = null, nextShoot = 4e3;
  const TINT = [[255, 255, 255], [255, 238, 205], [190, 215, 255], [255, 205, 230]];
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, LITE ? 1.5 : 2);
    W = innerWidth;
    H = innerHeight;
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const area = W * H;
    layers = [
      { n: Math.round(area / (LITE ? 6e3 : 2600)), r: [0.25, 0.7], v: 2.2, a: 0.55 },
      { n: Math.round(area / (LITE ? 14e3 : 7e3)), r: [0.5, 1.2], v: 4.5, a: 0.8 },
      { n: Math.round(area / 45e3), r: [1, 1.7], v: 8, a: 1 }
    ].map((L) => __spreadProps(__spreadValues({}, L), { s: Array.from({ length: L.n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: L.r[0] + Math.random() * (L.r[1] - L.r[0]), p: Math.random() * 6.28, f: 0.5 + Math.random() * 1.6, t: TINT[Math.floor(Math.random() * TINT.length)] })) }));
  };
  size();
  addEventListener("resize", size);
  let last = 0, t0 = performance.now();
  const pc = pacer(5);
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (document.hidden || (document.hasFocus() ? !pc.due(now, last) : now - last < 300)) {
      if (document.hidden) last = now;
      return;
    }
    const c0 = performance.now();
    const dt = Math.min((now - last) / 1e3, 0.1);
    last = now;
    const T = (now - t0) / 1e3;
    g.clearRect(0, 0, W, H);
    for (const L of layers) {
      for (const s of L.s) {
        s.x -= L.v * dt;
        if (s.x < -3) {
          s.x += W + 6;
          s.y = Math.random() * H;
        }
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(T * s.f + s.p));
        const a = L.a * tw, [r, gg, b] = s.t;
        if (s.r > 1.1 && !PERF.level) {
          const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3.2);
          gr.addColorStop(0, "rgba(".concat(r, ",").concat(gg, ",").concat(b, ",").concat(a * 0.4, ")"));
          gr.addColorStop(1, "rgba(".concat(r, ",").concat(gg, ",").concat(b, ",0)"));
          g.fillStyle = gr;
          g.beginPath();
          g.arc(s.x, s.y, s.r * 3.2, 0, 6.28);
          g.fill();
        }
        g.fillStyle = "rgba(".concat(r, ",").concat(gg, ",").concat(b, ",").concat(a, ")");
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, 6.28);
        g.fill();
      }
    }
    nextShoot -= dt * 1e3;
    if (!shoot && nextShoot <= 0) {
      shoot = { x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.35, vx: -(380 + Math.random() * 220), vy: 160 + Math.random() * 100, life: 0 };
      nextShoot = 7e3 + Math.random() * 9e3;
    }
    if (shoot) {
      shoot.life += dt;
      shoot.x += shoot.vx * dt;
      shoot.y += shoot.vy * dt;
      const k = Math.max(0, 1 - shoot.life / 0.9), len = 0.12;
      const gr = g.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.vx * len, shoot.y - shoot.vy * len);
      gr.addColorStop(0, "rgba(255,245,225,".concat(k, ")"));
      gr.addColorStop(1, "rgba(255,245,225,0)");
      g.strokeStyle = gr;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(shoot.x, shoot.y);
      g.lineTo(shoot.x - shoot.vx * len, shoot.y - shoot.vy * len);
      g.stroke();
      if (shoot.life > 0.9) shoot = null;
    }
    pc.note(performance.now() - c0);
  };
  requestAnimationFrame(frame);
})();
const GAL = {
  idle: { core: [255, 214, 120], mid: [255, 120, 70], edge: [130, 90, 255], speed: 0.12, glow: 1 },
  connecting: { core: [190, 235, 255], mid: [90, 170, 255], edge: [150, 110, 255], speed: 0.9, glow: 1.15 },
  connected: { core: [200, 255, 240], mid: [60, 230, 190], edge: [70, 150, 255], speed: 0.2, glow: 1.3 },
  disconnecting: { core: [255, 214, 120], mid: [255, 120, 70], edge: [130, 90, 255], speed: 0.5, glow: 0.9 },
  error: { core: [255, 200, 210], mid: [255, 80, 130], edge: [150, 70, 200], speed: 0.05, glow: 0.9 }
};
const LOOK_DEF = { btn: "circle", theme: "dark", colors: {}, bg: "stars", noanim: false, size: 100, order: ["hero", "servers", "ad", "add"], homeAdd: false, lookShow: true };
const PH_DEF = { idle: "#FFB23E", connecting: "#4FB6FF", connected: "#3CEFC0", error: "#FF4F82" };
let LOOK = __spreadProps(__spreadValues({}, LOOK_DEF), { colors: {} });
try {
  const j = JSON.parse(localStorage.getItem("iwana.look") || "null");
  if (j && typeof j === "object") LOOK = { btn: j.btn === "gal" ? "gal" : "circle", theme: j.theme === "light" ? "light" : "dark", colors: j.colors && typeof j.colors === "object" ? j.colors : {} };
} catch (e) {
}
try {
  const j = JSON.parse(localStorage.getItem("iwana.look") || "null");
  if (j && typeof j === "object") {
    LOOK.bg = ["stars", "plain"].includes(j.bg) ? j.bg : "stars";
    LOOK.noanim = !!j.noanim;
    LOOK.size = Math.min(150, Math.max(80, Number(j.size) || 100));
    LOOK.homeAdd = j.homeAdd === true;
    LOOK.lookShow = true;
    const base = ["hero", "servers", "ad", "add"];
    LOOK.order = Array.isArray(j.order) && base.every((k) => j.order.includes(k)) && j.order.length === 4 ? j.order : base;
  }
} catch (e) {
}
const saveLook = () => {
  try {
    localStorage.setItem("iwana.look", JSON.stringify(LOOK));
  } catch (e) {
  }
};
const hexRgb = (h) => {
  const m = /^#([0-9a-f]{6})$/i.exec(h || "");
  return m ? [0, 2, 4].map((i) => parseInt(m[1].substr(i, 2), 16)) : null;
};
const lerpC = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
function palFor(ph) {
  const rgb = hexRgb(LOOK.colors[ph]);
  const base = GAL[ph] || GAL.idle;
  if (!rgb) return base;
  return __spreadProps(__spreadValues({}, base), { core: lerpC(rgb, [255, 255, 255], 0.55), mid: rgb, edge: lerpC(rgb, [130, 90, 255], 0.5) });
}
function makeGalaxy(c, animated, phaseFn) {
  const ctl = { stop: false };
  const g = c.getContext("2d");
  const S2 = c.width, C = S2 / 2, R = S2 * 0.46;
  const arms = 2, P = [];
  for (let k = 0; k < arms; k++) for (let i = 0; i < (LITE ? 420 : 900); i++) {
    const t = Math.pow(Math.random(), 0.8);
    const ang = k * Math.PI * 2 / arms + t * 3.4 * Math.PI + (Math.random() - 0.5) * (0.5 + t * 0.35);
    const rad = t * R * (0.97 + Math.random() * 0.1) + Math.random() * 6;
    P.push({ t, ang, rad, sz: 0.9 + Math.random() * (2.3 - t), b: 0.35 + Math.random() * 0.65, ph: Math.random() * 6.28 });
  }
  for (let i = 0; i < (LITE ? 180 : 420); i++) {
    const t = Math.pow(Math.random(), 1.8) * 0.5;
    P.push({ t, ang: Math.random() * 6.28, rad: t * R, sz: 0.7 + Math.random() * 1.4, b: 0.5 + Math.random() * 0.5, ph: Math.random() * 6.28 });
  }
  for (const p of P) p.bk = Math.min(15, Math.floor(p.t * 16));
  P.sort((a, b) => a.bk - b.bk);
  let rot = 0, last = 0, cur = __spreadValues({}, GAL.idle), flat = 0.8;
  const pc = pacer(7, true);
  const mix = (a, b, k) => a + (b - a) * k;
  const col = (pal, t) => t < 0.5 ? pal.core.map((v, i) => mix(v, pal.mid[i], t / 0.5)) : pal.mid.map((v, i) => mix(v, pal.edge[i], (t - 0.5) / 0.5));
  const frame = (now) => {
    if (ctl.stop) return;
    if (animated) requestAnimationFrame(frame);
    if (document.hidden || (document.hasFocus() ? !pc.due(now, last) : now - last < 300)) {
      if (document.hidden) last = now;
      return;
    }
    const c0 = performance.now();
    const dt = Math.min((now - last) / 1e3, 0.1);
    last = now;
    const tgt = palFor(phaseFn ? phaseFn() : "idle");
    const k = Math.min(1, dt * 3);
    for (const key of ["core", "mid", "edge"]) cur[key] = cur[key].map((v, i) => mix(v, tgt[key][i], k));
    cur.speed = mix(cur.speed, tgt.speed, k);
    cur.glow = mix(cur.glow, tgt.glow, k);
    rot += cur.speed * dt;
    g.clearRect(0, 0, S2, S2);
    g.globalCompositeOperation = "lighter";
    const halo = g.createRadialGradient(C, C, 0, C, C, R);
    const [hr, hg, hb] = cur.mid;
    halo.addColorStop(0, "rgba(".concat(cur.core.map(Math.round), ",").concat(0.5 * cur.glow, ")"));
    halo.addColorStop(0.35, "rgba(".concat(Math.round(hr), ",").concat(Math.round(hg), ",").concat(Math.round(hb), ",").concat(0.18 * cur.glow, ")"));
    halo.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = halo;
    g.beginPath();
    g.arc(C, C, R, 0, 6.28);
    g.fill();
    const T = now / 1e3;
    const BC = [];
    for (let i = 0; i < 16; i++) {
      const [r, gg, b] = col(cur, (i + 0.5) / 16);
      BC.push("rgb(".concat(r | 0, ",").concat(gg | 0, ",").concat(b | 0, ")"));
    }
    let lastBk = -1;
    for (const p of P) {
      const a = p.ang + rot * (1.6 - p.t);
      const x = C + Math.cos(a) * p.rad, y = C + Math.sin(a) * p.rad * flat;
      const tw = 0.7 + 0.3 * Math.sin(T * 2 + p.ph);
      if (p.bk !== lastBk) {
        g.fillStyle = BC[p.bk];
        lastBk = p.bk;
      }
      g.globalAlpha = Math.min(1, p.b * tw * (0.55 + (1 - p.t) * 0.7));
      g.beginPath();
      g.arc(x, y, p.sz, 0, 6.28);
      g.fill();
    }
    g.globalAlpha = 1;
    const cg = g.createRadialGradient(C, C, 0, C, C, R * 0.28);
    cg.addColorStop(0, "rgba(255,250,235,".concat(0.85 * cur.glow, ")"));
    cg.addColorStop(0.4, "rgba(".concat(cur.core.map(Math.round), ",").concat(0.4 * cur.glow, ")"));
    cg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = cg;
    g.beginPath();
    g.arc(C, C, R * 0.28, 0, 6.28);
    g.fill();
    g.globalCompositeOperation = "source-over";
    pc.note(performance.now() - c0);
  };
  if (animated) requestAnimationFrame(frame);
  else frame(1e3);
  return ctl;
}
let btnGal = null;
const BLK = { hero: "blk-hero", servers: "blk-servers", ad: "ad", add: "blk-add" };
const BLK_NAME = { hero: "\u062F\u06A9\u0645\u0647\u0654 \u0627\u062A\u0635\u0627\u0644 \u0648 \u0648\u0636\u0639\u06CC\u062A", servers: "\u0627\u0646\u062A\u062E\u0627\u0628 \u0633\u0631\u0648\u0631", ad: "\u0628\u0646\u0631", add: "\u062F\u06A9\u0645\u0647\u200C\u0647\u0627\u06CC \u0627\u0641\u0632\u0648\u062F\u0646 \u06A9\u0627\u0646\u0641\u06CC\u06AF/\u0633\u0627\u0628" };
function applyLayout() {
  $("blk-add").hidden = !LOOK.homeAdd;
  if (!LOOK.homeAdd) $("home-toast").hidden = true;
  document.body.classList.toggle("bg-plain", LOOK.bg === "plain");
  document.body.classList.toggle("noanim", !!LOOK.noanim);
  $("look-noanim").checked = !!LOOK.noanim;
  $("opt-homeadd").checked = !!LOOK.homeAdd;
  document.querySelectorAll("#look-bg button").forEach((b) => b.classList.toggle("on", b.dataset.v === LOOK.bg));
}
function applyLook() {
  applyLayout();
  document.documentElement.dataset.theme = LOOK.theme;
  document.body.classList.toggle("look-gal", LOOK.btn === "gal");
  if (LOOK.btn !== "gal" && btnGal) {
    btnGal.stop = true;
    btnGal = null;
  }
  if (LOOK.btn === "gal" && !btnGal) btnGal = makeGalaxy($("pgal"), true, () => S.status && GAL[S.status.phase] ? S.status.phase : "idle");
  const pw = $("power"), ph = S.status && S.status.phase ? S.status.phase : "idle", rgb = hexRgb(LOOK.colors[ph]);
  pw.style.color = rgb ? "rgb(".concat(lerpC(rgb, LOOK.theme === "light" ? [0, 0, 0] : [255, 255, 255], LOOK.theme === "light" ? 0.15 : 0.6), ")") : "";
  pw.style.borderColor = rgb && LOOK.btn !== "gal" ? "rgba(".concat(rgb, ",.7)") : "";
  pw.style.boxShadow = rgb && LOOK.btn !== "gal" ? "0 0 40px rgba(".concat(rgb, ",.5),inset 0 2px 14px rgba(255,255,255,.28),inset 0 -10px 26px rgba(").concat(rgb, ",.2)") : "";
  document.querySelectorAll("#look-btn button").forEach((b) => b.classList.toggle("on", b.dataset.v === LOOK.btn));
  document.querySelectorAll("#look-theme button").forEach((b) => b.classList.toggle("on", b.dataset.v === LOOK.theme));
  document.querySelectorAll(".colrow input").forEach((i) => {
    if (document.activeElement !== i) i.value = LOOK.colors[i.dataset.ph] || PH_DEF[i.dataset.ph];
  });
}
document.querySelectorAll("#look-btn button").forEach((b) => b.onclick = () => {
  LOOK.btn = b.dataset.v;
  saveLook();
  applyLook();
});
document.querySelectorAll("#look-theme button").forEach((b) => b.onclick = () => {
  LOOK.theme = b.dataset.v;
  saveLook();
  applyLook();
});
document.querySelectorAll(".colrow input").forEach((i) => i.oninput = () => {
  LOOK.colors[i.dataset.ph] = i.value;
  saveLook();
  applyLook();
});
$("look-reset").onclick = () => {
  LOOK = __spreadProps(__spreadValues({}, LOOK_DEF), { colors: {}, order: LOOK_DEF.order.slice() });
  saveLook();
  applyLook();
};
document.querySelectorAll("#look-bg button").forEach((b) => b.onclick = () => {
  LOOK.bg = b.dataset.v;
  saveLook();
  applyLook();
});
$("look-noanim").onchange = (e) => {
  LOOK.noanim = e.target.checked;
  saveLook();
  applyLook();
};
$("opt-homeadd").onchange = (e) => {
  LOOK.homeAdd = e.target.checked;
  saveLook();
  applyLayout();
};
applyLook();
const fmtSize = (n) => n > 1048576 ? fa((n / 1048576).toFixed(1)) + " \u0645\u06AF\u0627\u0628\u0627\u06CC\u062A" : fa(Math.max(1, Math.round(n / 1024))) + " \u06A9\u06CC\u0644\u0648\u0628\u0627\u06CC\u062A";
let ddOpen = false;
setTimeout(() => {
  const l = (typeof COUNTRIES !== "undefined" ? COUNTRIES : []).slice();
  const step = () => {
    const c = l.shift();
    if (!c) return;
    const i = new Image();
    i.decoding = "async";
    i.src = "../../assets/flags/".concat(c.toLowerCase(), ".svg");
    setTimeout(step, 12);
  };
  step();
}, 0);
function ddHint() {
  const u = $("groups");
  u.classList.toggle("more", !u.hidden && u.scrollHeight > u.clientHeight + 6 && u.scrollTop + u.clientHeight < u.scrollHeight - 8);
}
$("groups").addEventListener("scroll", ddHint);
function setDd(open) {
  ddOpen = open;
  $("groups").hidden = !open;
  if (open) {
    $("groups").scrollTop = 0;
    requestAnimationFrame(ddHint);
  }
  $("dd-btn").setAttribute("aria-expanded", String(open));
}
function renderGroups() {
  const ul = $("groups");
  ul.textContent = "";
  const cur = S.groups.find((g) => g.id === S.settings.group);
  $("dd-name").textContent = cur ? cur.label : S.groups.length ? S.groups[0].label : "\u0647\u0646\u0648\u0632 \u0633\u0631\u0648\u0631\u06CC \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F\u0647";
  $("dd-sub").textContent = "";
  const busy = ["connecting", "connected", "disconnecting"].includes(S.status.phase);
  $("dd-btn").disabled = !S.groups.length;
  S.groups.forEach((gp) => {
    const li = document.createElement("li");
    const sel = S.settings.group === gp.id;
    li.className = "grp" + (sel ? " sel" : "") + (S.status.phase === "connected" && sel ? " active" : "");
    li.setAttribute("role", "option");
    const radio = document.createElement("span");
    radio.className = "radio";
    const info = document.createElement("div");
    info.className = "info";
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = gp.label;
    info.append(name);
    li.append(radio, info);
    li.onclick = async () => {
      if (busy) return;
      setDd(false);
      const r = await window.iwana.setSettings({ group: gp.id });
      if (r.ok) {
        S.settings = r.data;
        renderGroups();
        renderStatus();
      }
    };
    ul.append(li);
  });
}
function renderStatus() {
  const st = S.status, p = st.phase;
  $("power").dataset.phase = p;
  if (typeof applyLook === "function" && (LOOK.btn === "gal" || Object.keys(LOOK.colors).length)) applyLook();
  const gp = S.groups.find((x) => x.id === S.settings.group);
  const T = {
    idle: ["\u0642\u0637\u0639", gp ? "\u0633\u0631\u0648\u0631 \u0627\u0646\u062A\u062E\u0627\u0628\u06CC: ".concat(gp.label) : "\u06CC\u06A9 \u0633\u0631\u0648\u0631 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F"],
    connecting: ["\u062F\u0631 \u062D\u0627\u0644 \u0627\u062A\u0635\u0627\u0644\u2026", gp ? gp.label : ""],
    connected: ["\u0645\u062A\u0635\u0644", (S.groups.find((x) => x.id === st.activeGroup) || gp || {}).label || ""],
    disconnecting: ["\u062F\u0631 \u062D\u0627\u0644 \u0642\u0637\u0639\u2026", ""],
    error: ["\u0646\u0627\u0645\u0648\u0641\u0642", (ERR[st.error] || ERR.internal_error) + (st.detail ? " (" + st.detail + ")" : "")]
  }[p];
  if (p === "idle" && st.notice === "session_ended") T[1] = "\u0632\u0645\u0627\u0646 \u0627\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644 \u062A\u0645\u0627\u0645 \u0634\u062F\u061B \u062F\u0648\u0628\u0627\u0631\u0647 \u0648\u0635\u0644 \u0634\u0648\u06CC\u062F \u06CC\u0627 \u06A9\u0644\u06CC\u062F \u067E\u0631\u0645\u06CC\u0648\u0645 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.";
  const wants = Array.isArray(S.settings.countries) ? S.settings.countries : [];
  const want = wants[0] || null;
  let flagCc = null;
  if (p === "connected" && st.region) {
    T[1] = "\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u06A9\u0634\u0648\u0631 " + cname(st.region) + (T[1] ? " \xB7 \u0633\u0631\u0648\u0631 " + T[1] : "");
    flagCc = st.region;
  } else if ((p === "connecting" || p === "idle") && want) {
    T[1] = "\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u06A9\u0634\u0648\u0631 " + wants.map(cname).join("\u060C ");
    flagCc = wants.length === 1 ? want : null;
  }
  if (p === "connected" && st.fromGroup) {
    const fg = S.groups.find((x) => x.id === st.fromGroup);
    T[1] += " (\u062F\u0631 \xAB".concat(fg ? fg.label : "\u0633\u0631\u0648\u0631 \u0627\u0646\u062A\u062E\u0627\u0628\u06CC", "\xBB \u06A9\u0627\u0646\u0641\u06CC\u06AF \u0633\u0627\u0644\u0645\u06CC \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F").concat(st.fromWhy ? " \u2014 \u062F\u0644\u06CC\u0644: " + (ERR[st.fromWhy.code] || st.fromWhy.code || "") + (st.fromWhy.detail ? " | " + st.fromWhy.detail : "") : "", ")");
  }
  setFlag(flagCc);
  {
    const cf = $("cflag"), ct = $("ctxt");
    ct.textContent = wants.length > 1 ? fa(wants.length) + " \u06A9\u0634\u0648\u0631" : want ? cname(want) : "\u06A9\u0634\u0648\u0631\u0647\u0627";
    if (wants.length === 1) {
      cf.src = "../../assets/flags/".concat(want.toLowerCase(), ".svg");
      cf.hidden = false;
    } else cf.hidden = true;
  }
  $("status-title").textContent = T[0];
  $("status-sub").textContent = T[1];
  {
    const ip = $("status-ip");
    ip.hidden = !(p === "connected" && st.ping);
    ip.textContent = st.ping ? "\u067E\u06CC\u0646\u06AF: " + fa(st.ping) + " ms" : "";
    if (st.ping) ip.dataset.q = st.ping < 350 ? "great" : st.ping < 700 ? "good" : st.ping < 1e3 ? "ok" : "bad";
    else delete ip.dataset.q;
    if (p === "connected" && st.proxy && !st.proxy.system) {
      ip.hidden = false;
      ip.textContent += (ip.textContent ? " \u2014 " : "") + "\u067E\u0631\u0648\u06A9\u0633\u06CC: " + st.proxy.http + " (SOCKS5: " + st.proxy.socks + ")";
      ip.style.direction = "ltr";
    }
  }
  clearInterval(tick);
  clearInterval(tick2);
  askFeedback(st);
  const tm = $("timer");
  if (p === "connected" && st.since) {
    tm.hidden = false;
    const f = () => {
      const s = Math.floor((Date.now() - st.since) / 1e3);
      const z = (n) => fa(String(n).padStart(2, "0"));
      tm.textContent = "".concat(z(Math.floor(s / 3600)), ":").concat(z(Math.floor(s / 60) % 60), ":").concat(z(s % 60));
    };
    f();
    tick = setInterval(() => {
      if (!document.hidden) f();
    }, 1e3);
  } else tm.hidden = true;
  const ln = $("limit-note");
  if (p === "connected" && st.limitEndsAt) {
    ln.hidden = false;
    const g = () => {
      const s = Math.max(0, Math.floor((st.limitEndsAt - Date.now()) / 1e3));
      ln.textContent = "\u0628\u0627\u0642\u06CC\u200C\u0645\u0627\u0646\u062F\u0647\u0654 \u0627\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644: ".concat(fa(String(Math.floor(s / 60)).padStart(2, "0")), ":").concat(fa(String(s % 60).padStart(2, "0")), " (\u06A9\u0627\u0631\u0628\u0631 \u0639\u0627\u062F\u06CC\u061B \u0628\u0639\u062F \u0627\u0632 \u067E\u0627\u06CC\u0627\u0646 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u062F\u0648\u0628\u0627\u0631\u0647 \u0648\u0635\u0644 \u0634\u0648\u06CC\u062F)");
    };
    g();
    tick2 = setInterval(g, 1e3);
  } else ln.hidden = true;
  renderGroups();
}
function renderMeta() {
  const n = $("notice"), e = S.meta && S.meta.error;
  n.hidden = !e;
  n.className = "notice" + (e ? "" : " info");
  if (e) n.textContent = (ERR[e] || ERR.api_unreachable) + (S.meta.detail ? " \u2014 " + (NETD[S.meta.detail] || (/^http_/.test(S.meta.detail) ? "\u067E\u0627\u0633\u062E " + fa(S.meta.detail.slice(5)) + " \u0627\u0632 \u0633\u0631\u0648\u0631" : S.meta.detail)) : "");
  if (!e && S.meta && S.meta.source === "dns" && S.settings.updateMode) {
    n.hidden = false;
    n.textContent = "\u0641\u0647\u0631\u0633\u062A \u0627\u0632 \u0637\u0631\u06CC\u0642 DNS \u062F\u0631\u06CC\u0627\u0641\u062A \u0634\u062F.";
  } else if (!e && S.meta && S.meta.dnsNote) {
    n.hidden = false;
    n.textContent = "DNS \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F (" + (DNSERR[S.meta.dnsNote] || S.meta.dnsNote) + ")\u061B \u0627\u0632 API \u062F\u0631\u06CC\u0627\u0641\u062A \u0634\u062F.";
  }
  const rb = $("btn-refresh"), on = !!(S.meta && S.meta.refreshing);
  rb.classList.toggle("busy", on);
  rb.querySelector(".spin").hidden = !on;
  $("refresh-txt").textContent = on ? "\u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0631\u0633\u06CC\u2026" : "\u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC";
}
function renderAccount() {
  $("gate").hidden = !(S.gate && S.gate.blocked);
  const a = S.account || {};
  const u = a.update;
  $("update").hidden = !(u && u.required);
  if (u && u.required) {
    $("update-msg").textContent = u.message || ERR.update_required;
    $("update-btn").hidden = !u.url;
    $("update-btn").onclick = () => window.iwana.openLink(u.url);
  }
  clearInterval(adTimer);
  const ad = $("ad"), items = a.ads && a.ads.items || [];
  if (items.length) {
    const show2 = () => {
      const it = items[adIdx++ % items.length];
      ad.hidden = false;
      $("ad-title").textContent = it.title || "";
      $("ad-text").textContent = it.text || "";
      const im = $("ad-img");
      if (it.image && /^data:image\//.test(it.image)) {
        im.src = it.image;
        im.hidden = false;
      } else im.hidden = true;
      ad.onclick = (e) => {
        e.preventDefault();
        if (it.link) window.iwana.openLink(it.link);
      };
    };
    show2();
    if (items.length > 1) adTimer = setInterval(show2, Math.max(2, a.ads.interval_seconds || 3) * 1e3);
  } else ad.hidden = true;
}
const COUNTRIES = ["DE", "NL", "FR", "GB", "US", "CA", "SE", "FI", "CH", "AT", "NO", "DK", "ES", "IT", "PL", "CZ", "RO", "BG", "TR", "AE", "JP", "SG", "HK", "KR", "AU", "LT", "LV", "EE", "IE", "BE", "PT", "UA", "AM", "GE", "HU", "GR", "LU", "IS", "SK", "SI", "HR", "RS", "MD", "IN", "BR", "RU", "CY", "MT", "MK", "ME", "BA", "AL", "AZ", "BY", "KZ", "UZ", "LI", "QA", "SA", "KW", "BH", "OM", "JO", "LB", "EG", "MA", "TN", "ZA", "NG", "KE", "PK", "BD", "LK", "TH", "MY", "ID", "VN", "PH", "TW", "CN", "MN", "NZ", "MX", "AR", "CL", "CO", "PE", "CR", "PA", "UY"];
let dn = null;
try {
  dn = new Intl.DisplayNames(["fa"], { type: "region" });
} catch (e) {
}
const cname = (cc) => {
  try {
    return dn && dn.of(cc) || cc;
  } catch (e) {
    return cc;
  }
};
function buildCountries() {
  const box = $("c-list");
  box.textContent = "";
  const cur = () => Array.isArray(S.settings.countries) ? S.settings.countries : [];
  const save = async (list) => {
    const r = await window.iwana.setSettings({ countries: list });
    if (r.ok) {
      S.settings = r.data;
      renderStatus();
      buildCountries();
    }
  };
  const add = (cc, name) => {
    const on = cc ? cur().includes(cc) : !cur().length;
    const b = document.createElement("button");
    b.className = "citem" + (on ? " on" : "");
    if (cc) {
      const i = document.createElement("img");
      i.className = "flag";
      i.alt = "";
      i.src = "../../assets/flags/".concat(cc.toLowerCase(), ".svg");
      b.append(i);
    }
    const t = document.createElement("span");
    t.textContent = (on && cc ? "\u2713 " : "") + name;
    b.append(t);
    b.onclick = () => save(!cc ? [] : on ? cur().filter((x) => x !== cc) : [...cur(), cc]);
    box.append(b);
  };
  add("", "\u0645\u0647\u0645 \u0646\u06CC\u0633\u062A!");
  COUNTRIES.map((c) => [c, cname(c)]).sort((a, b) => a[1].localeCompare(b[1], "fa")).forEach(([c, n]) => add(c, n));
}
function setFlag(cc) {
  const f = $("flag");
  if (cc && COUNTRIES.includes(cc)) {
    f.src = "../../assets/flags/".concat(cc.toLowerCase(), ".svg");
    f.hidden = false;
  } else f.hidden = true;
}
const fmtBytes = (n) => {
  n = n || 0;
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < 4) {
    n /= 1024;
    i++;
  }
  return fa(i ? n.toFixed(1) : Math.round(n)) + " " + u[i];
};
const fmtDur = (s) => {
  s = Math.round(s || 0);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? fa(h) + " \u0633\u0627\u0639\u062A \u0648 " + fa(m) + " \u062F\u0642\u06CC\u0642\u0647" : fa(m) + " \u062F\u0642\u06CC\u0642\u0647";
};
function renderUsage() {
  const box = $("usage-box"), u = S.usage;
  box.textContent = "";
  if (!u) return;
  const rows = [["", "\u0645\u062F\u062A", "\u062D\u062C\u0645"], ["\u0633\u0627\u0639\u062A \u062C\u0627\u0631\u06CC", u.hour], ["\u06F2\u06F4 \u0633\u0627\u0639\u062A \u0627\u062E\u06CC\u0631", u.last24h], ["\u0627\u0645\u0631\u0648\u0632", u.day], ["\u06F7 \u0631\u0648\u0632 \u0627\u062E\u06CC\u0631 (\u0647\u0641\u062A\u0647)", u.week], ["\u0645\u0627\u0647 \u062C\u0627\u0631\u06CC", u.month], ["\u06F3\u06F0 \u0631\u0648\u0632 \u0627\u062E\u06CC\u0631", u.last30d]];
  rows.forEach((r, i) => {
    const d = document.createElement("div");
    d.className = "u" + (i ? "" : " h");
    const cells = i ? [r[0], fmtDur(r[1].sec), fmtBytes(r[1].up + r[1].dn)] : r;
    cells.forEach((c, k) => {
      const s = document.createElement(i && k === 0 ? "b" : "span");
      s.textContent = c;
      d.append(s);
    });
    box.append(d);
  });
  renderCharts();
}
function drawBars(cv, items, fmtLabel) {
  const g = cv.getContext("2d"), W = cv.width, H = cv.height, cs = getComputedStyle(document.documentElement);
  const accent = (cs.getPropertyValue("--gold") || "#FFB23E").trim(), mut = (cs.getPropertyValue("--muted") || "#8a8fa8").trim() || "#8a8fa8";
  g.clearRect(0, 0, W, H);
  const max = Math.max(1, ...items.map((x) => x.b)), padB = 22, padT = 16, bw = W / items.length;
  g.fillStyle = mut;
  g.font = "12px Vazirmatn, sans-serif";
  g.textAlign = "left";
  g.fillText(fmtBytes(max), 2, 11);
  items.forEach((x, i) => {
    const h = Math.max(x.b ? 2 : 0, (H - padB - padT) * x.b / max);
    g.fillStyle = accent;
    g.globalAlpha = x.b ? 0.9 : 0.25;
    g.fillRect(i * bw + bw * 0.18, H - padB - (x.b ? h : 1), bw * 0.64, x.b ? h : 1);
    g.globalAlpha = 1;
    const lab = fmtLabel(x, i);
    if (lab) {
      g.fillStyle = mut;
      g.textAlign = "center";
      g.fillText(lab, i * bw + bw / 2, H - 6);
    }
  });
}
function renderCharts() {
  const u = S.usage;
  if (!u || !u.hours) return;
  drawBars($("ch-h"), u.hours, (x, i) => i % 4 === 3 ? fa(x.k.slice(11)) : "");
  drawBars($("ch-d"), u.days, (x, i) => i % 5 === 4 ? fa(x.k.slice(8)) : "");
}
function renderSplit() {
  $("opt-kill").checked = !!S.settings.killSwitch;
  $("opt-auto").checked = !!S.settings.autoSwitch;
  $("opt-exit").checked = S.settings.exitOnDisconnect !== false;
  $("opt-iran").checked = S.settings.bypassIran !== false;
  const sp = S.settings.split || { mode: "all", apps: [] };
  $("split-sel").value = sp.mode;
  $("split-apps").hidden = sp.mode === "all";
  $("split-hint").textContent = sp.mode === "only" ? "\u0641\u0642\u0637 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0627\u06CC\u0646 \u0628\u0631\u0646\u0627\u0645\u0647\u200C\u0647\u0627 \u0627\u0632 \u062A\u0648\u0646\u0644 \u0645\u06CC\u200C\u06AF\u0630\u0631\u062F \u0648 \u0628\u0642\u06CC\u0647 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0645\u06CC\u200C\u0631\u0648\u0646\u062F." : "\u062A\u0631\u0627\u0641\u06CC\u06A9 \u0627\u06CC\u0646 \u0628\u0631\u0646\u0627\u0645\u0647\u200C\u0647\u0627 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0645\u06CC\u200C\u0631\u0648\u062F (\u0628\u062F\u0648\u0646 \u062A\u0648\u0646\u0644) \u0648 \u0628\u0642\u06CC\u0647 \u0627\u0632 \u062A\u0648\u0646\u0644 \u0645\u06CC\u200C\u06AF\u0630\u0631\u0646\u062F.";
  const list = $("app-list");
  list.textContent = "";
  if (!sp.apps.length) {
    const e = document.createElement("span");
    e.textContent = "\u0647\u0646\u0648\u0632 \u0628\u0631\u0646\u0627\u0645\u0647\u200C\u0627\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u0646\u0634\u062F\u0647";
    list.append(e);
  }
  sp.apps.forEach((n) => {
    const s = document.createElement("span");
    s.textContent = n;
    if (window.iwana.appInfo) window.iwana.appInfo(n).then((r) => {
      if (r.ok && r.data && r.data.label) {
        s.firstChild.textContent = r.data.label + " ";
        if (r.data.icon) {
          const im = document.createElement("img");
          im.src = "data:image/png;base64," + r.data.icon;
          im.width = im.height = 22;
          im.style.cssText = "vertical-align:middle;border-radius:5px;margin-inline-end:6px";
          s.prepend(im);
        }
      }
    });
    const x = document.createElement("b");
    x.textContent = "\u2715";
    x.onclick = () => saveSplit(__spreadProps(__spreadValues({}, sp), { apps: sp.apps.filter((a) => a !== n) }));
    s.append(x);
    list.append(s);
  });
  $("app-ver").textContent = "\u0646\u0633\u062E\u0647\u0654 \u0641\u0639\u0644\u06CC \u0628\u0631\u0646\u0627\u0645\u0647: ".concat(fa(S.versions.app || ""));
  $("upd-sel").value = S.settings.updateMode || "api";
  $("tun-box").hidden = (S.settings.updateMode || "api") !== "tunnel";
  if (document.activeElement !== $("tun-link")) $("tun-link").value = S.settings.updateTunnel || "";
  if (document.activeElement !== $("tun-res")) $("tun-res").value = (S.settings.updateTunnelRes || []).join("\n");
  if (S.versions.coreText) $("core-info").textContent = S.versions.coreText;
  else $("core-info").textContent = "Xray: ".concat(S.versions.core ? fa(S.versions.core) : "\u0646\u0627\u0645\u0634\u062E\u0635").concat(S.versions.tags && S.versions.tags.xray ? " (\u0628\u0647\u200C\u0631\u0648\u0632\u0634\u062F\u0647)" : " (\u062F\u0627\u062E\u0644\u06CC)", " \xB7 MasterDns: ").concat(S.versions.tags && S.versions.tags.masterdns ? fa(S.versions.tags.masterdns) + " (\u0628\u0647\u200C\u0631\u0648\u0632\u0634\u062F\u0647)" : "\u062F\u0627\u062E\u0644\u06CC", " \xB7 StormDNS: ").concat(S.versions.tags && S.versions.tags.stormdns ? fa(S.versions.tags.stormdns) : "\u062F\u0627\u062E\u0644\u06CC", " \xB7 CottenDNS: ").concat(S.versions.tags && S.versions.tags.cottendns ? fa(S.versions.tags.cottendns) : "\u062F\u0627\u062E\u0644\u06CC");
}
async function saveSplit(sp) {
  const r = await window.iwana.setSettings({ split: sp });
  if (r.ok) {
    S.settings = r.data;
    renderSplit();
  }
}
const LINK_RE = /^(.*?)\s*\|\s*(https:\/\/\S+)\s*$/;
async function renderResources() {
  const box = $("resources");
  box.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062F\u0631\u06CC\u0627\u0641\u062A\u2026";
  const r = await window.iwana.resources();
  box.textContent = "";
  const text = r.ok ? String(r.data || "").trim() : "";
  if (!text) {
    box.textContent = r.ok ? "\u067E\u0633 \u0627\u0632 \u0627\u0648\u0644\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644\u060C \u0645\u062D\u062A\u0648\u0627 \u062F\u0631\u06CC\u0627\u0641\u062A \u0648 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." : ERR.api_unreachable;
    return;
  }
  const INL = /([^\s()][^()\n]*?)\(\s*(https:\/\/[^\s)]+)\s*\)/g;
  text.split("\n").forEach((line) => {
    const m = LINK_RE.exec(line);
    if (m) {
      const href = m[2];
      const a = document.createElement("a");
      a.textContent = m[1] || href;
      a.onclick = () => window.iwana.openLink(href);
      box.append(a);
    } else {
      let last = 0, mm;
      INL.lastIndex = 0;
      while (mm = INL.exec(line)) {
        if (mm.index > last) box.append(document.createTextNode(line.slice(last, mm.index)));
        const href = mm[2];
        const a = document.createElement("a");
        a.textContent = mm[1];
        a.onclick = () => window.iwana.openLink(href);
        box.append(a);
        last = mm.index + mm[0].length;
      }
      if (last < line.length) box.append(document.createTextNode(line.slice(last)));
    }
    box.append(document.createElement("br"));
  });
}
function renderAll() {
  $("about").textContent = "Iwana VPN \u0646\u0633\u062E\u0647\u0654 ".concat(fa(S.versions.app || ""));
  renderAccount();
  renderMeta();
  renderStatus();
  renderSplit();
  renderUsage();
}
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => {
    t.hidden = true;
  }, 4500);
}
async function renderMy() {
  const box = $("my-list");
  box.textContent = "";
  const r = await window.iwana.customList();
  const list = r.ok ? r.data : [];
  if (!list.length) {
    box.textContent = "\u0647\u0646\u0648\u0632 \u0686\u06CC\u0632\u06CC \u0627\u0636\u0627\u0641\u0647 \u0646\u06A9\u0631\u062F\u0647\u200C\u0627\u06CC\u062F. \u0627\u0632 \u0635\u0641\u062D\u0647\u0654 \u0627\u0635\u0644\u06CC \xAB\u0627\u0641\u0632\u0648\u062F\u0646 \u0627\u0632 \u06A9\u0644\u06CC\u067E\u200C\u0628\u0648\u0631\u062F\xBB \u06CC\u0627 \xAB\u0627\u0641\u0632\u0648\u062F\u0646 \u0633\u0627\u0628\xBB \u0631\u0627 \u0628\u0632\u0646\u06CC\u062F.";
    box.className = "my muted";
    return;
  }
  box.className = "my";
  list.forEach((g) => {
    const d = document.createElement("div");
    d.className = "it";
    d.style.flexWrap = "wrap";
    const s = document.createElement("span");
    s.textContent = "".concat(g.label, " (").concat(fa(String(g.count)), ")");
    s.style.flex = "1";
    const mk = (t, fn) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.textContent = t;
      b.onclick = fn;
      return b;
    };
    const det = document.createElement("div");
    det.style.cssText = "width:100%;display:none;margin-top:6px";
    const open = mk("\u0645\u062F\u06CC\u0631\u06CC\u062A", async () => {
      if (det.style.display === "block") {
        det.style.display = "none";
        return;
      }
      det.textContent = "";
      det.style.display = "block";
      const dr = await window.iwana.customDetail(g.id);
      const rows = dr.ok ? dr.data : [];
      if (g.id !== "my") {
        const inp = document.createElement("input");
        inp.value = g.label;
        inp.maxLength = 40;
        inp.style.cssText = "width:60%;margin:0 0 6px";
        det.append(inp, mk("\u062A\u063A\u06CC\u06CC\u0631 \u0646\u0627\u0645", async () => {
          await window.iwana.customRename(g.id, inp.value);
          renderMy();
        }), mk("\u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC", async () => {
          toast("\u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC\u2026");
          await window.iwana.customRefresh();
          renderMy();
        }));
      }
      rows.forEach((c) => {
        const r2 = document.createElement("div");
        r2.className = "it";
        const n = document.createElement("span");
        n.textContent = c.name;
        r2.append(n, mk("\u062D\u0630\u0641", async () => {
          await window.iwana.customRemoveLine(g.id, c.i);
          renderMy();
        }));
        det.append(r2);
      });
      if (!rows.length) det.append(document.createTextNode("\u062E\u0627\u0644\u06CC \u0627\u0633\u062A."));
    });
    d.append(s, open, mk("\u062D\u0630\u0641 \u0647\u0645\u0647", async () => {
      await window.iwana.customRemove(g.id);
      renderMy();
    }), det);
    box.append(d);
  });
}
async function load() {
  const r = await window.iwana.getState();
  if (r.ok) {
    S = __spreadValues(__spreadValues({}, S), r.data);
    renderAll();
  }
}
$("power").onclick = () => ["connected", "connecting"].includes(S.status.phase) ? window.iwana.disconnect() : window.iwana.connect(S.settings.group);
$("btn-refresh").onclick = () => window.iwana.refresh();
$("dd-btn").onclick = (e) => {
  e.stopPropagation();
  setDd(!ddOpen);
};
document.addEventListener("click", () => {
  if (ddOpen) setDd(false);
});
const IS_WIN = !/linux|android/i.test(navigator.userAgent);
const PAGES = ["pg-look", "view-home", "view-settings", "pg-split", "pg-servers", "pg-mine", "pg-app", "pg-after", "pg-usage", "pg-res"];
const show = (id) => {
  for (const v of PAGES) $(v).hidden = v !== id;
  window.scrollTo(0, 0);
};
document.querySelectorAll(".tile").forEach((t) => t.onclick = () => {
  show(t.dataset.page);
  if (t.dataset.page === "pg-res") renderResources();
  if (t.dataset.page === "pg-mine") renderMy();
});
document.querySelectorAll(".pback").forEach((b) => b.onclick = () => show("view-settings"));
$("btn-settings").onclick = () => show("view-settings");
$("btn-back").onclick = () => show("view-home");
$("split-sel").onchange = (e) => saveSplit(__spreadProps(__spreadValues({}, S.settings.split || { apps: [] }), { mode: e.target.value }));
if (!IS_WIN) {
  $("btn-pick").textContent = "\u0627\u0646\u062A\u062E\u0627\u0628 \u0628\u0631\u0646\u0627\u0645\u0647";
  $("app-name").placeholder = "firefox";
}
$("btn-pick").onclick = async () => {
  const r = await window.iwana.pickApps();
  if (r.ok && (r.data.length || window.iwana.pickReplace)) {
    const sp = S.settings.split || { mode: "only", apps: [] };
    saveSplit(__spreadProps(__spreadValues({}, sp), { apps: window.iwana.pickReplace ? r.data : [.../* @__PURE__ */ new Set([...sp.apps, ...r.data])] }));
  }
};
$("btn-addapp").onclick = () => {
  const v = $("app-name").value.trim();
  if (!v) return;
  const sp = S.settings.split || { mode: "only", apps: [] };
  $("app-name").value = "";
  saveSplit(__spreadProps(__spreadValues({}, sp), { apps: [.../* @__PURE__ */ new Set([...sp.apps, IS_WIN && !/\.\w+$/.test(v) ? v + ".exe" : v])] }));
};
$("upd-sel").onchange = async (e) => {
  const r = await window.iwana.setSettings({ updateMode: e.target.value });
  if (r.ok) {
    S.settings = r.data;
    renderSplit();
  }
};
$("btn-tun-save").onclick = async () => {
  const msg = $("tun-msg");
  msg.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0630\u062E\u06CC\u0631\u0647\u2026";
  const r = await window.iwana.setSettings({ updateTunnel: $("tun-link").value.trim(), updateTunnelRes: $("tun-res").value });
  if (!r.ok) {
    msg.textContent = r.error === "bad_tunnel_link" ? "\u0644\u06CC\u0646\u06A9 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A (soar:// \u060C cottendns:// \u060C stormdns:// \u06CC\u0627 masterdns://)." : ERR[r.error] || ERR.internal_error;
    return;
  }
  S.settings = r.data;
  renderSplit();
  msg.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0622\u0632\u0645\u0627\u06CC\u0634 (\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u06CC\u06A9 \u062F\u0642\u06CC\u0642\u0647 \u0637\u0648\u0644 \u0628\u06A9\u0634\u062F)\u2026";
  await window.iwana.refresh();
  msg.textContent = "\u0630\u062E\u06CC\u0631\u0647 \u0634\u062F";
};
const CE = { busy: "\u0647\u0646\u06AF\u0627\u0645 \u0627\u062A\u0635\u0627\u0644\u200C\u0634\u062F\u0646 \u0645\u0645\u06A9\u0646 \u0646\u06CC\u0633\u062A\u061B \u0628\u0639\u062F \u0627\u0632 \u0627\u062A\u0635\u0627\u0644 \u06CC\u0627 \u0642\u0637\u0639 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F", github_unreachable: "GitHub \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A", github_rate_limited: "\u0645\u062D\u062F\u0648\u062F\u06CC\u062A GitHub\u061B \u0628\u0639\u062F\u0627\u064B", no_checksum: "checksum \u062A\u0623\u06CC\u06CC\u062F\u0634\u062F\u0647 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F (\u0646\u0635\u0628 \u0646\u0634\u062F)", bad_checksum: "checksum \u0645\u0637\u0627\u0628\u0642\u062A \u0646\u062F\u0627\u0634\u062A (\u0646\u0635\u0628 \u0646\u0634\u062F)", asset_not_found: "\u0641\u0627\u06CC\u0644 \u0648\u06CC\u0646\u062F\u0648\u0632 \u062F\u0631 \u0631\u06CC\u0644\u06CC\u0632 \u0646\u0628\u0648\u062F", verify_failed: "\u0647\u0633\u062A\u0647\u0654 \u062C\u062F\u06CC\u062F \u0627\u062C\u0631\u0627 \u0646\u0634\u062F (\u0646\u0635\u0628 \u0646\u0634\u062F)", exe_not_found: "\u0641\u0627\u06CC\u0644 \u0627\u062C\u0631\u0627\u06CC\u06CC \u062F\u0631 \u0628\u0633\u062A\u0647 \u0646\u0628\u0648\u062F", bad_host: "\u0622\u062F\u0631\u0633 \u062F\u0627\u0646\u0644\u0648\u062F \u0645\u062C\u0627\u0632 \u0646\u0628\u0648\u062F", download_failed: "\u062F\u0627\u0646\u0644\u0648\u062F \u0646\u0627\u0645\u0648\u0641\u0642", extract_failed: "\u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 \u0628\u0633\u062A\u0647 \u0646\u0627\u0645\u0648\u0641\u0642", too_large: "\u062D\u062C\u0645 \u0641\u0627\u06CC\u0644 \u0632\u06CC\u0627\u062F \u0627\u0633\u062A", bad_name: "\u0646\u0627\u0645 \u0641\u0627\u06CC\u0644 \u0646\u0627\u0645\u0639\u062A\u0628\u0631" };
const CN = { xray: "Xray", masterdns: "MasterDns", stormdns: "StormDNS", cottendns: "CottenDNS" };
let curBtn = null, curBtnTxt = null;
window.iwana.onCoreProg((p) => {
  const t = p.pct == null ? "\u062F\u0631 \u062D\u0627\u0644 \u062F\u0627\u0646\u0644\u0648\u062F\u2026" : "\u062F\u0627\u0646\u0644\u0648\u062F " + fa(p.pct) + "\u066A";
  $("core-msg").textContent = CN[p.which] + ": " + t;
  if (curBtn && !curBtn.querySelector(".spin")) curBtn.textContent = CN[p.which] + " " + (p.pct == null ? "\u2026" : fa(p.pct) + "\u066A");
  else if ($("core-upd-txt") && curBtn === $("btn-core-upd")) $("core-upd-txt").textContent = CN[p.which] + " " + (p.pct == null ? "\u2026" : fa(p.pct) + "\u066A");
});
async function coreUpdate(which, btn) {
  const m = $("core-msg");
  const sp = btn.querySelector(".spin");
  const t0 = btn.textContent;
  curBtn = btn;
  btn.classList.add("busy");
  if (sp) sp.hidden = false;
  else btn.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0631\u0633\u06CC\u2026";
  m.textContent = "";
  const r = await window.iwana.updateCores(which);
  curBtn = null;
  btn.classList.remove("busy");
  if (sp) {
    sp.hidden = true;
    $("core-upd-txt").textContent = "\u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0647\u0645\u0647\u0654 \u0647\u0633\u062A\u0647\u200C\u0647\u0627";
  } else btn.textContent = t0;
  if (!r.ok) {
    m.textContent = ERR[r.error] || ERR.internal_error;
    return;
  }
  const N = CN;
  m.textContent = Object.entries(r.data).map(([k, v]) => N[k] + ": " + (v.status === "updated" ? "\u0628\u0647\u200C\u0631\u0648\u0632 \u0634\u062F (" + v.tag + ")" : v.status === "up_to_date" ? "\u0622\u062E\u0631\u06CC\u0646 \u0646\u0633\u062E\u0647 \u0627\u0633\u062A" : (CE[v.error] || v.error) + (v.detail ? " (" + v.detail + ")" : ""))).join(" \xB7 ");
  await load();
}
$("btn-core-upd").onclick = () => coreUpdate("all", $("btn-core-upd"));
$("btn-core-xray").onclick = () => coreUpdate("xray", $("btn-core-xray"));
$("btn-core-md").onclick = () => coreUpdate("masterdns", $("btn-core-md"));
$("btn-core-sd").onclick = () => coreUpdate("stormdns", $("btn-core-sd"));
$("btn-core-cd").onclick = () => coreUpdate("cottendns", $("btn-core-cd"));
let appRel = null;
$("btn-app-chk").onclick = async () => {
  const b = $("btn-app-chk"), m = $("app-msg");
  b.classList.add("busy");
  b.querySelector(".spin").hidden = false;
  $("app-chk-txt").textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0631\u0633\u06CC\u2026";
  m.textContent = "";
  $("btn-app-dl").hidden = true;
  const r = await window.iwana.checkApp();
  b.classList.remove("busy");
  b.querySelector(".spin").hidden = true;
  $("app-chk-txt").textContent = "\u0628\u0631\u0631\u0633\u06CC \u0646\u0633\u062E\u0647\u0654 \u062C\u062F\u06CC\u062F \u0641\u06CC\u0644\u062A\u0631\u0634\u06A9\u0646";
  if (!r.ok) {
    m.textContent = CE[r.error] || ERR[r.error] || ERR.internal_error;
    return;
  }
  appRel = r.data;
  if (!r.data.newer) {
    m.textContent = "\u0646\u0633\u062E\u0647\u0654 \u0634\u0645\u0627 \u0622\u062E\u0631\u06CC\u0646 \u0646\u0633\u062E\u0647 \u0627\u0633\u062A \u2713";
    return;
  }
  m.textContent = "\u0646\u0633\u062E\u0647\u0654 \u062C\u062F\u06CC\u062F " + fa(r.data.latest) + " \u0645\u0648\u062C\u0648\u062F \u0627\u0633\u062A.";
  $("btn-app-dl").hidden = !r.data.file;
};
$("btn-app-dl").onclick = async () => {
  const b = $("btn-app-dl"), m = $("app-msg");
  b.disabled = true;
  m.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062F\u0627\u0646\u0644\u0648\u062F\u2026";
  const r = await window.iwana.downloadApp();
  b.disabled = false;
  m.textContent = r.ok ? "\u062F\u0627\u0646\u0644\u0648\u062F \u0634\u062F \u0648 \u062F\u0631 \u067E\u0648\u0634\u0647 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0634\u062F" + (r.data.verified ? " (SHA-256 \u062A\u0623\u06CC\u06CC\u062F \u0634\u062F)" : " (checksum \u062F\u0631 \u0631\u06CC\u0644\u06CC\u0632 \u0646\u0628\u0648\u062F)") + "\u061B \u0628\u0631\u0646\u0627\u0645\u0647 \u0631\u0627 \u0628\u0628\u0646\u062F\u06CC\u062F \u0648 \u0646\u0635\u0628 \u06A9\u0646\u06CC\u062F." : CE[r.error] || ERR[r.error] || ERR.internal_error;
};
$("btn-core-reset").onclick = async () => {
  await window.iwana.resetCores();
  $("core-msg").textContent = "\u0628\u0647 \u0647\u0633\u062A\u0647\u0654 \u062F\u0627\u062E\u0644\u06CC \u0628\u0631\u06AF\u0634\u062A";
  await load();
};
$("btn-clip").onclick = async () => {
  const r = await window.iwana.addClipboard();
  toast(r.ok ? r.data.added ? "\u0628\u0647 \xAB\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0634\u062E\u0635\u06CC\xBB \u0627\u0636\u0627\u0641\u0647 \u0634\u062F" : "\u0627\u06CC\u0646 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0642\u0628\u0644\u0627\u064B \u0627\u0636\u0627\u0641\u0647 \u0634\u062F\u0647 \u0628\u0648\u062F" : (ERR[r.error] || ERR.internal_error) + (r.detail ? " (" + r.detail + ")" : ""));
};
function homeToast(msg) {
  const t = $("home-toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(homeToast.h);
  homeToast.h = setTimeout(() => {
    t.hidden = true;
  }, 4500);
}
$("btn-clip2").onclick = async () => {
  const r = await window.iwana.addClipboard();
  homeToast(r.ok ? r.data.added ? "\u0628\u0647 \xAB\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0634\u062E\u0635\u06CC\xBB \u0627\u0636\u0627\u0641\u0647 \u0634\u062F" : "\u06A9\u0627\u0646\u0641\u06CC\u06AF\u06CC \u062F\u0631 \u06A9\u0644\u06CC\u067E\u200C\u0628\u0648\u0631\u062F \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F" : "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0641\u0632\u0648\u062F\u0646");
};
$("btn-sub2").onclick = () => $("btn-sub").onclick();
$("btn-sub").onclick = () => {
  $("sub-msg").textContent = "";
  $("sub-url").value = "";
  $("sub-name").value = "";
  $("subdlg").hidden = false;
  $("sub-url").focus();
};
$("sub-cancel").onclick = () => {
  $("subdlg").hidden = true;
};
$("sub-ok").onclick = async () => {
  const b = $("sub-ok");
  b.disabled = true;
  $("sub-msg").textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062F\u0631\u06CC\u0627\u0641\u062A\u2026";
  const r = await window.iwana.addSub($("sub-url").value, $("sub-name").value);
  b.disabled = false;
  if (r.ok) {
    $("subdlg").hidden = true;
    toast("\u0633\u0627\u0628 \u0627\u0636\u0627\u0641\u0647 \u0634\u062F");
  } else $("sub-msg").textContent = ERR[r.error] || ERR.internal_error;
};
$("tile-support").onclick = () => window.iwana.openSupport();
$("btn-country").onclick = () => {
  buildCountries();
  $("cdlg").hidden = false;
};
$("c-close").onclick = () => {
  $("cdlg").hidden = true;
};
$("opt-kill").onchange = (e) => window.iwana.setSettings({ killSwitch: e.target.checked }).then((r) => {
  if (r.ok) S.settings = r.data;
});
$("fb-yes").onclick = () => {
  $("fb-bar").classList.remove("show");
  try {
    window.iwana.feedback(true);
  } catch (e) {
  }
};
$("fb-no").onclick = () => {
  $("fb-bar").classList.remove("show");
  try {
    window.iwana.feedback(false);
  } catch (e) {
  }
};
$("opt-exit").onchange = (e) => window.iwana.setSettings({ exitOnDisconnect: e.target.checked }).then((r) => {
  if (r.ok) S.settings = r.data;
});
$("opt-iran").onchange = (e) => window.iwana.setSettings({ bypassIran: e.target.checked }).then((r) => {
  if (r.ok) S.settings = r.data;
});
$("opt-auto").onchange = (e) => window.iwana.setSettings({ autoSwitch: e.target.checked }).then((r) => {
  if (r.ok) S.settings = r.data;
});
window.iwana.onUsage((u) => {
  S.usage = u;
  renderUsage();
});
window.iwana.onAccount((a) => {
  S.account = a;
  renderAccount();
});
let ac = null;
function ding() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime, g = ac.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.01);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 1.4);
    g.connect(ac.destination);
    for (const [f, a, d] of [[1318.5, 1, 0], [1975.5, 0.5, 0], [2637, 0.25, 0], [1568, 0.7, 0.16]]) {
      const o = ac.createOscillator(), gg = ac.createGain();
      o.type = "sine";
      o.frequency.value = f;
      gg.gain.setValueAtTime(1e-4, t + d);
      gg.gain.exponentialRampToValueAtTime(a * 0.5, t + d + 0.01);
      gg.gain.exponentialRampToValueAtTime(1e-4, t + d + 1.2);
      o.connect(gg);
      gg.connect(g);
      o.start(t + d);
      o.stop(t + d + 1.3);
    }
  } catch (e) {
  }
}
window.iwana.onGate((g) => {
  S.gate = g;
  $("gate").hidden = !g.blocked;
});
$("gate-btn").onclick = async () => {
  const b = $("gate-btn"), m = $("gate-msg");
  b.disabled = true;
  m.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062F\u0627\u0646\u0644\u0648\u062F\u2026";
  const r = await window.iwana.downloadApp();
  b.disabled = false;
  if (r.ok) {
    m.textContent = "\u062F\u0627\u0646\u0644\u0648\u062F \u0634\u062F \u0648 \u062F\u0631 \u067E\u0648\u0634\u0647 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0634\u062F\u061B \u0628\u0631\u0646\u0627\u0645\u0647 \u0631\u0627 \u0628\u0628\u0646\u062F\u06CC\u062F \u0648 \u0641\u0627\u06CC\u0644 \u0646\u0635\u0628 \u0631\u0627 \u0627\u062C\u0631\u0627 \u06A9\u0646\u06CC\u062F.";
    return;
  }
  m.textContent = "\u062F\u0627\u0646\u0644\u0648\u062F \u0645\u0633\u062A\u0642\u06CC\u0645 \u0645\u0645\u06A9\u0646 \u0646\u0634\u062F\u061B \u0635\u0641\u062D\u0647\u0654 \u062F\u0627\u0646\u0644\u0648\u062F \u062F\u0631 \u0645\u0631\u0648\u0631\u06AF\u0631 \u0628\u0627\u0632 \u0634\u062F.";
  window.iwana.openRelease("https://github.com/Iwanian/Iwana-VPN/releases/latest");
};
window.iwana.onStatus((s) => {
  if (s.phase === "connected" && S.status.phase !== "connected") ding();
  S.status = s;
  renderStatus();
});
window.iwana.onServers((p) => {
  S = __spreadValues(__spreadValues({}, S), p);
  renderMeta();
  renderGroups();
});
load();
(function splash() {
  const sp = $("splash"), cv = $("sstars"), t = $("splash-t");
  try {
    cv.width = innerWidth;
    cv.height = innerHeight;
    const g = cv.getContext("2d");
    const n = Math.round(innerWidth * innerHeight / (LITE ? 3500 : 2200));
    for (let i2 = 0; i2 < n; i2++) {
      const r = Math.random();
      g.globalAlpha = 0.25 + Math.random() * 0.75;
      g.fillStyle = r < 0.12 ? "#FFE2B0" : r < 0.22 ? "#BFD8FF" : "#FFFFFF";
      g.beginPath();
      g.arc(Math.random() * cv.width, Math.random() * cv.height, Math.random() < 0.08 ? 1.8 : 0.5 + Math.random() * 1.1, 0, 6.28);
      g.fill();
    }
  } catch (e) {
  }
  const chars = Array.from("\u0631\u0647\u0627 \u062F\u0631 \u062E\u0644\u0623");
  let i = 0;
  t.textContent = "";
  const iv = setInterval(() => {
    i++;
    t.textContent = chars.slice(0, i).join("");
    if (i >= chars.length) clearInterval(iv);
  }, 170);
  setTimeout(() => {
    sp.classList.add("out");
    setTimeout(() => {
      window.__splashDone = true;
      sp.remove();
    }, 550);
  }, 3e3);
})();
try {
  if (window.IwanaNative && window.IwanaNative.isTv && window.IwanaNative.isTv()) document.body.classList.add("tv");
} catch (e) {
}
(function dpad() {
  const FOC = "button,a[href],input,select,textarea,[tabindex],.grp,.tile,.chip,.orow";
  const mk = () => document.querySelectorAll(".grp,.tile").forEach((e) => {
    if (!e.hasAttribute("tabindex")) e.tabIndex = 0;
  });
  new MutationObserver(mk).observe(document.body, { childList: true, subtree: true });
  mk();
  const vis = (e) => {
    if (e.disabled || e.tabIndex < 0 || e.closest("[hidden]")) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  addEventListener("keydown", (ev) => {
    const t = document.activeElement;
    if ((ev.key === "Enter" || ev.key === " ") && t && t !== document.body && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName)) {
      t.click();
      ev.preventDefault();
      return;
    }
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[ev.key];
    if (!dir || t && /^(TEXTAREA)$/.test(t.tagName) || t && t.tagName === "INPUT" && t.type === "text" && dir[0]) return;
    if (t && t.tagName === "INPUT" && t.type === "range" && dir[0]) return;
    const cur = t && t !== document.body ? t.getBoundingClientRect() : null;
    const cx = cur ? cur.left + cur.width / 2 : innerWidth / 2, cy = cur ? cur.top + cur.height / 2 : 0;
    let best = null, bs = 1e9;
    for (const e of document.querySelectorAll(FOC)) {
      if (e === t || !vis(e)) continue;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const along = (x - cx) * dir[0] + (y - cy) * dir[1], perp = Math.abs((x - cx) * dir[1]) + Math.abs((y - cy) * dir[0]);
      if (cur && along <= 4) continue;
      const sc = (cur ? along : y) + perp * 2.2;
      if (sc < bs) {
        bs = sc;
        best = e;
      }
    }
    if (best) {
      best.focus({ preventScroll: false });
      best.scrollIntoView({ block: "nearest" });
      ev.preventDefault();
    }
  });
})();
