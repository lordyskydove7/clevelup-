// functions/index.js - ClevelUp Push Server
const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();

exports.sendPush = functions.database.ref("/clevelup/pushQueue/{pushId}").onCreate(async (snap, context) => {
  const data = snap.val();
  if (!data || !data.toUid) return null;
  const { toUid, title, body, data: extra } = data;
  try {
    let token = (await admin.database().ref(`clevelup/fcmTokens/${toUid}/token`).once("value")).val();
    if (!token) token = (await admin.database().ref(`clevelup/users/${toUid}/fcmToken`).once("value")).val();
    if (!token) {
      await snap.ref.update({ sent: false, error: "no-token", sentAt: Date.now() });
      return null;
    }
    const message = {
      token,
      notification: { title: title || "ClevelUp", body: body || "New notification" },
      data: {
        title: title || "ClevelUp",
        body: body || "",
        type: String(extra?.type || "general"),
        fromUid: String(extra?.fromUid || data.fromUid || ""),
        chatId: String(extra?.chatId || ""),
        postId: String(extra?.postId || ""),
        groupId: String(extra?.groupId || ""),
      },
      webpush: { notification: { icon: "./logo.png", badge: "./logo.png", click_action: "/" }, fcm_options: { link: "/" } },
    };
    const res = await admin.messaging().send(message);
    await snap.ref.update({ sent: true, sentAt: Date.now(), messageId: res });
    setTimeout(async () => { try { await snap.ref.remove(); } catch(e){} }, 60000);
    return res;
  } catch (e) {
    console.log("Push error:", e);
    if (e.code === "messaging/registration-token-not-registered") {
      await admin.database().ref(`clevelup/fcmTokens/${toUid}`).remove();
    }
    await snap.ref.update({ sent: false, error: e.message, sentAt: Date.now() });
    return null;
  }
});
