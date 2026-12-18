/**
 * Nusantara News AI Autopilot — Google Apps Script backend
 * Initial milestone: database bootstrap + secure draft/review API.
 *
 * IMPORTANT:
 * - Never hardcode API keys or tokens in this repository.
 * - Run setupDatabase() once from the Apps Script editor.
 * - Run generateApiToken() once and store the returned value in your
 *   Vercel server environment as GAS_API_TOKEN.
 */

const APP_NAME = "Nusantara News AI Autopilot";
const REQUIRED_SHEETS = {
  NEWS_INBOX: ["news_id", "title", "url", "source", "published_at", "category", "summary", "status", "created_at"],
  NEWS_REVIEW: ["content_id", "news_id", "category", "headline", "summary", "image_url", "source_name", "source_url", "caption", "hashtags", "review_status", "reviewed_by", "reviewed_at", "created_at"],
  CONTENT_QUEUE: ["queue_id", "content_id", "scheduled_at", "status", "instagram_media_id", "published_at", "error_message", "created_at"],
  CAPTIONS: ["content_id", "caption", "hashtags", "updated_at"],
  PUBLICATION_LOG: ["log_id", "queue_id", "content_id", "status", "instagram_media_id", "message", "created_at"],
  SOURCES: ["source_id", "source_name", "source_url", "feed_url", "category", "enabled", "trust_level", "created_at"],
  SETTINGS: ["setting_key", "setting_value", "description", "updated_at"],
  ANALYTICS: ["date", "posts_published", "reach", "impressions", "engagement", "profile_visits", "recorded_at"]
};

/**
 * Run manually once. Creates the database spreadsheet and all required tabs.
 */
function setupDatabase() {
  const props = PropertiesService.getScriptProperties();
  let spreadsheetId = props.getProperty("SPREADSHEET_ID");
  let ss;

  if (spreadsheetId) {
    ss = SpreadsheetApp.openById(spreadsheetId);
  } else {
    ss = SpreadsheetApp.create("NUSANTARA_NEWS_AUTOPILOT_DATABASE");
    spreadsheetId = ss.getId();
    props.setProperty("SPREADSHEET_ID", spreadsheetId);
  }

  Object.keys(REQUIRED_SHEETS).forEach(function(name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    const headers = REQUIRED_SHEETS[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
      sheet.autoResizeColumns(1, headers.length);
    }
  });

  const defaultSheet = ss.getSheetByName("Sheet1");
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  return {
    ok: true,
    spreadsheetId: spreadsheetId,
    spreadsheetUrl: ss.getUrl(),
    sheets: Object.keys(REQUIRED_SHEETS)
  };
}

/**
 * Run manually once. Returns a token to be copied into Vercel's server-only
 * environment variable GAS_API_TOKEN. Do not share it publicly.
 */
function generateApiToken() {
  const token = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  PropertiesService.getScriptProperties().setProperty("AUTOPILOT_API_TOKEN", token);
  Logger.log("Copy this token into Vercel as GAS_API_TOKEN. Do not publish it.");
  Logger.log(token);
  return token;
}

function doGet() {
  return jsonOutput({
    ok: true,
    service: APP_NAME,
    status: "running",
    timestamp: new Date().toISOString()
  });
}

/**
 * POST body format:
 * { "token": "...", "action": "createDraft", "data": { ... } }
 */
function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents
      ? JSON.parse(e.postData.contents)
      : {};
    const expected = PropertiesService.getScriptProperties().getProperty("AUTOPILOT_API_TOKEN");

    if (!expected || !body.token || !constantTimeEquals_(String(body.token), expected)) {
      return jsonOutput({ ok: false, error: "Unauthorized" });
    }

    const action = String(body.action || "");
    const data = body.data || {};

    if (action === "createDraft") return jsonOutput(createDraft_(data));
    if (action === "getReviewQueue") return jsonOutput(getReviewQueue_());
    if (action === "reviewDraft") return jsonOutput(reviewDraft_(data));
    if (action === "health") return jsonOutput({ ok: true, service: APP_NAME });

    return jsonOutput({ ok: false, error: "Unsupported action" });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function createDraft_(data) {
  const required = ["headline", "summary", "source_url"];
  required.forEach(function(key) {
    if (!data[key] || !String(data[key]).trim()) {
      throw new Error("Missing required field: " + key);
    }
  });

  const sheet = getSheet_("NEWS_REVIEW");
  const contentId = Utilities.getUuid();
  const now = new Date();
  const row = [
    contentId,
    data.news_id || "",
    data.category || "Nasional",
    String(data.headline).trim(),
    String(data.summary).trim(),
    data.image_url || "",
    data.source_name || "",
    String(data.source_url).trim(),
    data.caption || "",
    data.hashtags || "",
    "PENDING",
    "",
    "",
    now
  ];
  sheet.appendRow(row);
  return { ok: true, content_id: contentId, review_status: "PENDING" };
}

function getReviewQueue_() {
  const sheet = getSheet_("NEWS_REVIEW");
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return { ok: true, items: [] };
  const headers = values.shift();
  const items = values
    .filter(function(row) { return row[10] === "PENDING"; })
    .map(function(row) {
      const item = {};
      headers.forEach(function(header, index) { item[header] = row[index]; });
      return item;
    });
  return { ok: true, items: items };
}

function reviewDraft_(data) {
  if (!data.content_id) throw new Error("content_id is required");
  const decision = String(data.decision || "").toUpperCase();
  if (["APPROVED", "REJECTED", "CHANGES_REQUESTED"].indexOf(decision) === -1) {
    throw new Error("Invalid review decision");
  }

  const sheet = getSheet_("NEWS_REVIEW");
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idCol = headers.indexOf("content_id") + 1;
  const statusCol = headers.indexOf("review_status") + 1;
  const reviewerCol = headers.indexOf("reviewed_by") + 1;
  const reviewedAtCol = headers.indexOf("reviewed_at") + 1;

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][idCol - 1]) === String(data.content_id)) {
      sheet.getRange(i + 1, statusCol).setValue(decision);
      sheet.getRange(i + 1, reviewerCol).setValue(data.reviewed_by || "admin");
      sheet.getRange(i + 1, reviewedAtCol).setValue(new Date());
      return { ok: true, content_id: data.content_id, review_status: decision };
    }
  }
  throw new Error("Content not found");
}

function getSheet_(name) {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("Database not initialized. Run setupDatabase() first.");
  const sheet = SpreadsheetApp.openById(id).getSheetByName(name);
  if (!sheet) throw new Error("Sheet not found: " + name);
  return sheet;
}

function constantTimeEquals_(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

function jsonOutput(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
