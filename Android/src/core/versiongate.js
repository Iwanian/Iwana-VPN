'use strict';
// نسخه‌های مجاز برنامه از فایل Version.txt ریپو. هر عدد نسخه (مثل 0.1.0 یا v0.1.1) در هر جای متن، حتی داخل لینک، یک نسخهٔ مجاز است.
const norm = (v) => String(v).replace(/^v/i, '').replace(/(\.0+)+$/, '');

function allowedFrom(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(/(?<![\d.])v?(\d+\.\d+(?:\.\d+){0,2})(?![\d])/gi)) out.add(norm(m[1]));
  return [...out];
}
/** true مجاز، false منسوخ، null نامشخص (فایل خالی/بدون نسخه → برنامه قفل نمی‌شود) */
function isAllowed(appVersion, list) {
  if (!Array.isArray(list) || !list.length) return null;
  return list.includes(norm(appVersion));
}
module.exports = { allowedFrom, isAllowed, norm };
